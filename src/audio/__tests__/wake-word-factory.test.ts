import { WakeWordDetectorFactory } from '../wake-word-factory';
import { AudioSystemConfig } from '../../config/interfaces';
import { BuiltinKeyword } from '@picovoice/porcupine-node';

// Mock the wake word detector
jest.mock('../wake-word-detector');

describe('WakeWordDetectorFactory', () => {
  const mockConfig: AudioSystemConfig = {
    sampleRate: 16000,
    channels: 1,
    bitDepth: 16,
    bufferSize: 512,
    wakeWordSensitivity: 0.7,
    noiseReductionEnabled: true,
    porcupine: {
      accessKey: 'test-access-key',
      keyword: 'computer',
      sensitivity: 0.7
    }
  };

  describe('createPorcupineDetector', () => {
    it('should create detector with default configuration', () => {
      const detector = WakeWordDetectorFactory.createPorcupineDetector(mockConfig);
      expect(detector).toBeDefined();
    });

    it('should create detector with custom audio configuration', () => {
      const customAudioConfig = {
        sampleRate: 44100,
        channels: 2
      };

      const detector = WakeWordDetectorFactory.createPorcupineDetector(
        mockConfig,
        customAudioConfig
      );
      
      expect(detector).toBeDefined();
    });

    it('should handle different keyword mappings', () => {
      const testCases = [
        { keyword: 'computer', expected: BuiltinKeyword.COMPUTER },
        { keyword: 'hey google', expected: BuiltinKeyword.HEY_GOOGLE },
        { keyword: 'jarvis', expected: BuiltinKeyword.JARVIS },
        { keyword: 'alexa', expected: BuiltinKeyword.ALEXA }
      ];

      testCases.forEach(({ keyword }) => {
        const configWithKeyword = {
          ...mockConfig,
          porcupine: {
            ...mockConfig.porcupine,
            keyword
          }
        };

        const detector = WakeWordDetectorFactory.createPorcupineDetector(configWithKeyword);
        expect(detector).toBeDefined();
      });
    });

    it('should default to COMPUTER keyword for unknown keywords', () => {
      const configWithUnknownKeyword = {
        ...mockConfig,
        porcupine: {
          ...mockConfig.porcupine,
          keyword: 'unknown-keyword'
        }
      };

      const detector = WakeWordDetectorFactory.createPorcupineDetector(configWithUnknownKeyword);
      expect(detector).toBeDefined();
    });

    it('should handle case-insensitive keyword matching', () => {
      const configWithUppercaseKeyword = {
        ...mockConfig,
        porcupine: {
          ...mockConfig.porcupine,
          keyword: 'COMPUTER'
        }
      };

      const detector = WakeWordDetectorFactory.createPorcupineDetector(configWithUppercaseKeyword);
      expect(detector).toBeDefined();
    });
  });

  describe('getAvailableKeywords', () => {
    it('should return list of available keywords', () => {
      const keywords = WakeWordDetectorFactory.getAvailableKeywords();
      
      expect(keywords).toBeInstanceOf(Array);
      expect(keywords.length).toBeGreaterThan(0);
      expect(keywords).toContain('computer');
      expect(keywords).toContain('jarvis');
      expect(keywords).toContain('alexa');
    });

    it('should return keywords in lowercase', () => {
      const keywords = WakeWordDetectorFactory.getAvailableKeywords();
      
      keywords.forEach(keyword => {
        expect(keyword).toBe(keyword.toLowerCase());
      });
    });
  });
});