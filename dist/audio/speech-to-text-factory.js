"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpeechToTextFactory = void 0;
const speech_to_text_service_1 = require("./speech-to-text-service");
const audio_processor_1 = require("./audio-processor");
/**
 * Factory for creating and configuring speech-to-text services
 */
class SpeechToTextFactory {
    /**
     * Create a Google Cloud Speech-to-Text service instance
     */
    static createGoogleSpeechService(config = {}) {
        const { projectId, keyFilename, language = 'en-US', audioProcessor = new audio_processor_1.BasicAudioProcessor() } = config;
        const service = new speech_to_text_service_1.GoogleSpeechToTextService(projectId, keyFilename, audioProcessor);
        // Set language if specified
        if (language !== 'en-US') {
            service.setLanguage(language);
        }
        return service;
    }
    /**
     * Create a speech service with wellness-optimized configuration
     */
    static createWellnessOptimizedService(config = {}) {
        // Use enhanced audio processing for better emotional speech recognition
        const enhancedProcessor = new audio_processor_1.BasicAudioProcessor();
        return this.createGoogleSpeechService({
            ...config,
            audioProcessor: enhancedProcessor,
            language: config.language || 'en-US'
        });
    }
    /**
     * Create service from environment variables
     */
    static createFromEnvironment() {
        const config = {
            projectId: process.env.GOOGLE_CLOUD_PROJECT_ID,
            keyFilename: process.env.GOOGLE_CLOUD_KEY_FILE,
            language: process.env.SPEECH_LANGUAGE || 'en-US'
        };
        return this.createWellnessOptimizedService(config);
    }
}
exports.SpeechToTextFactory = SpeechToTextFactory;
//# sourceMappingURL=speech-to-text-factory.js.map