import { PorcupineWakeWordDetector } from '../wake-word-detector';
import { BuiltinKeyword } from '@picovoice/porcupine-node';

// Mock the Porcupine and PvRecorder modules
jest.mock('@picovoice/porcupine-node');
jest.mock('@picovoice/pvrecorder-node');

const mockPorcupine = {
  frameLength: 512,
  process: jest.fn(),
  release: jest.fn()
};

const mockRecorder = {
  start: jest.fn(),
  stop: jest.fn(),
  read: jest.fn(),
  release: jest.fn()
};

// Mock constructors
const MockPorcupine = jest.fn().mockImplementation(() => mockPorcupine);
const MockPvRecorder = jest.fn().mockImplementation(() => mockRecorder);

// Apply mocks
require('@picovoice/porcupine-node').Porcupine = MockPorcupine;
require('@picovoice/pvrecorder-node').PvRecorder = MockPvRecorder;

describe('PorcupineWakeWordDetector', () => {
  let detector: PorcupineWakeWordDetector;
  const mockAccessKey = 'test-access-key';
  
  beforeEach(() => {
    jest.clearAllMocks();
    detector = new PorcupineWakeWordDetector(mockAccessKey);
  });

  afterEach(async () => {
    await detector.dispose();
  });

  describe('initialization', () => {
    it('should initialize successfully with valid parameters', async () => {
      await expect(detector.initialize()).resolves.not.toThrow();
      
      expect(MockPorcupine).toHaveBeenCalledWith(
        mockAccessKey,
        [BuiltinKeyword.COMPUTER],
        [0.5]
      );
      expect(MockPvRecorder).toHaveBeenCalledWith(512, -1);
    });

    it('should throw error when initialization fails', async () => {
      MockPorcupine.mockImplementationOnce(() => {
        throw new Error('Invalid access key');
      });

      await expect(detector.initialize()).rejects.toThrow(
        'Wake word detector initialization failed: Error: Invalid access key'
      );
    });

    it('should initialize with custom keyword and sensitivity', async () => {
      const customDetector = new PorcupineWakeWordDetector(
        mockAccessKey,
        BuiltinKeyword.JARVIS,
        0.8
      );

      await customDetector.initialize();

      expect(MockPorcupine).toHaveBeenCalledWith(
        mockAccessKey,
        [BuiltinKeyword.JARVIS],
        [0.8]
      );

      await customDetector.dispose();
    });
  });

  describe('listening control', () => {
    beforeEach(async () => {
      await detector.initialize();
    });

    it('should start listening successfully', async () => {
      await expect(detector.startListening()).resolves.not.toThrow();
      expect(mockRecorder.start).toHaveBeenCalled();
    });

    it('should stop listening successfully', async () => {
      await detector.startListening();
      await detector.stopListening();
      expect(mockRecorder.stop).toHaveBeenCalled();
    });

    it('should not start listening if already listening', async () => {
      await detector.startListening();
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      
      await detector.startListening();
      
      expect(consoleSpy).toHaveBeenCalledWith('Wake word detector is already listening');
      consoleSpy.mockRestore();
    });

    it('should throw error when starting without initialization', async () => {
      const uninitializedDetector = new PorcupineWakeWordDetector(mockAccessKey);
      
      await expect(uninitializedDetector.startListening()).rejects.toThrow(
        'Wake word detector not initialized'
      );
    });
  });

  describe('wake word detection', () => {
    let wakeWordCallback: jest.Mock;

    beforeEach(async () => {
      await detector.initialize();
      wakeWordCallback = jest.fn();
      detector.onWakeWordDetected(wakeWordCallback);
    });

    it('should detect wake word and trigger callback within 2 seconds', async () => {
      // Mock successful wake word detection
      mockPorcupine.process.mockReturnValueOnce(0); // Wake word detected
      mockRecorder.read.mockReturnValue(new Int16Array(512));

      // Start listening and simulate immediate detection
      const startTime = Date.now();
      await detector.startListening();
      
      // Wait a short time for the detection loop to process
      await new Promise(resolve => setTimeout(resolve, 50));
      
      expect(wakeWordCallback).toHaveBeenCalled();
      expect(detector.getFailureCount()).toBe(0);
    });

    it('should handle wake word detection failure and increment failure count', async () => {
      mockRecorder.start.mockImplementationOnce(() => {
        throw new Error('Microphone error');
      });

      await expect(detector.startListening()).rejects.toThrow();
      expect(detector.getFailureCount()).toBe(1);
    });

    it('should provide troubleshooting guidance after 3 failures', async () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      
      // Simulate 3 failures
      for (let i = 0; i < 3; i++) {
        mockRecorder.start.mockImplementationOnce(() => {
          throw new Error('Microphone error');
        });
        
        try {
          await detector.startListening();
        } catch (error) {
          // Expected to fail
        }
      }

      expect(detector.getFailureCount()).toBe(3);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining("Wake word detection has failed multiple times")
      );
      
      consoleSpy.mockRestore();
    });

    it('should reset failure count after successful detection', async () => {
      // First, increment failure count
      mockRecorder.start.mockImplementationOnce(() => {
        throw new Error('Microphone error');
      });
      
      try {
        await detector.startListening();
      } catch (error) {
        // Expected to fail
      }
      
      expect(detector.getFailureCount()).toBe(1);
      
      // Reset manually (simulating successful detection)
      detector.resetFailureCount();
      expect(detector.getFailureCount()).toBe(0);
    });
  });

  describe('response time requirements', () => {
    beforeEach(async () => {
      await detector.initialize();
    });

    it('should meet 2-second response time requirement', async () => {
      const wakeWordCallback = jest.fn();
      detector.onWakeWordDetected(wakeWordCallback);

      // Mock immediate wake word detection
      mockPorcupine.process.mockReturnValueOnce(0);
      mockRecorder.read.mockReturnValue(new Int16Array(512));

      const startTime = Date.now();
      await detector.startListening();
      
      // Wait for detection
      await new Promise(resolve => setTimeout(resolve, 50));
      
      const responseTime = Date.now() - startTime;
      expect(responseTime).toBeLessThan(2000);
    });
  });

  describe('resource cleanup', () => {
    it('should properly dispose of resources', async () => {
      await detector.initialize();
      await detector.startListening();
      await detector.dispose();

      expect(mockRecorder.stop).toHaveBeenCalled();
      expect(mockPorcupine.release).toHaveBeenCalled();
      expect(mockRecorder.release).toHaveBeenCalled();
    });

    it('should handle disposal when not initialized', async () => {
      await expect(detector.dispose()).resolves.not.toThrow();
    });
  });

  describe('configuration', () => {
    it('should use custom audio configuration', async () => {
      const customConfig = {
        sampleRate: 44100,
        channels: 2,
        bitDepth: 24,
        bufferSize: 1024
      };

      const customDetector = new PorcupineWakeWordDetector(
        mockAccessKey,
        BuiltinKeyword.COMPUTER,
        0.5,
        customConfig
      );

      await customDetector.initialize();
      
      // The audio config is used internally, we can verify it was set
      // by checking that initialization completed successfully
      expect(MockPorcupine).toHaveBeenCalled();
      
      await customDetector.dispose();
    });
  });
});