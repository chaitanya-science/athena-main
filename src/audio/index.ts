// Audio processing components
export * from './interfaces';
export * from './wake-word-detector';
export * from './wake-word-factory';
export * from './audio-processor';
export * from './speech-to-text-service';
export * from './speech-to-text-factory';
export { 
  TTSOptions, 
  VoiceOption, 
  EmotionalVoiceMapping, 
  TTSConfig,
  TTSErrorCode,
  EmphasisLevel,
  AudioPlaybackOptions,
  TTSErrorInterface
} from './tts-interfaces';
export * from './google-text-to-speech-service';
export * from './tts-factory';