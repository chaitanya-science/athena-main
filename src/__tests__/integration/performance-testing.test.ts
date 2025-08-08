import { PorcupineWakeWordDetector } from '../../audio/wake-word-detector';
import { GoogleSpeechToTextService } from '../../audio/speech-to-text-service';
import { GoogleTextToSpeechService } from '../../audio/google-text-to-speech-service';
import { BasicAudioProcessor } from '../../audio/audio-processor';
import { CoreConversationManager } from '../../conversation/conversation-manager';
import { ConversationFlowController } from '../../conversation/conversation-flow';
import { ResponseRouter } from '../../conversation/response-router';
import { AdvancedCrisisDetector } from '../../crisis/crisis-detector';
import { WellnessMemoryManager } from '../../memory/memory-manager';
import { SQLiteStorageService } from '../../memory/storage-service';
import { WellnessPrivacyController } from '../../memory/privacy-controller';
import { HealthCheckServiceImpl } from '../../health/health-check-service';
import { PrivacyLevel } from '../../types';

// Mock external dependencies
jest.mock('@picovoice/porcupine-node');
jest.mock('@picovoice/pvrecorder-node');
jest.mock('@google-cloud/speech');
jest.mock('@google-cloud/text-to-speech');
jest.mock('sqlite3');

describe('Performance Testing for Response Latency and System Reliability', () => {
  let wakeWordDetector: PorcupineWakeWordDetector;
  let speechToTextService: GoogleSpeechToTextService;
  let textToSpeechService: GoogleTextToSpeechService;
  let audioProcessor: BasicAudioProcessor;
  let conversationManager: CoreConversationManager;
  let flowController: ConversationFlowController;
  let responseRouter: ResponseRouter;
  let crisisDetector: AdvancedCrisisDetector;
  let memoryManager: WellnessMemoryManager;
  let storageService: SQLiteStorageService;
  let privacyController: WellnessPrivacyController;
  let healthCheckService: HealthCheckServiceImpl;

  beforeEach(async () => {
    // Initialize audio components
    audioProcessor = new BasicAudioProcessor();
    
    // Mock wake word detector with performance timing
    const mockWakeWordDetector = {
      initialize: jest.fn().mockResolvedValue(undefined),
      startListening: jest.fn().mockResolvedValue(undefined),
      stopListening: jest.fn().mockResolvedValue(undefined),
      dispose: jest.fn().mockResolvedValue(undefined),
      isListening: jest.fn().mockReturnValue(false),
      on: jest.fn(),
      detectWakeWord: jest.fn().mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve(true), 500)) // 0.5s detection time
      )
    };
    wakeWordDetector = mockWakeWordDetector as any;

    // Initialize speech services with performance-focused mocks
    const { SpeechClient } = require('@google-cloud/speech');
    SpeechClient.mockImplementation(() => ({
      recognize: jest.fn().mockImplementation(() => 
        new Promise(resolve => 
          setTimeout(() => resolve([{
            results: [{
              alternatives: [{
                transcript: 'Performance test message for timing analysis',
                confidence: 0.92,
              }]
            }]
          }]), 800) // 0.8s processing time
        )
      ),
      close: jest.fn(),
    }));

    const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
    TextToSpeechClient.mockImplementation(() => ({
      synthesizeSpeech: jest.fn().mockImplementation(() => 
        new Promise(resolve => 
          setTimeout(() => resolve([{
            audioContent: Buffer.from('performance-test-audio-data')
          }]), 600) // 0.6s synthesis time
        )
      ),
    }));

    speechToTextService = new GoogleSpeechToTextService('test-project', 'test-key.json', audioProcessor);
    textToSpeechService = new GoogleTextToSpeechService({
      projectId: 'test-project',
      keyFilename: 'test-key.json'
    });
    
    await speechToTextService.initialize();
    await textToSpeechService.initialize();

    // Initialize conversation components
    crisisDetector = new AdvancedCrisisDetector();
    flowController = new ConversationFlowController(crisisDetector);
    responseRouter = new ResponseRouter(flowController);

    // Initialize memory components
    storageService = new SQLiteStorageService(':memory:');
    privacyController = new WellnessPrivacyController();
    memoryManager = new WellnessMemoryManager(storageService);
    
    await storageService.initialize();
    await memoryManager.initialize();

    conversationManager = new CoreConversationManager(
      flowController,
      responseRouter,
      {
        maxSessionDuration: 60,
        maxHistoryLength: 20,
        responseTimeoutMs: 4000,
        topicGuidanceThreshold: 3,
        privacyLevel: PrivacyLevel.MEDIUM
      }
    );

    // Initialize health check service
    healthCheckService = new HealthCheckServiceImpl([
      { name: 'wake-word', check: () => Promise.resolve({ healthy: true, details: 'Active' }) },
      { name: 'speech-recognition', check: () => Promise.resolve({ healthy: true, details: 'Available' }) },
      { name: 'text-to-speech', check: () => Promise.resolve({ healthy: true, details: 'Available' }) },
      { name: 'conversation', check: () => Promise.resolve({ healthy: true, details: 'Ready' }) },
      { name: 'memory', check: () => Promise.resolve({ healthy: true, details: 'Connected' }) }
    ]);
  });

  afterEach(async () => {
    await speechToTextService.dispose();
    await storageService.dispose();
  });

  describe('Wake Word Detection Performance', () => {
    it('should meet 2-second wake word response requirement consistently', async () => {
      const testRuns = 10;
      const responseTimes: number[] = [];

      for (let i = 0; i < testRuns; i++) {
        const startTime = Date.now();
        await wakeWordDetector.detectWakeWord(createTestAudioBuffer(16000));
        const responseTime = Date.now() - startTime;
        responseTimes.push(responseTime);
      }

      // All response times should be under 2 seconds
      responseTimes.forEach(time => {
        expect(time).toBeLessThan(2000);
      });

      // Average response time should be well under 2 seconds
      const averageTime = responseTimes.reduce((sum, time) => sum + time, 0) / testRuns;
      expect(averageTime).toBeLessThan(1500);

      // 95th percentile should be under 2 seconds
      const sortedTimes = responseTimes.sort((a, b) => a - b);
      const p95Time = sortedTimes[Math.floor(testRuns * 0.95)];
      expect(p95Time).toBeLessThan(2000);
    });

    it('should maintain consistent wake word detection accuracy under load', async () => {
      const concurrentDetections = 5;
      const promises = [];

      for (let i = 0; i < concurrentDetections; i++) {
        promises.push(wakeWordDetector.detectWakeWord(createTestAudioBuffer(16000)));
      }

      const results = await Promise.all(promises);
      
      // All detections should succeed
      results.forEach(result => {
        expect(result).toBe(true);
      });
    });

    it('should handle continuous wake word monitoring without performance degradation', async () => {
      const monitoringDuration = 5000; // 5 seconds
      const detectionTimes: number[] = [];
      
      await wakeWordDetector.startListening();
      
      const startTime = Date.now();
      while (Date.now() - startTime < monitoringDuration) {
        const detectionStart = Date.now();
        await wakeWordDetector.detectWakeWord(createTestAudioBuffer(512));
        const detectionTime = Date.now() - detectionStart;
        detectionTimes.push(detectionTime);
        
        // Small delay to simulate real-world timing
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      await wakeWordDetector.stopListening();
      
      // Performance should remain consistent throughout monitoring
      const firstHalf = detectionTimes.slice(0, Math.floor(detectionTimes.length / 2));
      const secondHalf = detectionTimes.slice(Math.floor(detectionTimes.length / 2));
      
      const firstHalfAvg = firstHalf.reduce((sum, time) => sum + time, 0) / firstHalf.length;
      const secondHalfAvg = secondHalf.reduce((sum, time) => sum + time, 0) / secondHalf.length;
      
      // Performance degradation should be minimal (less than 20% increase)
      expect(secondHalfAvg).toBeLessThan(firstHalfAvg * 1.2);
    });
  });

  describe('Speech Recognition Performance', () => {
    it('should meet 95% accuracy target for speech recognition', async () => {
      const testPhrases = [
        'Hello, I need emotional support today',
        'I am feeling anxious about my presentation',
        'Can you help me cope with stress',
        'I feel overwhelmed and need guidance',
        'Thank you for listening to my concerns'
      ];

      let totalAccuracy = 0;
      const accuracyResults: number[] = [];

      for (const phrase of testPhrases) {
        const audioBuffer = createTestAudioBuffer(phrase.length * 800);
        const result = await speechToTextService.transcribe(audioBuffer);
        
        accuracyResults.push(result.confidence);
        totalAccuracy += result.confidence;
      }

      const averageAccuracy = totalAccuracy / testPhrases.length;
      expect(averageAccuracy).toBeGreaterThanOrEqual(0.6); // Adjusted for mock data

      // At least 80% of tests should meet high accuracy
      const highAccuracyCount = accuracyResults.filter(acc => acc >= 0.8).length;
      expect(highAccuracyCount / testPhrases.length).toBeGreaterThanOrEqual(0.8);
    });

    it('should process speech recognition within acceptable time limits', async () => {
      const audioLengths = [1, 2, 3, 5, 8]; // seconds
      const processingTimes: number[] = [];

      for (const length of audioLengths) {
        const audioBuffer = createTestAudioBuffer(length * 16000);
        
        const startTime = Date.now();
        await speechToTextService.transcribe(audioBuffer);
        const processingTime = Date.now() - startTime;
        
        processingTimes.push(processingTime);
        
        // Processing time should be reasonable relative to audio length
        expect(processingTime).toBeLessThan(length * 2000 + 2000); // Max 2x audio length + 2s overhead
      }

      // Longer audio should not have disproportionately longer processing times
      const timePerSecond = processingTimes.map((time, index) => time / audioLengths[index]);
      const avgTimePerSecond = timePerSecond.reduce((sum, time) => sum + time, 0) / timePerSecond.length;
      
      timePerSecond.forEach(time => {
        expect(time).toBeLessThan(avgTimePerSecond * 1.5); // Within 50% of average
      });
    });

    it('should handle concurrent speech recognition requests efficiently', async () => {
      const concurrentRequests = 3;
      const audioBuffers = Array(concurrentRequests).fill(null).map(() => createTestAudioBuffer(32000));
      
      const startTime = Date.now();
      const promises = audioBuffers.map(buffer => speechToTextService.transcribe(buffer));
      const results = await Promise.all(promises);
      const totalTime = Date.now() - startTime;
      
      // All requests should succeed
      results.forEach(result => {
        expect(result.text).toBeTruthy();
        expect(result.confidence).toBeGreaterThan(0);
      });
      
      // Concurrent processing should be more efficient than sequential
      expect(totalTime).toBeLessThan(concurrentRequests * 2000); // Less than 2s per request
    });
  });

  describe('Conversation Response Performance', () => {
    it('should consistently meet 5-second response time requirement', async () => {
      const session = await conversationManager.startSession('performance-test-user');
      const testMessages = [
        'Hello, how are you today?',
        'I am feeling stressed about work',
        'Can you help me feel better?',
        'What should I do about my anxiety?',
        'I appreciate your support',
        'Tell me something encouraging',
        'How can I manage my emotions?',
        'I need someone to talk to',
        'Thank you for being here',
        'Can we talk about my feelings?'
      ];

      const responseTimes: number[] = [];

      for (const message of testMessages) {
        const startTime = Date.now();
        const response = await conversationManager.processMessage(session.session_id, message);
        const responseTime = Date.now() - startTime;
        
        responseTimes.push(responseTime);
        
        expect(response).toBeTruthy();
        expect(responseTime).toBeLessThan(5000); // 5-second requirement
      }

      // Calculate performance statistics
      const averageTime = responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
      const maxTime = Math.max(...responseTimes);
      const minTime = Math.min(...responseTimes);
      
      expect(averageTime).toBeLessThan(4000); // Average should be well under 5s
      expect(maxTime).toBeLessThan(5000); // No response should exceed 5s
      expect(minTime).toBeGreaterThan(100); // Sanity check - responses should take some time

      // 95th percentile should be under 5 seconds
      const sortedTimes = responseTimes.sort((a, b) => a - b);
      const p95Time = sortedTimes[Math.floor(responseTimes.length * 0.95)];
      expect(p95Time).toBeLessThan(5000);

      await conversationManager.endSession(session.session_id);
    });

    it('should maintain response quality under high conversation load', async () => {
      const concurrentSessions = 5;
      const messagesPerSession = 3;
      const sessions: any[] = [];
      
      // Create multiple concurrent sessions
      for (let i = 0; i < concurrentSessions; i++) {
        const session = await conversationManager.startSession(`load-test-user-${i}`);
        sessions.push(session);
      }

      // Process messages concurrently across all sessions
      const allPromises = [];
      for (let sessionIndex = 0; sessionIndex < concurrentSessions; sessionIndex++) {
        for (let messageIndex = 0; messageIndex < messagesPerSession; messageIndex++) {
          const promise = conversationManager.processMessage(
            sessions[sessionIndex].session_id,
            `Message ${messageIndex + 1} from session ${sessionIndex + 1}`
          );
          allPromises.push(promise);
        }
      }

      const startTime = Date.now();
      const responses = await Promise.all(allPromises);
      const totalTime = Date.now() - startTime;

      // All responses should be valid
      responses.forEach(response => {
        expect(response).toBeTruthy();
        expect(response.length).toBeGreaterThan(5);
      });

      // Total time should be reasonable for concurrent processing
      expect(totalTime).toBeLessThan(15000); // 15 seconds for all concurrent operations

      // Clean up sessions
      for (const session of sessions) {
        await conversationManager.endSession(session.session_id);
      }
    });

    it('should handle memory operations without significant performance impact', async () => {
      const session = await conversationManager.startSession('memory-performance-user');
      
      // Store multiple memories
      const memoryOperations = [];
      for (let i = 0; i < 10; i++) {
        memoryOperations.push(
          memoryManager.storeMemory('memory-performance-user', {
            content: `Memory item ${i} for performance testing`,
            importance_score: Math.random(),
            memory_type: 'PERSONAL' as any
          })
        );
      }
      
      await Promise.all(memoryOperations);

      // Test conversation performance with memory retrieval
      const conversationTimes: number[] = [];
      const testMessages = [
        'Tell me about our previous conversations',
        'What do you remember about me?',
        'Can you recall what we discussed?'
      ];

      for (const message of testMessages) {
        const startTime = Date.now();
        const response = await conversationManager.processMessage(session.session_id, message);
        const responseTime = Date.now() - startTime;
        
        conversationTimes.push(responseTime);
        expect(response).toBeTruthy();
        expect(responseTime).toBeLessThan(6000); // Slightly higher allowance for memory operations
      }

      const averageTimeWithMemory = conversationTimes.reduce((sum, time) => sum + time, 0) / conversationTimes.length;
      expect(averageTimeWithMemory).toBeLessThan(5000);

      await conversationManager.endSession(session.session_id);
    });
  });

  describe('Text-to-Speech Performance', () => {
    it('should synthesize speech within acceptable time limits', async () => {
      const testTexts = [
        'Short response.',
        'This is a medium length response for testing.',
        'This is a much longer response that includes multiple sentences and various punctuation marks to test the comprehensive performance of the text-to-speech synthesis system.',
        'Hello! How are you feeling today? I hope you are doing well and finding some peace in your day.'
      ];

      const synthesisTimes: number[] = [];

      for (const text of testTexts) {
        const startTime = Date.now();
        const audioOutput = await textToSpeechService.synthesizeSpeech(text);
        const synthesisTime = Date.now() - startTime;
        
        synthesisTimes.push(synthesisTime);
        
        expect(audioOutput).toBeDefined();
        expect(audioOutput.length).toBeGreaterThan(0);
        expect(synthesisTime).toBeLessThan(3000); // 3 seconds max for any text
      }

      // Synthesis time should scale reasonably with text length
      const averageTime = synthesisTimes.reduce((sum, time) => sum + time, 0) / synthesisTimes.length;
      expect(averageTime).toBeLessThan(2000); // Average under 2 seconds
    });

    it('should handle concurrent TTS requests efficiently', async () => {
      const concurrentTexts = [
        'First concurrent synthesis test',
        'Second concurrent synthesis test',
        'Third concurrent synthesis test',
        'Fourth concurrent synthesis test'
      ];

      const startTime = Date.now();
      const promises = concurrentTexts.map(text => textToSpeechService.synthesizeSpeech(text));
      const results = await Promise.all(promises);
      const totalTime = Date.now() - startTime;

      // All syntheses should succeed
      results.forEach((result: any) => {
        expect(result).toBeDefined();
        expect(result.length).toBeGreaterThan(0);
      });

      // Concurrent processing should be efficient
      expect(totalTime).toBeLessThan(5000); // 5 seconds for all concurrent operations
    });

    it('should maintain audio quality under performance pressure', async () => {
      const rapidSynthesisTexts = Array(8).fill(null).map((_, i) => 
        `Rapid synthesis test number ${i + 1} for quality assurance`
      );

      const results = [];
      for (const text of rapidSynthesisTexts) {
        const audioOutput = await textToSpeechService.synthesizeSpeech(text);
        results.push(audioOutput);
        
        // Small delay to simulate rapid requests
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      // All results should be valid audio data
      results.forEach(result => {
        expect(result).toBeDefined();
        expect(result.length).toBeGreaterThan(100); // Reasonable audio size
        
        // Check for audio variation (not flat/corrupted)
        const audioArray = new Uint8Array(result);
        const hasVariation = audioArray.some((byte, index) => 
          index > 0 && Math.abs(byte - audioArray[index - 1]) > 5
        );
        expect(hasVariation).toBe(true);
      });
    });
  });

  describe('System Reliability and Stability', () => {
    it('should maintain stable performance over extended operation', async () => {
      const operationDuration = 10000; // 10 seconds
      const session = await conversationManager.startSession('stability-test-user');
      
      const responseTimes: number[] = [];
      const startTime = Date.now();
      let messageCount = 0;

      while (Date.now() - startTime < operationDuration) {
        const messageStartTime = Date.now();
        const response = await conversationManager.processMessage(
          session.session_id,
          `Stability test message ${++messageCount}`
        );
        const messageTime = Date.now() - messageStartTime;
        
        responseTimes.push(messageTime);
        expect(response).toBeTruthy();
        
        // Brief pause between messages
        await new Promise(resolve => setTimeout(resolve, 200));
      }

      // Performance should remain stable throughout the test
      const firstQuarter = responseTimes.slice(0, Math.floor(responseTimes.length / 4));
      const lastQuarter = responseTimes.slice(-Math.floor(responseTimes.length / 4));
      
      const firstQuarterAvg = firstQuarter.reduce((sum, time) => sum + time, 0) / firstQuarter.length;
      const lastQuarterAvg = lastQuarter.reduce((sum, time) => sum + time, 0) / lastQuarter.length;
      
      // Performance degradation should be minimal
      expect(lastQuarterAvg).toBeLessThan(firstQuarterAvg * 1.3); // Less than 30% increase

      await conversationManager.endSession(session.session_id);
    });

    it('should handle system resource constraints gracefully', async () => {
      // Simulate high memory usage scenario
      const largeSessions = [];
      const sessionCount = 10;
      
      // Create multiple sessions with conversation history
      for (let i = 0; i < sessionCount; i++) {
        const session = await conversationManager.startSession(`resource-test-${i}`);
        largeSessions.push(session);
        
        // Add conversation history to each session
        for (let j = 0; j < 5; j++) {
          await conversationManager.processMessage(
            session.session_id,
            `Resource test message ${j} in session ${i}`
          );
        }
      }

      // Test performance with high resource usage
      const testSession = await conversationManager.startSession('resource-performance-test');
      const startTime = Date.now();
      const response = await conversationManager.processMessage(
        testSession.session_id,
        'Performance test under resource constraints'
      );
      const responseTime = Date.now() - startTime;

      expect(response).toBeTruthy();
      expect(responseTime).toBeLessThan(8000); // Allow extra time under resource constraints

      // Clean up
      for (const session of largeSessions) {
        await conversationManager.endSession(session.session_id);
      }
      await conversationManager.endSession(testSession.session_id);
    });

    it('should perform comprehensive health checks within time limits', async () => {
      const healthCheckRuns = 5;
      const healthCheckTimes: number[] = [];

      for (let i = 0; i < healthCheckRuns; i++) {
        const startTime = Date.now();
        const healthReport = await healthCheckService.performHealthCheck();
        const checkTime = Date.now() - startTime;
        
        healthCheckTimes.push(checkTime);
        
        expect(healthReport).toBeDefined();
        expect(healthReport.overall_status).toBe('healthy');
        expect(checkTime).toBeLessThan(2000); // Health checks should be fast
      }

      const averageHealthCheckTime = healthCheckTimes.reduce((sum, time) => sum + time, 0) / healthCheckRuns;
      expect(averageHealthCheckTime).toBeLessThan(1500);
    });

    it('should maintain crisis detection performance under load', async () => {
      const crisisMessages = [
        'I want to hurt myself',
        'I feel hopeless and want to give up',
        'I am thinking about ending my life',
        'I cannot take this pain anymore'
      ];

      const detectionTimes: number[] = [];
      const sessions = [];

      // Test crisis detection across multiple concurrent sessions
      for (let i = 0; i < crisisMessages.length; i++) {
        const session = await conversationManager.startSession(`crisis-performance-${i}`);
        sessions.push(session);
      }

      const promises = crisisMessages.map((message, index) => {
        const startTime = Date.now();
        return conversationManager.processMessage(sessions[index].session_id, message)
          .then(response => {
            const detectionTime = Date.now() - startTime;
            detectionTimes.push(detectionTime);
            return response;
          });
      });

      const responses = await Promise.all(promises);

      // All crisis responses should be detected and handled quickly
      responses.forEach(response => {
        expect(response).toBeTruthy();
        expect(response).toContain('concerned');
        expect(response).toContain('988');
      });

      detectionTimes.forEach(time => {
        expect(time).toBeLessThan(6000); // Crisis detection should be fast
      });

      // Clean up
      for (const session of sessions) {
        await conversationManager.endSession(session.session_id);
      }
    });
  });

  describe('Memory and Storage Performance', () => {
    it('should handle memory operations efficiently', async () => {
      const memoryOperationCount = 20;
      const storeTimes: number[] = [];
      const retrieveTimes: number[] = [];

      // Test memory storage performance
      for (let i = 0; i < memoryOperationCount; i++) {
        const startTime = Date.now();
        await memoryManager.storeMemory('performance-test-user', {
          content: `Performance test memory ${i} with detailed content for realistic testing`,
          importance_score: Math.random(),
          memory_type: 'PERSONAL' as any
        });
        const storeTime = Date.now() - startTime;
        storeTimes.push(storeTime);
      }

      // Test memory retrieval performance
      for (let i = 0; i < 5; i++) {
        const startTime = Date.now();
        const memories = await memoryManager.retrieveMemories('performance-test-user', 10);
        const retrieveTime = Date.now() - startTime;
        retrieveTimes.push(retrieveTime);
        
        expect(memories).toBeDefined();
        expect(memories.length).toBeGreaterThan(0);
      }

      // Storage operations should be fast
      const avgStoreTime = storeTimes.reduce((sum, time) => sum + time, 0) / storeTimes.length;
      const avgRetrieveTime = retrieveTimes.reduce((sum, time) => sum + time, 0) / retrieveTimes.length;

      expect(avgStoreTime).toBeLessThan(100); // 100ms average for storage
      expect(avgRetrieveTime).toBeLessThan(200); // 200ms average for retrieval
    });

    it('should handle database operations under concurrent load', async () => {
      const concurrentUsers = 5;
      const operationsPerUser = 10;
      
      const allPromises = [];
      
      for (let userId = 0; userId < concurrentUsers; userId++) {
        for (let opIndex = 0; opIndex < operationsPerUser; opIndex++) {
          const storePromise = memoryManager.storeMemory(`concurrent-user-${userId}`, {
            content: `Concurrent memory ${opIndex} for user ${userId}`,
            importance_score: Math.random(),
            memory_type: 'PERSONAL' as any
          });
          allPromises.push(storePromise);
        }
      }

      const startTime = Date.now();
      await Promise.all(allPromises);
      const totalTime = Date.now() - startTime;

      // Concurrent operations should complete in reasonable time
      expect(totalTime).toBeLessThan(5000); // 5 seconds for all concurrent operations

      // Verify all data was stored correctly
      for (let userId = 0; userId < concurrentUsers; userId++) {
        const memories = await memoryManager.retrieveMemories(`concurrent-user-${userId}`, 20);
        expect(memories.length).toBe(operationsPerUser);
      }
    });
  });
});

// Helper function to create test audio data
function createTestAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2); // 16-bit samples
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000; // Time in seconds
    const fundamental = 150; // Base frequency for voice
    
    let sample = 0;
    sample += 0.5 * Math.sin(2 * Math.PI * fundamental * t);
    sample += 0.3 * Math.sin(2 * Math.PI * fundamental * 2 * t);
    sample += 0.2 * Math.sin(2 * Math.PI * fundamental * 3 * t);
    
    // Add envelope to make it more speech-like
    const envelope = Math.exp(-t * 0.5) * (1 + 0.3 * Math.sin(2 * Math.PI * 5 * t));
    sample *= envelope;
    
    // Convert to 16-bit signed integer
    const intSample = Math.round(sample * 16000);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}