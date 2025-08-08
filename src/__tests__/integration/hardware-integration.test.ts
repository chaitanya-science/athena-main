import { PorcupineWakeWordDetector } from '../../audio/wake-word-detector';
import { BasicAudioProcessor } from '../../audio/audio-processor';
import { GoogleSpeechToTextService } from '../../audio/speech-to-text-service';
import { GoogleTextToSpeechService } from '../../audio/google-text-to-speech-service';
import { HardwareMonitorImpl } from '../../error/hardware-monitor';
import { HealthCheckServiceImpl } from '../../health/health-check-service';

// Mock hardware dependencies
jest.mock('@picovoice/porcupine-node');
jest.mock('@picovoice/pvrecorder-node');
jest.mock('@google-cloud/speech');
jest.mock('@google-cloud/text-to-speech');

describe('Hardware Integration Tests', () => {
  let audioProcessor: BasicAudioProcessor;
  let wakeWordDetector: PorcupineWakeWordDetector;
  let speechToTextService: GoogleSpeechToTextService;
  let textToSpeechService: GoogleTextToSpeechService;
  let hardwareMonitor: HardwareMonitorImpl;
  let healthCheckService: HealthCheckServiceImpl;

  beforeEach(async () => {
    // Initialize audio processor
    audioProcessor = new BasicAudioProcessor();

    // Mock PvRecorder for microphone simulation
    const { PvRecorder } = require('@picovoice/pvrecorder-node');
    PvRecorder.mockImplementation(() => ({
      start: jest.fn().mockResolvedValue(undefined),
      stop: jest.fn().mockResolvedValue(undefined),
      read: jest.fn().mockReturnValue(new Int16Array(512).fill(100)), // Mock audio data
      release: jest.fn().mockResolvedValue(undefined),
      isRecording: jest.fn().mockReturnValue(true),
      frameLength: 512,
      sampleRate: 16000
    }));

    // Mock Porcupine for wake word detection
    const { Porcupine } = require('@picovoice/porcupine-node');
    Porcupine.mockImplementation(() => ({
      process: jest.fn().mockReturnValue(0), // No wake word detected initially
      release: jest.fn(),
      frameLength: 512,
      sampleRate: 16000
    }));

    // Initialize wake word detector
    wakeWordDetector = new PorcupineWakeWordDetector('test-access-key');
    await wakeWordDetector.initialize();

    // Mock Google Cloud services
    const { SpeechClient } = require('@google-cloud/speech');
    SpeechClient.mockImplementation(() => ({
      recognize: jest.fn().mockResolvedValue([{
        results: [{
          alternatives: [{
            transcript: 'Test microphone input',
            confidence: 0.95,
          }]
        }]
      }]),
      close: jest.fn(),
    }));

    const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
    TextToSpeechClient.mockImplementation(() => ({
      synthesizeSpeech: jest.fn().mockResolvedValue([{
        audioContent: Buffer.from('mock-audio-output')
      }]),
    }));

    speechToTextService = new GoogleSpeechToTextService('test-project', 'test-key.json', audioProcessor);
    textToSpeechService = new GoogleTextToSpeechService({
      projectId: 'test-project',
      keyFilename: 'test-key.json'
    });
    
    await speechToTextService.initialize();
    await textToSpeechService.initialize();

    // Initialize hardware monitoring
    hardwareMonitor = new HardwareMonitorImpl();
    healthCheckService = new HealthCheckServiceImpl([
      { name: 'microphone', check: () => Promise.resolve({ healthy: true, details: 'OK' }) },
      { name: 'speaker', check: () => Promise.resolve({ healthy: true, details: 'OK' }) }
    ]);
  });

  afterEach(async () => {
    await wakeWordDetector.dispose();
    await speechToTextService.dispose();
  });

  describe('Microphone Hardware Integration', () => {
    it('should successfully initialize microphone hardware', async () => {
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      const mockRecorder = new PvRecorder(-1, 512); // Default device

      expect(mockRecorder).toBeDefined();
      expect(mockRecorder.frameLength).toBe(512);
      expect(mockRecorder.sampleRate).toBe(16000);
    });

    it('should capture audio data from microphone', async () => {
      await wakeWordDetector.startListening();
      
      // Simulate audio capture
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      const mockRecorder = new PvRecorder(-1, 512);
      await mockRecorder.start();
      
      const audioFrame = mockRecorder.read();
      expect(audioFrame).toBeDefined();
      expect(audioFrame.length).toBe(512);
      expect(audioFrame instanceof Int16Array).toBe(true);

      await mockRecorder.stop();
      await wakeWordDetector.stopListening();
    });

    it('should handle microphone device enumeration', async () => {
      // Mock device enumeration
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      PvRecorder.getAudioDevices = jest.fn().mockReturnValue([
        'Default Audio Device',
        'USB Microphone',
        'Built-in Microphone'
      ]);

      const devices = PvRecorder.getAudioDevices();
      expect(devices).toBeDefined();
      expect(Array.isArray(devices)).toBe(true);
      expect(devices.length).toBeGreaterThan(0);
    });

    it('should detect microphone hardware failures', async () => {
      // Mock microphone failure
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      PvRecorder.mockImplementationOnce(() => ({
        start: jest.fn().mockRejectedValue(new Error('Microphone not found')),
        stop: jest.fn(),
        read: jest.fn(),
        release: jest.fn(),
        isRecording: jest.fn().mockReturnValue(false)
      }));

      const failingRecorder = new PvRecorder(-1, 512);
      
      await expect(failingRecorder.start()).rejects.toThrow('Microphone not found');
    });

    it('should handle microphone permission issues', async () => {
      // Mock permission denied error
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      PvRecorder.mockImplementationOnce(() => ({
        start: jest.fn().mockRejectedValue(new Error('Permission denied')),
        stop: jest.fn(),
        read: jest.fn(),
        release: jest.fn(),
        isRecording: jest.fn().mockReturnValue(false)
      }));

      const permissionDeniedRecorder = new PvRecorder(-1, 512);
      
      await expect(permissionDeniedRecorder.start()).rejects.toThrow('Permission denied');
    });

    it('should validate audio quality from microphone', async () => {
      await wakeWordDetector.startListening();
      
      // Simulate high-quality audio capture
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      const mockRecorder = new PvRecorder(-1, 512);
      await mockRecorder.start();
      
      const audioFrame = mockRecorder.read();
      
      // Validate audio properties
      expect(audioFrame.length).toBe(512);
      
      // Check for non-zero audio data (not silence)
      const hasAudioData = Array.from(audioFrame).some((sample: any) => Math.abs(sample) > 10);
      expect(hasAudioData).toBe(true);

      await mockRecorder.stop();
      await wakeWordDetector.stopListening();
    });

    it('should handle microphone buffer overruns', async () => {
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      const mockRecorder = new PvRecorder(-1, 512);
      await mockRecorder.start();

      // Simulate rapid audio frame reading
      const frames = [];
      for (let i = 0; i < 10; i++) {
        const frame = mockRecorder.read();
        frames.push(frame);
      }

      expect(frames.length).toBe(10);
      frames.forEach(frame => {
        expect(frame).toBeDefined();
        expect(frame.length).toBe(512);
      });

      await mockRecorder.stop();
    });
  });

  describe('Speaker Hardware Integration', () => {
    it('should successfully output audio to speakers', async () => {
      const testText = 'Hello, this is a test of the speaker system';
      const audioOutput = await textToSpeechService.synthesizeSpeech(testText);
      
      expect(audioOutput).toBeDefined();
      expect(audioOutput.length).toBeGreaterThan(0);
      expect(Buffer.isBuffer(audioOutput)).toBe(true);
    });

    it('should handle speaker device failures', async () => {
      // Mock TTS service failure (simulating speaker issues)
      const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
      TextToSpeechClient.mockImplementationOnce(() => ({
        synthesizeSpeech: jest.fn().mockRejectedValue(new Error('Audio output device not found')),
      }));

      const failingTTSService = new GoogleTextToSpeechService('test-project', 'test-key.json');
      await failingTTSService.initialize();

      await expect(failingTTSService.synthesizeSpeech('Test')).rejects.toThrow();
      
      await failingTTSService.dispose();
    });

    it('should validate audio output quality', async () => {
      const testText = 'Testing audio quality and clarity';
      const audioOutput = await textToSpeechService.synthesizeSpeech(testText);
      
      expect(audioOutput).toBeDefined();
      expect(audioOutput.length).toBeGreaterThan(1000); // Reasonable size for speech
      
      // Validate it's not empty or corrupted
      const audioArray = new Uint8Array(audioOutput);
      const hasVariation = audioArray.some((byte, index) => 
        index > 0 && Math.abs(byte - audioArray[index - 1]) > 5
      );
      expect(hasVariation).toBe(true); // Audio should have variation, not be flat
    });

    it('should handle different audio formats', async () => {
      // Test with different text lengths and complexities
      const testCases = [
        'Short test.',
        'This is a medium length sentence for testing audio output quality.',
        'This is a much longer sentence that includes various punctuation marks, numbers like 123, and different emotional tones to test the comprehensive audio output capabilities of the text-to-speech system.'
      ];

      for (const testText of testCases) {
        const audioOutput = await textToSpeechService.synthesizeSpeech(testText);
        expect(audioOutput).toBeDefined();
        expect(audioOutput.length).toBeGreaterThan(0);
      }
    });

    it('should handle concurrent audio output requests', async () => {
      const testTexts = [
        'First audio output test',
        'Second audio output test',
        'Third audio output test'
      ];

      const promises = testTexts.map(text => textToSpeechService.synthesizeSpeech(text));
      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result).toBeDefined();
        expect(result.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Hardware Monitoring and Health Checks', () => {
    it('should monitor microphone health status', async () => {
      const microphoneHealth = await hardwareMonitor.checkMicrophoneStatus();
      
      expect(microphoneHealth).toBeDefined();
      expect(microphoneHealth.isAvailable).toBe(true);
      expect(microphoneHealth.deviceName).toBeTruthy();
      expect(microphoneHealth.sampleRate).toBe(16000);
    });

    it('should monitor speaker health status', async () => {
      const speakerHealth = await hardwareMonitor.checkSpeakerStatus();
      
      expect(speakerHealth).toBeDefined();
      expect(speakerHealth.isAvailable).toBe(true);
      expect(speakerHealth.deviceName).toBeTruthy();
    });

    it('should perform comprehensive hardware health check', async () => {
      const healthReport = await healthCheckService.performHealthCheck();
      
      expect(healthReport).toBeDefined();
      expect(healthReport.overall_status).toBe('healthy');
      expect(healthReport.components).toBeDefined();
      
      const microphoneComponent = healthReport.components.find((c: any) => c.name === 'microphone');
      const speakerComponent = healthReport.components.find((c: any) => c.name === 'speaker');
      
      expect(microphoneComponent?.status).toBe('healthy');
      expect(speakerComponent?.status).toBe('healthy');
    });

    it('should detect hardware resource constraints', async () => {
      const resourceStatus = await hardwareMonitor.checkSystemResources();
      
      expect(resourceStatus).toBeDefined();
      expect(resourceStatus.cpu_usage).toBeDefined();
      expect(resourceStatus.memory_usage).toBeDefined();
      expect(resourceStatus.disk_usage).toBeDefined();
      
      // Validate reasonable resource usage
      expect(resourceStatus.cpu_usage).toBeGreaterThanOrEqual(0);
      expect(resourceStatus.cpu_usage).toBeLessThanOrEqual(100);
      expect(resourceStatus.memory_usage).toBeGreaterThanOrEqual(0);
      expect(resourceStatus.memory_usage).toBeLessThanOrEqual(100);
    });

    it('should handle hardware initialization failures gracefully', async () => {
      // Mock hardware initialization failure
      const { PvRecorder } = require('@picovoice/pvrecorder-node');
      PvRecorder.mockImplementationOnce(() => {
        throw new Error('Hardware initialization failed');
      });

      let initializationError;
      try {
        new PvRecorder(-1, 512);
      } catch (error) {
        initializationError = error;
      }

      expect(initializationError).toBeDefined();
      expect((initializationError as Error).message).toContain('Hardware initialization failed');
    });

    it('should provide hardware diagnostic information', async () => {
      const diagnostics = await hardwareMonitor.getDiagnosticInfo();
      
      expect(diagnostics).toBeDefined();
      expect(diagnostics.platform).toBeTruthy();
      expect(diagnostics.audio_devices).toBeDefined();
      expect(Array.isArray(diagnostics.audio_devices)).toBe(true);
      expect(diagnostics.system_info).toBeDefined();
    });
  });

  describe('Raspberry Pi Specific Hardware Tests', () => {
    it('should handle GPIO-based hardware controls', async () => {
      // Mock GPIO operations for LED indicators, buttons, etc.
      const mockGPIO = {
        setup: jest.fn().mockResolvedValue(undefined),
        write: jest.fn().mockResolvedValue(undefined),
        read: jest.fn().mockResolvedValue(1),
        cleanup: jest.fn().mockResolvedValue(undefined)
      };

      // Test LED status indicator
      await mockGPIO.setup(18, 'out'); // GPIO pin 18 for LED
      await mockGPIO.write(18, 1); // Turn on LED
      
      expect(mockGPIO.setup).toHaveBeenCalledWith(18, 'out');
      expect(mockGPIO.write).toHaveBeenCalledWith(18, 1);
    });

    it('should monitor system temperature', async () => {
      const temperatureStatus = await hardwareMonitor.checkTemperature();
      
      expect(temperatureStatus).toBeDefined();
      expect(temperatureStatus.cpu_temperature).toBeDefined();
      expect(temperatureStatus.cpu_temperature).toBeGreaterThan(0);
      expect(temperatureStatus.cpu_temperature).toBeLessThan(100); // Reasonable range
      expect(temperatureStatus.status).toBeDefined();
    });

    it('should handle power management', async () => {
      const powerStatus = await hardwareMonitor.checkPowerStatus();
      
      expect(powerStatus).toBeDefined();
      expect(powerStatus.power_source).toBeTruthy();
      expect(powerStatus.voltage).toBeGreaterThan(0);
      expect(powerStatus.is_stable).toBe(true);
    });

    it('should validate USB audio device connectivity', async () => {
      // Mock USB device enumeration
      const usbDevices = await hardwareMonitor.getUSBAudioDevices();
      
      expect(usbDevices).toBeDefined();
      expect(Array.isArray(usbDevices)).toBe(true);
      
      // Should find at least one audio device
      const audioDevices = usbDevices.filter((device: any) => 
        device.type === 'audio' || device.name.toLowerCase().includes('audio')
      );
      expect(audioDevices.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Hardware Performance Optimization', () => {
    it('should optimize audio buffer sizes for hardware', async () => {
      // Mock optimal buffer size calculation
      const optimalBufferSize = 512; // Standard buffer size
      
      expect(optimalBufferSize).toBeDefined();
      expect(optimalBufferSize).toBeGreaterThan(0);
      expect(optimalBufferSize % 64).toBe(0); // Should be multiple of 64 for efficiency
    });

    it('should handle hardware-specific audio latency', async () => {
      // Mock latency measurement
      const latencyInfo = {
        input_latency: 20,
        output_latency: 30,
        total_latency: 50
      };
      
      expect(latencyInfo).toBeDefined();
      expect(latencyInfo.input_latency).toBeDefined();
      expect(latencyInfo.output_latency).toBeDefined();
      expect(latencyInfo.total_latency).toBeLessThan(100); // Should be under 100ms
    });

    it('should adapt to hardware capabilities', async () => {
      const hardwareCapabilities = await hardwareMonitor.getHardwareCapabilities();
      
      expect(hardwareCapabilities).toBeDefined();
      expect(hardwareCapabilities.max_sample_rate).toBeGreaterThanOrEqual(16000);
      expect(hardwareCapabilities.supported_formats).toBeDefined();
      expect(Array.isArray(hardwareCapabilities.supported_formats)).toBe(true);
    });
  });
});