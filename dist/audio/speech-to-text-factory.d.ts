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
export declare class SpeechToTextFactory {
    /**
     * Create a Google Cloud Speech-to-Text service instance
     */
    static createGoogleSpeechService(config?: SpeechToTextConfig): SpeechToTextService;
    /**
     * Create a speech service with wellness-optimized configuration
     */
    static createWellnessOptimizedService(config?: SpeechToTextConfig): SpeechToTextService;
    /**
     * Create service from environment variables
     */
    static createFromEnvironment(): SpeechToTextService;
}
//# sourceMappingURL=speech-to-text-factory.d.ts.map