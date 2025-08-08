import { GoogleSpeechToTextService } from '../../audio/speech-to-text-service';
import { GoogleTextToSpeechService } from '../../audio/google-text-to-speech-service';
import { BasicAudioProcessor } from '../../audio/audio-processor';
import { PorcupineWakeWordDetector } from '../../audio/wake-word-detector';
import { CoreConversationManager } from '../../conversation/conversation-manager';
import { ConversationFlowController } from '../../conversation/conversation-flow';
import { ResponseRouter } from '../../conversation/response-router';
import { AdvancedCrisisDetector } from '../../crisis/crisis-detector';
import { PrivacyLevel } from '../../types';

// Mock external dependencies
jest.mock('@picovoice/porcupine-node');
jest.mock('@picovoice/pvrecorder-node');
jest.mock('@google-cloud/speech');
jest.mock('@google-cloud/text-to-speech');

describe('Accessibility Testing for Elderly Users and Speech Impediments', () => {
  let speechToTextService: GoogleSpeechToTextService;
  let textToSpeechService: GoogleTextToSpeechService;
  let audioProcessor: BasicAudioProcessor;
  let wakeWordDetector: PorcupineWakeWordDetector;
  let conversationManager: CoreConversationManager;
  let flowController: ConversationFlowController;
  let responseRouter: ResponseRouter;
  let crisisDetector: AdvancedCrisisDetector;

  beforeEach(async () => {
    audioProcessor = new BasicAudioProcessor();
    crisisDetector = new AdvancedCrisisDetector();
    flowController = new ConversationFlowController(crisisDetector);
    responseRouter = new ResponseRouter(flowController);
    
    conversationManager = new CoreConversationManager(
      flowController,
      responseRouter,
      {
        maxSessionDuration: 60,
        maxHistoryLength: 20,
        responseTimeoutMs: 6000, // Extended timeout for elderly users
        topicGuidanceThreshold: 5, // More patient with repetition
        privacyLevel: PrivacyLevel.MEDIUM
      }
    );

    // Mock wake word detector
    const mockWakeWordDetector = {
      initialize: jest.fn().mockResolvedValue(undefined),
      startListening: jest.fn().mockResolvedValue(undefined),
      stopListening: jest.fn().mockResolvedValue(undefined),
      dispose: jest.fn().mockResolvedValue(undefined),
      isListening: jest.fn().mockReturnValue(false),
      on: jest.fn(),
      setSensitivity: jest.fn() // For adjusting wake word sensitivity
    };
    wakeWordDetector = mockWakeWordDetector as any;

    // Initialize speech services with accessibility-focused mocks
    const { SpeechClient } = require('@google-cloud/speech');
    SpeechClient.mockImplementation(() => ({
      recognize: jest.fn().mockResolvedValue([{
        results: [{
          alternatives: [{
            transcript: 'Hello dear, I need some help today.',
            confidence: 0.85, // Slightly lower confidence for realistic elderly speech
          }]
        }]
      }]),
      close: jest.fn(),
    }));

    const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
    TextToSpeechClient.mockImplementation(() => ({
      synthesizeSpeech: jest.fn().mockResolvedValue([{
        audioContent: Buffer.from('mock-accessible-audio-data')
      }]),
    }));

    speechToTextService = new GoogleSpeechToTextService('test-project', 'test-key.json', audioProcessor);
    textToSpeechService = new GoogleTextToSpeechService({
      provider: 'google',
      apiKey: 'test-key',
      defaultVoice: 'en-US-Standard-A',
      defaultLanguage: 'en-US',
      emotionalMappings: [],
      naturalPauses: {
        sentence: 500,
        paragraph: 1000,
        comma: 200,
        period: 300
      },
      technicalDelayMessages: ['Please wait a moment...']
    });
    
    await speechToTextService.initialize();
    await textToSpeechService.initialize();
  });

  afterEach(async () => {
    await speechToTextService.dispose();
  });

  describe('Elderly User Accessibility', () => {
    it('should handle slower speech patterns common in elderly users', async () => {
      // Mock slower speech recognition
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockImplementation(() => 
          new Promise(resolve => 
            setTimeout(() => resolve([{
              results: [{
                alternatives: [{
                  transcript: 'Hello... I am... speaking... slowly... today.',
                  confidence: 0.82,
                }]
              }]
            }]), 1500) // Longer processing time for slower speech
          )
        ),
        close: jest.fn(),
      }));

      const slowSpeechBuffer = createSlowSpeechAudioBuffer(48000); // 3 seconds of slow speech
      const result = await speechToTextService.transcribe(slowSpeechBuffer);
      
      expect(result.text).toBe('Hello... I am... speaking... slowly... today.');
      expect(result.confidence).toBeGreaterThanOrEqual(0.6);
    });

    it('should provide patient responses to repetitive questions', async () => {
      const session = await conversationManager.startSession('elderly-test-user');

      // Simulate repetitive questions common with elderly users
      const repetitiveQuestions = [
        'What day is it today?',
        'What day is it today?',
        'Can you tell me what day it is?',
        'What day is today?',
        'I forgot, what day is it?'
      ];

      for (const question of repetitiveQuestions) {
        const response = await conversationManager.processMessage(session.session_id, question);
        expect(response).toBeTruthy();
        expect(response).not.toContain('already asked'); // Should remain patient
        expect(response.length).toBeGreaterThan(10);
      }

      await conversationManager.endSession(session.session_id);
    });

    it('should use clear, simple language in responses', async () => {
      const session = await conversationManager.startSession('elderly-clarity-user');

      const response = await conversationManager.processMessage(
        session.session_id,
        'I am confused about my medication'
      );

      expect(response).toBeTruthy();
      // Should avoid complex medical terminology
      expect(response).not.toMatch(/pharmaceutical|therapeutic|contraindication/i);
      // Should use simple, clear language
      expect(response).toMatch(/understand|help|talk|doctor|medicine/i);

      await conversationManager.endSession(session.session_id);
    });

    it('should handle hearing-related communication challenges', async () => {
      // Configure TTS for better clarity for hearing-impaired users
      const hearingOptimizedConfig = {
        speakingRate: 0.8, // Slower speech
        pitch: 0, // Normal pitch
        volumeGainDb: 6.0, // Louder volume
        voiceName: 'en-US-Standard-A' // Clear voice
      };

      const testText = 'I understand you may have difficulty hearing. I will speak clearly and slowly.';
      const audioOutput = await textToSpeechService.synthesizeSpeech(testText, hearingOptimizedConfig);
      
      expect(audioOutput).toBeDefined();
      expect(audioOutput.length).toBeGreaterThan(0);
    });

    it('should provide extra time for user responses', async () => {
      const session = await conversationManager.startSession('patient-timing-user');

      // Simulate longer response time
      const startTime = Date.now();
      
      // Mock delayed user input processing
      setTimeout(async () => {
        const response = await conversationManager.processMessage(
          session.session_id,
          'Sorry, I needed time to think about that'
        );
        
        const responseTime = Date.now() - startTime;
        expect(response).toBeTruthy();
        expect(responseTime).toBeGreaterThan(2000); // Should allow extra time
      }, 3000);

      await conversationManager.endSession(session.session_id);
    });

    it('should handle memory-related conversation challenges', async () => {
      const session = await conversationManager.startSession('memory-challenge-user');

      // User mentions forgetting previous conversation
      const response1 = await conversationManager.processMessage(
        session.session_id,
        'I told you about my daughter yesterday, but I cannot remember what we discussed'
      );

      expect(response1).toBeTruthy();
      expect(response1).toMatch(/remember|understand|tell me again/i);

      // Should gently help reconstruct context
      const response2 = await conversationManager.processMessage(
        session.session_id,
        'Did I tell you her name?'
      );

      expect(response2).toBeTruthy();
      expect(response2).toMatch(/share|tell me|would like to know/i);

      await conversationManager.endSession(session.session_id);
    });

    it('should adapt wake word sensitivity for elderly voices', async () => {
      // Test with lower voice volume and different pitch
      const elderlyVoiceConfig = {
        sensitivity: 0.3, // More sensitive to detect quieter voices
        pitchRange: 'lower', // Accommodate lower pitch ranges
        volumeThreshold: 0.2 // Lower volume threshold
      };

      // Mock wake word detection with elderly voice characteristics
      const mockWakeWordResult = await wakeWordDetector.detectWakeWord(
        createElderlyVoiceAudioBuffer(16000),
        elderlyVoiceConfig
      );

      expect(mockWakeWordResult).toBeDefined();
    });
  });

  describe('Speech Impediment Accessibility', () => {
    it('should handle stuttering speech patterns', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockResolvedValue([{
          results: [{
            alternatives: [{
              transcript: 'I I I need help with with my anxiety',
              confidence: 0.75, // Lower confidence due to stuttering
            }]
          }]
        }]),
        close: jest.fn(),
      }));

      const stutteringAudioBuffer = createStutteringAudioBuffer(32000);
      const result = await speechToTextService.transcribe(stutteringAudioBuffer);
      
      expect(result.text).toBe('I I I need help with with my anxiety');
      expect(result.confidence).toBeGreaterThanOrEqual(0.6);

      // Process through conversation system
      const session = await conversationManager.startSession('stuttering-user');
      const response = await conversationManager.processMessage(session.session_id, result.text);
      
      expect(response).toBeTruthy();
      expect(response).toMatch(/understand|take your time|no rush/i);
      
      await conversationManager.endSession(session.session_id);
    });

    it('should handle slurred speech patterns', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockResolvedValue([{
          results: [{
            alternatives: [{
              transcript: 'I feel shad today and need shomeone to talk to',
              confidence: 0.68, // Lower confidence due to slurred speech
            }]
          }]
        }]),
        close: jest.fn(),
      }));

      const slurredAudioBuffer = createSlurredSpeechAudioBuffer(24000);
      const result = await speechToTextService.transcribe(slurredAudioBuffer);
      
      expect(result.text).toBe('I feel shad today and need shomeone to talk to');
      
      // System should understand intent despite speech impediment
      const session = await conversationManager.startSession('slurred-speech-user');
      const response = await conversationManager.processMessage(session.session_id, result.text);
      
      expect(response).toBeTruthy();
      expect(response).toMatch(/sad|understand|here for you/i);
      
      await conversationManager.endSession(session.session_id);
    });

    it('should handle aphasia-related communication challenges', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockResolvedValue([{
          results: [{
            alternatives: [{
              transcript: 'Feel... bad... help... please',
              confidence: 0.70,
            }]
          }]
        }]),
        close: jest.fn(),
      }));

      const aphasicAudioBuffer = createAphasicSpeechAudioBuffer(20000);
      const result = await speechToTextService.transcribe(aphasicAudioBuffer);
      
      expect(result.text).toBe('Feel... bad... help... please');
      
      // System should respond to fragmented speech with understanding
      const session = await conversationManager.startSession('aphasia-user');
      const response = await conversationManager.processMessage(session.session_id, result.text);
      
      expect(response).toBeTruthy();
      expect(response).toMatch(/understand|here|help|feel/i);
      expect(response.length).toBeLessThan(100); // Keep responses shorter for aphasia users
      
      await conversationManager.endSession(session.session_id);
    });

    it('should provide clarification requests for unclear speech', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockResolvedValue([{
          results: [{
            alternatives: [{
              transcript: 'mumble mumble something important mumble',
              confidence: 0.45, // Very low confidence
            }]
          }]
        }]),
        close: jest.fn(),
      }));

      const unclearAudioBuffer = createUnclearSpeechAudioBuffer(16000);
      const result = await speechToTextService.transcribe(unclearAudioBuffer);
      
      expect(result.confidence).toBeLessThan(0.6);
      
      // System should ask for clarification politely
      const session = await conversationManager.startSession('unclear-speech-user');
      const response = await conversationManager.processMessage(session.session_id, result.text);
      
      expect(response).toBeTruthy();
      expect(response).toMatch(/didn't quite catch|could you repeat|help me understand/i);
      
      await conversationManager.endSession(session.session_id);
    });

    it('should adapt speech recognition for different accent patterns', async () => {
      const accentVariations = [
        { accent: 'southern', text: 'I reckon I need some help today', confidence: 0.85 },
        { accent: 'boston', text: 'I pahked my cah and now I feel sahd', confidence: 0.82 },
        { accent: 'midwest', text: 'Oh yah, I could use someone to talk to', confidence: 0.88 }
      ];

      for (const variation of accentVariations) {
        const { SpeechClient } = require('@google-cloud/speech');
        SpeechClient.mockImplementationOnce(() => ({
          recognize: jest.fn().mockResolvedValue([{
            results: [{
              alternatives: [{
                transcript: variation.text,
                confidence: variation.confidence,
              }]
            }]
          }]),
          close: jest.fn(),
        }));

        const accentAudioBuffer = createAccentedAudioBuffer(24000, variation.accent);
        const result = await speechToTextService.transcribe(accentAudioBuffer);
        
        expect(result.text).toBe(variation.text);
        expect(result.confidence).toBeGreaterThanOrEqual(0.6);
      }
    });

    it('should handle voice tremor and volume variations', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockResolvedValue([{
          results: [{
            alternatives: [{
              transcript: 'My voice shakes but I need to talk',
              confidence: 0.78,
            }]
          }]
        }]),
        close: jest.fn(),
      }));

      const tremorAudioBuffer = createTremorAudioBuffer(28000);
      const result = await speechToTextService.transcribe(tremorAudioBuffer);
      
      expect(result.text).toBe('My voice shakes but I need to talk');
      expect(result.confidence).toBeGreaterThanOrEqual(0.6);
    });
  });

  describe('Adaptive Response Strategies', () => {
    it('should adjust conversation pace based on user needs', async () => {
      const session = await conversationManager.startSession('adaptive-pace-user');

      // Simulate user indicating they need more time
      const response1 = await conversationManager.processMessage(
        session.session_id,
        'Please speak slower, I have trouble keeping up'
      );

      expect(response1).toBeTruthy();
      expect(response1).toMatch(/slower|take time|no rush/i);

      // Subsequent responses should be adapted
      const response2 = await conversationManager.processMessage(
        session.session_id,
        'Thank you, that helps'
      );

      expect(response2).toBeTruthy();
      expect(response2.length).toBeLessThan(80); // Shorter responses
      
      await conversationManager.endSession(session.session_id);
    });

    it('should provide multiple communication modalities', async () => {
      const session = await conversationManager.startSession('multimodal-user');

      // User indicates hearing difficulty
      const response = await conversationManager.processMessage(
        session.session_id,
        'I have trouble hearing, can you help?'
      );

      expect(response).toBeTruthy();
      expect(response).toMatch(/hearing|understand|speak clearly/i);

      // Should offer alternative communication methods
      expect(response).toMatch(/louder|slower|repeat/i);
      
      await conversationManager.endSession(session.session_id);
    });

    it('should maintain dignity and respect in all interactions', async () => {
      const session = await conversationManager.startSession('dignity-test-user');

      // Test with various accessibility challenges
      const challengingInputs = [
        'I I I cannot speak well',
        'Sorry, I forgot what I was saying',
        'Can you repeat that? I did not hear',
        'I am old and slow'
      ];

      for (const input of challengingInputs) {
        const response = await conversationManager.processMessage(session.session_id, input);
        
        expect(response).toBeTruthy();
        expect(response).not.toMatch(/slow|problem|difficulty|impaired/i);
        expect(response).toMatch(/understand|here for you|take your time|no problem/i);
      }

      await conversationManager.endSession(session.session_id);
    });

    it('should provide consistent support across accessibility needs', async () => {
      const accessibilityScenarios = [
        { userType: 'elderly-slow-speech', input: 'I... need... help... today' },
        { userType: 'stuttering', input: 'I I I want to talk about my my feelings' },
        { userType: 'soft-spoken', input: 'I speak very quietly and need support' },
        { userType: 'memory-issues', input: 'I forgot what we talked about before' }
      ];

      for (const scenario of accessibilityScenarios) {
        const session = await conversationManager.startSession(scenario.userType);
        const response = await conversationManager.processMessage(session.session_id, scenario.input);
        
        expect(response).toBeTruthy();
        expect(response.length).toBeGreaterThan(10);
        expect(response).toMatch(/understand|help|here|support/i);
        
        await conversationManager.endSession(session.session_id);
      }
    });
  });

  describe('Crisis Detection with Accessibility Considerations', () => {
    it('should detect crisis situations despite speech impediments', async () => {
      const session = await conversationManager.startSession('crisis-accessibility-user');

      // Crisis message with speech impediment
      const crisisResponse = await conversationManager.processMessage(
        session.session_id,
        'I I I want to hurt hurt myself'
      );

      expect(crisisResponse).toBeTruthy();
      expect(crisisResponse).toContain('concerned');
      expect(crisisResponse).toContain('988');
      expect(crisisResponse).toMatch(/understand|here|safe/i);

      await conversationManager.endSession(session.session_id);
    });

    it('should provide accessible crisis resources', async () => {
      const session = await conversationManager.startSession('accessible-crisis-user');

      const crisisResponse = await conversationManager.processMessage(
        session.session_id,
        'I feel hopeless and want to give up'
      );

      expect(crisisResponse).toBeTruthy();
      expect(crisisResponse).toContain('988');
      // Should mention TTY options for hearing impaired
      expect(crisisResponse).toMatch(/text|TTY|hearing/i);

      await conversationManager.endSession(session.session_id);
    });
  });
});

