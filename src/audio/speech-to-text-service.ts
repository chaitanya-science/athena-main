import { SpeechClient } from '@google-cloud/speech';
import { SpeechToTextService, SpeechRecognitionResult, AudioProcessor } from './interfaces';
import { BasicAudioProcessor } from './audio-processor';

/**
 * Google Cloud Speech-to-Text implementation for speech recognition
 * Provides high-accuracy speech recognition with adaptation capabilities
 */
export class GoogleSpeechToTextService implements SpeechToTextService {
  private speechClient: SpeechClient | null = null;
  private audioProcessor: AudioProcessor;
  private currentLanguage: string = 'en-US';
  private isInitialized: boolean = false;

  // Configuration for speech recognition optimization
  private readonly RECOGNITION_TIMEOUT_MS = 10000; // 10 second timeout
  private readonly MIN_CONFIDENCE_THRESHOLD = 0.6; // Minimum confidence for acceptance
  private readonly MAX_ALTERNATIVES = 3; // Number of alternative transcriptions to request

  constructor(
    private projectId?: string,
    private keyFilename?: string,
    audioProcessor?: AudioProcessor
  ) {
    this.audioProcessor = audioProcessor || new BasicAudioProcessor();
  }

  /**
   * Initialize the Google Cloud Speech service
   */
  async initialize(): Promise<void> {
    try {
      // Create speech client with optional configuration
      const clientConfig: any = {};
      
      if (this.projectId) {
        clientConfig.projectId = this.projectId;
      }
      
      if (this.keyFilename) {
        clientConfig.keyFilename = this.keyFilename;
      }

      this.speechClient = new SpeechClient(clientConfig);
      this.isInitialized = true;
    } catch (error) {
      throw new Error(`Failed to initialize Google Cloud Speech service: ${error}`);
    }
  }

  /**
   * Transcribe audio buffer to text with preprocessing
   */
  async transcribe(audioBuffer: Buffer): Promise<SpeechRecognitionResult> {
    if (!this.isInitialized || !this.speechClient) {
      throw new Error('Speech service not initialized. Call initialize() first.');
    }

    const startTime = Date.now();

    try {
      // Preprocess audio for better recognition
      const processedAudio = await this.audioProcessor.processAudio(audioBuffer);

      // Configure the recognition request
      const request = {
        config: {
          encoding: 'LINEAR16' as const,
          sampleRateHertz: 16000,
          languageCode: this.currentLanguage,
          maxAlternatives: this.MAX_ALTERNATIVES,
          enableWordTimeOffsets: true,
          enableAutomaticPunctuation: true,
          useEnhanced: true,
          model: 'latest_long', // Use latest model for best accuracy
        },
        audio: {
          content: processedAudio.toString('base64'),
        },
      };

      // Perform recognition with timeout
      const [response] = await Promise.race([
        this.speechClient.recognize(request),
        this.createTimeoutPromise()
      ]);
      
      const processingTime = Date.now() - startTime;

      // Process and validate result
      return this.processGoogleRecognitionResult(response, processingTime);

    } catch (error) {
      const processingTime = Date.now() - startTime;
      
      // Handle specific error types with appropriate user-friendly messages
      if (error instanceof Error) {
        if (error.message.includes('timeout') || error.message.includes('DEADLINE_EXCEEDED')) {
          return this.createErrorResult(
            'I didn\'t catch that. Could you please repeat what you said?',
            0,
            processingTime
          );
        } else if (error.message.includes('network') || error.message.includes('connection') || error.message.includes('UNAVAILABLE')) {
          return this.createErrorResult(
            'I\'m having trouble with my connection. Please try again in a moment.',
            0,
            processingTime
          );
        } else if (error.message.includes('INVALID_ARGUMENT')) {
          return this.createErrorResult(
            'I\'m having trouble processing the audio. Could you try speaking again?',
            0,
            processingTime
          );
        }
      }

      // Generic error handling
      return this.createErrorResult(
        'I\'m sorry, I didn\'t understand that. Could you please speak a bit more clearly?',
        0,
        processingTime
      );
    }
  }

  /**
   * Set the recognition language
   */
  setLanguage(language: string): void {
    this.currentLanguage = language;
  }

  /**
   * Adapt recognition to specific speaker patterns
   * This is a placeholder for future speaker adaptation features
   */
  async adaptToSpeaker(userId: string): Promise<void> {
    // In a full implementation, this would:
    // 1. Load user-specific acoustic models
    // 2. Apply custom vocabulary
    // 3. Adjust recognition parameters based on user history
    
    console.log(`Adapting speech recognition for user: ${userId}`);
    
    // Google Cloud Speech supports speaker adaptation through:
    // - Custom vocabulary (speechContexts)
    // - Speaker diarization
    // - Adaptation models (for enterprise customers)
    
    // For now, this is a placeholder for future implementation
  }

  /**
   * Create timeout promise for recognition requests
   */
  private createTimeoutPromise(): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error('Recognition timeout'));
      }, this.RECOGNITION_TIMEOUT_MS);
    });
  }

  /**
   * Process and validate Google Cloud recognition result
   */
  private processGoogleRecognitionResult(
    response: any,
    processingTime: number
  ): SpeechRecognitionResult {
    // Check if we have results
    if (!response.results || response.results.length === 0) {
      return this.createErrorResult(
        'I didn\'t hear anything. Could you please speak up a bit?',
        0,
        processingTime
      );
    }

    // Get the best result
    const result = response.results[0];
    if (!result.alternatives || result.alternatives.length === 0) {
      return this.createErrorResult(
        'I\'m having trouble understanding. Could you please try again?',
        0,
        processingTime
      );
    }

    const bestAlternative = result.alternatives[0];
    const confidence = bestAlternative.confidence || 0;

    // Check if confidence meets threshold
    if (confidence < this.MIN_CONFIDENCE_THRESHOLD) {
      return this.createErrorResult(
        'I\'m not quite sure what you said. Could you please repeat that?',
        confidence,
        processingTime
      );
    }

    // Extract alternative transcriptions
    const alternatives = result.alternatives
      .slice(1, this.MAX_ALTERNATIVES + 1)
      .map((alt: any) => alt.transcript)
      .filter((text: string) => text && text.length > 0);

    return {
      text: bestAlternative.transcript || '',
      confidence,
      alternatives,
      processingTime
    };
  }

  /**
   * Create error result with user-friendly message
   */
  private createErrorResult(
    message: string,
    confidence: number,
    processingTime: number
  ): SpeechRecognitionResult {
    return {
      text: message,
      confidence,
      alternatives: [],
      processingTime
    };
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    if (this.speechClient) {
      this.speechClient.close();
      this.speechClient = null;
    }
    this.isInitialized = false;
  }
}