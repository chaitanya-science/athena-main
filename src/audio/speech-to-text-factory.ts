import { GoogleSpeechToTextService } from './speech-to-text-service';
import { BasicAudioProcessor } from './audio-processor';
import { SpeechToTextService, AudioProcessor } from './interfaces';

/**
 * Configuration interface for speech-to-text service
 */
export interface SpeechToTextConfig {
  projectId?: string;
  keyFilename?: string;
  language?: string;
  audioProcessor?: AudioProcessor;
}

/**
 * Factory for creating and configuring speech-to-text services
 */
export class SpeechToTextFactory {
  /**
   * Create a Google Cloud Speech-to-Text service instance
   */
  static createGoogleSpeechService(config: SpeechToTextConfig = {}): SpeechToTextService {
    const {
      projectId,
      keyFilename,
      language = 'en-US',
      audioProcessor = new BasicAudioProcessor()
    } = config;

    const service = new GoogleSpeechToTextService(projectId, keyFilename, audioProcessor);
    
    // Set language if specified
    if (language !== 'en-US') {
      service.setLanguage(language);
    }

    return service;
  }

  /**
   * Create a speech service with wellness-optimized configuration
   */
  static createWellnessOptimizedService(config: SpeechToTextConfig = {}): SpeechToTextService {
    // Use enhanced audio processing for better emotional speech recognition
    const enhancedProcessor = new BasicAudioProcessor();
    
    return this.createGoogleSpeechService({
      ...config,
      audioProcessor: enhancedProcessor,
      language: config.language || 'en-US'
    });
  }

  /**
   * Create service from environment variables
   */
  static createFromEnvironment(): SpeechToTextService {
    const config: SpeechToTextConfig = {
      projectId: process.env.GOOGLE_CLOUD_PROJECT_ID,
      keyFilename: process.env.GOOGLE_CLOUD_KEY_FILE,
      language: process.env.SPEECH_LANGUAGE || 'en-US'
    };

    return this.createWellnessOptimizedService(config);
  }
}