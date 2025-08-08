import { BuiltinKeyword } from '@picovoice/porcupine-node';
import { PorcupineWakeWordDetector } from './wake-word-detector';
import { WakeWordDetector, AudioConfig } from './interfaces';
import { AudioSystemConfig } from '../config/interfaces';
import path from 'path';

export class WakeWordDetectorFactory {
  static createPorcupineDetector(
    config: AudioSystemConfig,
    audioConfig?: Partial<AudioConfig>
  ): WakeWordDetector {
    // Map string keyword to BuiltinKeyword enum
    const keywordMap: Record<string, BuiltinKeyword> = {
      'computer': BuiltinKeyword.COMPUTER,
      'hey google': BuiltinKeyword.HEY_GOOGLE,
      'hey siri': BuiltinKeyword.HEY_SIRI,
      'alexa': BuiltinKeyword.ALEXA,
      'ok google': BuiltinKeyword.OK_GOOGLE,
      'picovoice': BuiltinKeyword.PICOVOICE,
      'porcupine': BuiltinKeyword.PORCUPINE,
      'bumblebee': BuiltinKeyword.BUMBLEBEE,
      'terminator': BuiltinKeyword.TERMINATOR,
      'jarvis': BuiltinKeyword.JARVIS
    };

    const keywordLower = config.porcupine.keyword.toLowerCase();
    
    // Check if it's the athena custom wake word
    if (keywordLower === 'athena') {
      const customModelPath = path.join(process.cwd(), 'athena_en_raspberry-pi_v3_0_0', 'athena_en_raspberry-pi_v3_0_0.ppn');
      return new PorcupineWakeWordDetector(
        config.porcupine.accessKey,
        'athena',
        config.porcupine.sensitivity,
        {
          sampleRate: config.sampleRate,
          channels: config.channels,
          bitDepth: config.bitDepth,
          bufferSize: config.bufferSize,
          ...audioConfig
        },
        customModelPath
      );
    }
    
    // Use built-in keyword
    const keyword = keywordMap[keywordLower] || BuiltinKeyword.COMPUTER;
    
    return new PorcupineWakeWordDetector(
      config.porcupine.accessKey,
      keyword,
      config.porcupine.sensitivity,
      {
        sampleRate: config.sampleRate,
        channels: config.channels,
        bitDepth: config.bitDepth,
        bufferSize: config.bufferSize,
        ...audioConfig
      }
    );
  }

  static getAvailableKeywords(): string[] {
    return [
      'athena',     // Custom wake word - add at the top
      'computer',
      'hey google',
      'hey siri', 
      'alexa',
      'ok google',
      'picovoice',
      'porcupine',
      'bumblebee',
      'terminator',
      'jarvis'
    ];
  }
}