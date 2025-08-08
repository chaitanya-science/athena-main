import { Porcupine, BuiltinKeyword } from '@picovoice/porcupine-node';
import { PvRecorder } from '@picovoice/pvrecorder-node';
import { WakeWordDetector, AudioConfig } from './interfaces';

export class PorcupineWakeWordDetector implements WakeWordDetector {
  private porcupine: Porcupine | null = null;
  private recorder: PvRecorder | null = null;
  private isListening = false;
  private failureCount = 0;
  private maxFailures = 3;
  private wakeWordCallback: (() => void) | null = null;
  private audioConfig: AudioConfig;
  private accessKey: string;
  private keyword: BuiltinKeyword | string; // Allow custom model paths
  private sensitivity: number;
  private processingFrame = false; // Add flag to prevent race conditions
  private abortController: AbortController | null = null; // Add abort controller for cleanup
  private customModelPath?: string; // Store custom model path

  constructor(
    accessKey: string,
    keyword: BuiltinKeyword | string = BuiltinKeyword.COMPUTER,
    sensitivity: number = 0.5,
    audioConfig?: Partial<AudioConfig>,
    customModelPath?: string
  ) {
    this.accessKey = accessKey;
    this.keyword = keyword;
    this.sensitivity = sensitivity;
    this.customModelPath = customModelPath;
    this.audioConfig = {
      sampleRate: 16000,
      channels: 1,
      bitDepth: 16,
      bufferSize: 512,
      ...audioConfig
    };
  }

  async initialize(): Promise<void> {
    try {
      // Initialize Porcupine with either built-in keyword or custom model
      if (this.customModelPath) {
        // Use custom model file
        this.porcupine = new Porcupine(
          this.accessKey,
          [this.customModelPath],
          [this.sensitivity]
        );
        console.log(`Wake word detector initialized with custom model: ${this.customModelPath}`);
      } else {
        // Use built-in keyword
        this.porcupine = new Porcupine(
          this.accessKey,
          [this.keyword as BuiltinKeyword],
          [this.sensitivity]
        );
        console.log(`Wake word detector initialized with built-in keyword: ${this.keyword}`);
      }

      // Initialize PvRecorder for audio capture
      this.recorder = new PvRecorder(
        this.porcupine.frameLength,
        -1 // Use default audio device
      );

      console.log('Wake word detector initialized successfully');
    } catch (error) {
      console.error('Failed to initialize wake word detector:', error);
      throw new Error(`Wake word detector initialization failed: ${error}`);
    }
  }

  async startListening(): Promise<void> {
    if (!this.porcupine || !this.recorder) {
      throw new Error('Wake word detector not initialized');
    }

    if (this.isListening) {
      console.warn('Wake word detector is already listening');
      return;
    }

    try {
      this.abortController = new AbortController();
      this.recorder.start();
      this.isListening = true;
      console.log('Started listening for wake word');

      // Start the detection loop with proper error handling
      this.detectWakeWord().catch(error => {
        console.error('Detection loop error:', error);
        this.handleFailure();
      });
    } catch (error) {
      console.error('Failed to start wake word detection:', error);
      this.handleFailure();
      throw error;
    }
  }

  async stopListening(): Promise<void> {
    if (!this.isListening) {
      return;
    }

    try {
      // Signal abort to stop processing
      if (this.abortController) {
        this.abortController.abort();
      }
      
      if (this.recorder) {
        this.recorder.stop();
      }
      this.isListening = false;
      this.processingFrame = false;
      console.log('Stopped listening for wake word');
    } catch (error) {
      console.error('Error stopping wake word detection:', error);
    }
  }

  onWakeWordDetected(callback: () => void): void {
    this.wakeWordCallback = callback;
  }

  getFailureCount(): number {
    return this.failureCount;
  }

  resetFailureCount(): void {
    this.failureCount = 0;
  }

  private async detectWakeWord(): Promise<void> {
    if (!this.porcupine || !this.recorder || !this.isListening) {
      return;
    }

    try {
      let startTime = Date.now();
      
      // Use a proper event loop with abort handling
      while (this.isListening && !this.abortController?.signal.aborted) {
        if (this.processingFrame) {
          // Wait a bit if already processing to prevent race conditions
          await new Promise(resolve => setTimeout(resolve, 5));
          continue;
        }

        await this.processAudioFrame(startTime);
        
        // Small delay to prevent excessive CPU usage and allow other operations
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    } catch (error) {
      console.error('Error during wake word detection:', error);
      this.handleFailure();
    }
  }

  private async processAudioFrame(startTime: number): Promise<void> {
    if (!this.porcupine || !this.recorder || !this.isListening || this.processingFrame) {
      return;
    }

    this.processingFrame = true;

    try {
      // Check for abort signal
      if (this.abortController?.signal.aborted) {
        return;
      }

      // Read audio frame - handle both sync and async cases
      const pcm = await Promise.resolve(this.recorder.read());
      
      // Process the frame with Porcupine
      const keywordIndex = this.porcupine.process(pcm);
      
      if (keywordIndex >= 0) {
        const responseTime = Date.now() - startTime;
        console.log(`Wake word detected! Response time: ${responseTime}ms`);
        
        // Check if response time meets the 2-second requirement
        if (responseTime <= 2000) {
          this.resetFailureCount();
          if (this.wakeWordCallback) {
            this.wakeWordCallback();
          }
        } else {
          console.warn(`Wake word response time exceeded 2 seconds: ${responseTime}ms`);
          this.handleFailure();
        }
        
        // Reset start time for next detection
        startTime = Date.now();
      }
    } catch (readError) {
      console.error('Error reading audio frame:', readError);
      this.handleFailure();
    } finally {
      this.processingFrame = false;
    }
  }

  private handleFailure(): void {
    this.failureCount++;
    console.warn(`Wake word detection failure ${this.failureCount}/${this.maxFailures}`);
    
    if (this.failureCount >= this.maxFailures) {
      console.error('Maximum wake word detection failures reached');
      this.provideTroubleshootingGuidance();
    }
  }

  private provideTroubleshootingGuidance(): void {
    const guidance = [
      "Wake word detection has failed multiple times. Here's what you can try:",
      "1. Check that your microphone is properly connected and working",
      "2. Ensure you're speaking clearly and at normal volume",
      "3. Try moving closer to the microphone",
      "4. Check for background noise that might interfere with detection",
      "5. Restart the system if problems persist"
    ];
    
    console.log(guidance.join('\n'));
    
    // In a real implementation, this would also trigger audio feedback
    // or visual indicators for the user
  }

  // Cleanup method to properly dispose of resources
  async dispose(): Promise<void> {
    await this.stopListening();
    
    if (this.porcupine) {
      this.porcupine.release();
      this.porcupine = null;
    }
    
    if (this.recorder) {
      this.recorder.release();
      this.recorder = null;
    }

    this.abortController = null;
  }
}