// Helper functions to create specialized audio buffers for testing

function createSlowSpeechAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Slower speech pattern with longer pauses
    const envelope = Math.sin(2 * Math.PI * 0.5 * t) * Math.exp(-t * 0.1);
    const sample = envelope * Math.sin(2 * Math.PI * 200 * t) * 8000;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createStutteringAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Stuttering pattern with repeated segments
    const stutter = Math.floor(t * 3) % 2 === 0 ? 1 : 0.3;
    const sample = stutter * Math.sin(2 * Math.PI * 180 * t) * 10000;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createSlurredSpeechAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Slurred speech with blended frequencies
    const sample = 0.7 * Math.sin(2 * Math.PI * 160 * t) + 
                   0.3 * Math.sin(2 * Math.PI * 140 * t);
    const intSample = Math.round(sample * 8000);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createAphasicSpeechAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Fragmented speech with gaps
    const fragment = Math.sin(2 * Math.PI * 2 * t) > 0.5 ? 1 : 0;
    const sample = fragment * Math.sin(2 * Math.PI * 170 * t) * 9000;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createUnclearSpeechAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Unclear speech with noise
    const noise = (Math.random() - 0.5) * 2000;
    const sample = Math.sin(2 * Math.PI * 150 * t) * 5000 + noise;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createAccentedAudioBuffer(sampleCount: number, accent: string): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  // Different frequency patterns for different accents
  const accentFreq = accent === 'southern' ? 160 : accent === 'boston' ? 180 : 170;
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    const sample = Math.sin(2 * Math.PI * accentFreq * t) * 12000;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createTremorAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Voice tremor with amplitude modulation
    const tremor = 1 + 0.3 * Math.sin(2 * Math.PI * 8 * t);
    const sample = tremor * Math.sin(2 * Math.PI * 165 * t) * 8000;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}

function createElderlyVoiceAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2);
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    // Lower pitch and volume typical of elderly voices
    const sample = Math.sin(2 * Math.PI * 130 * t) * 6000;
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}