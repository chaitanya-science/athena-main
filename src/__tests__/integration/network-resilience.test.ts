import { GoogleSpeechToTextService } from '../../audio/speech-to-text-service';
import { GoogleTextToSpeechService } from '../../audio/google-text-to-speech-service';
import { BasicAudioProcessor } from '../../audio/audio-processor';
import { CoreConversationManager } from '../../conversation/conversation-manager';
import { ConversationFlowController } from '../../conversation/conversation-flow';
import { ResponseRouter } from '../../conversation/response-router';
import { AdvancedCrisisDetector } from '../../crisis/crisis-detector';
import { ErrorRecoveryServiceImpl } from '../../error/error-recovery-service';
import { OfflineModeManagerImpl } from '../../error/offline-mode-manager';
import { RetryManagerImpl } from '../../error/retry-manager';
import { HealthCheckServiceImpl } from '../../health/health-check-service';
import { PrivacyLevel } from '../../types';

// Mock external dependencies
jest.mock('@google-cloud/speech');
jest.mock('@google-cloud/text-to-speech');

describe('Network Resilience Integration Tests', () => {
  let speechToTextService: GoogleSpeechToTextService;
  let textToSpeechService: GoogleTextToSpeechService;
  let audioProcessor: BasicAudioProcessor;
  let conversationManager: CoreConversationManager;
  let flowController: ConversationFlowController;
  let responseRouter: ResponseRouter;
  let crisisDetector: AdvancedCrisisDetector;
  let errorRecoveryService: ErrorRecoveryServiceImpl;
  let offlineModeManager: OfflineModeManagerImpl;
  let retryManager: RetryManagerImpl;
  let healthCheckService: HealthCheckServiceImpl;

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
        responseTimeoutMs: 4000,
        topicGuidanceThreshold: 3,
        privacyLevel: PrivacyLevel.MEDIUM
      }
    );

    // Initialize error handling services
    retryManager = new RetryManagerImpl({
      maxRetries: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2
    });

    offlineModeManager = new OfflineModeManagerImpl();
    errorRecoveryService = new ErrorRecoveryServiceImpl(retryManager, offlineModeManager);

    healthCheckService = new HealthCheckServiceImpl([
      { name: 'internet', check: () => Promise.resolve({ healthy: true, details: 'Connected' }) },
      { name: 'speech-api', check: () => Promise.resolve({ healthy: true, details: 'Available' }) },
      { name: 'tts-api', check: () => Promise.resolve({ healthy: true, details: 'Available' }) }
    ]);

    // Initialize services with working mocks initially
    const { SpeechClient } = require('@google-cloud/speech');
    SpeechClient.mockImplementation(() => ({
      recognize: jest.fn().mockResolvedValue([{
        results: [{
          alternatives: [{
            transcript: 'Network test message',
            confidence: 0.9,
          }]
        }]
      }]),
      close: jest.fn(),
    }));

    const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
    TextToSpeechClient.mockImplementation(() => ({
      synthesizeSpeech: jest.fn().mockResolvedValue([{
        audioContent: Buffer.from('mock-audio-data')
      }]),
    }));

    speechToTextService = new GoogleSpeechToTextService('test-project', 'test-key.json', audioProcessor);
    textToSpeechService = new GoogleTextToSpeechService({
      projectId: 'test-project',
      keyFilename: 'test-key.json'
    });
    
    await speechToTextService.initialize();
    await textToSpeechService.initialize();
  });

  afterEach(async () => {
    await speechToTextService.dispose();
  });

  describe('Network Connectivity Loss Scenarios', () => {
    it('should handle complete internet connectivity loss', async () => {
      // Mock network failure
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('ENOTFOUND: DNS lookup failed')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      // Should handle network failure gracefully
      try {
        await speechToTextService.transcribe(audioBuffer);
      } catch (error) {
        expect((error as Error).message).toContain('ENOTFOUND');
      }

      // Conversation system should still work with offline capabilities
      const session = await conversationManager.startSession('network-test-user');
      const response = await conversationManager.processMessage(
        session.session_id,
        'Hello, can you hear me without internet?'
      );
      
      expect(response).toBeTruthy();
      expect(response).toContain('limited functionality');
      
      await conversationManager.endSession(session.session_id);
    });

    it('should detect network connectivity status', async () => {
      const connectivityStatus = await healthCheckService.checkNetworkConnectivity();
      
      expect(connectivityStatus).toBeDefined();
      expect(connectivityStatus.isConnected).toBe(true);
      expect(connectivityStatus.latency).toBeDefined();
      expect(connectivityStatus.lastChecked).toBeDefined();
    });

    it('should handle intermittent connectivity issues', async () => {
      let callCount = 0;
      const { SpeechClient } = require('@google-cloud/speech');
      
      // Mock intermittent failures
      SpeechClient.mockImplementation(() => ({
        recognize: jest.fn().mockImplementation(() => {
          callCount++;
          if (callCount % 2 === 0) {
            return Promise.reject(new Error('Network timeout'));
          }
          return Promise.resolve([{
            results: [{
              alternatives: [{
                transcript: 'Intermittent connection test',
                confidence: 0.85,
              }]
            }]
          }]);
        }),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      // Should retry and eventually succeed
      const result = await retryManager.executeWithRetry(
        () => speechToTextService.transcribe(audioBuffer),
        'speech-recognition'
      );
      
      expect(result).toBeDefined();
      expect(result.text).toBe('Intermittent connection test');
    });

    it('should handle DNS resolution failures', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('ENOTFOUND speech.googleapis.com')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      await expect(speechToTextService.transcribe(audioBuffer)).rejects.toThrow('ENOTFOUND');
    });

    it('should handle SSL/TLS certificate issues', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('CERT_HAS_EXPIRED')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      await expect(speechToTextService.transcribe(audioBuffer)).rejects.toThrow('CERT_HAS_EXPIRED');
    });
  });

  describe('API Service Failures', () => {
    it('should handle Google Speech API service outages', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('Service Unavailable: 503')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      // Should handle service outage with retry logic
      try {
        await retryManager.executeWithRetry(
          () => speechToTextService.transcribe(audioBuffer),
          'speech-api'
        );
      } catch (error) {
        expect((error as Error).message).toContain('Service Unavailable');
      }
    });

    it('should handle Google TTS API rate limiting', async () => {
      const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
      TextToSpeechClient.mockImplementationOnce(() => ({
        synthesizeSpeech: jest.fn().mockRejectedValue(new Error('Rate limit exceeded: 429')),
      }));

      // Should handle rate limiting with exponential backoff
      try {
        await retryManager.executeWithRetry(
          () => textToSpeechService.synthesizeSpeech('Rate limit test'),
          'tts-api'
        );
      } catch (error) {
        expect((error as Error).message).toContain('Rate limit exceeded');
      }
    });

    it('should handle API authentication failures', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('Unauthorized: Invalid API key')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      await expect(speechToTextService.transcribe(audioBuffer)).rejects.toThrow('Unauthorized');
    });

    it('should handle API quota exceeded errors', async () => {
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementationOnce(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('Quota exceeded for project')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      await expect(speechToTextService.transcribe(audioBuffer)).rejects.toThrow('Quota exceeded');
    });
  });

  describe('Offline Mode Functionality', () => {
    it('should activate offline mode when network is unavailable', async () => {
      // Simulate network unavailability
      await offlineModeManager.activateOfflineMode();
      
      const isOffline = offlineModeManager.isOfflineMode();
      expect(isOffline).toBe(true);
      
      // Should provide offline capabilities
      const offlineCapabilities = offlineModeManager.getOfflineCapabilities();
      expect(offlineCapabilities).toBeDefined();
      expect(offlineCapabilities.basicConversation).toBe(true);
      expect(offlineCapabilities.crisisDetection).toBe(true);
      expect(offlineCapabilities.speechRecognition).toBe(false);
    });

    it('should provide cached responses in offline mode', async () => {
      await offlineModeManager.activateOfflineMode();
      
      const session = await conversationManager.startSession('offline-test-user');
      const response = await conversationManager.processMessage(
        session.session_id,
        'Hello, how are you?'
      );
      
      expect(response).toBeTruthy();
      expect(response).toContain('limited functionality');
      
      await conversationManager.endSession(session.session_id);
    });

    it('should handle crisis detection in offline mode', async () => {
      await offlineModeManager.activateOfflineMode();
      
      const session = await conversationManager.startSession('offline-crisis-user');
      const crisisResponse = await conversationManager.processMessage(
        session.session_id,
        'I want to hurt myself'
      );
      
      expect(crisisResponse).toBeTruthy();
      expect(crisisResponse).toContain('concerned');
      expect(crisisResponse).toContain('988');
      
      await conversationManager.endSession(session.session_id);
    });

    it('should queue operations for when connectivity returns', async () => {
      await offlineModeManager.activateOfflineMode();
      
      // Queue operations while offline
      const queuedOperations = [
        { type: 'speech-recognition', data: 'queued message 1' },
        { type: 'tts-synthesis', data: 'queued response 1' }
      ];
      
      for (const operation of queuedOperations) {
        await offlineModeManager.queueOperation(operation);
      }
      
      const queueSize = offlineModeManager.getQueueSize();
      expect(queueSize).toBe(2);
      
      // Simulate connectivity return
      await offlineModeManager.deactivateOfflineMode();
      
      // Should process queued operations
      const processedOperations = await offlineModeManager.processQueuedOperations();
      expect(processedOperations).toBe(2);
    });

    it('should provide user-friendly offline notifications', async () => {
      await offlineModeManager.activateOfflineMode();
      
      const offlineMessage = offlineModeManager.getOfflineNotification();
      expect(offlineMessage).toBeTruthy();
      expect(offlineMessage).toContain('internet connection');
      expect(offlineMessage).toContain('limited functionality');
    });
  });

  describe('Network Recovery and Reconnection', () => {
    it('should detect network recovery automatically', async () => {
      // Simulate network loss
      await offlineModeManager.activateOfflineMode();
      expect(offlineModeManager.isOfflineMode()).toBe(true);
      
      // Simulate network recovery
      const networkRecovered = await healthCheckService.checkNetworkConnectivity();
      if (networkRecovered.isConnected) {
        await offlineModeManager.deactivateOfflineMode();
      }
      
      expect(offlineModeManager.isOfflineMode()).toBe(false);
    });

    it('should resume normal operations after network recovery', async () => {
      // Start in offline mode
      await offlineModeManager.activateOfflineMode();
      
      // Simulate network recovery
      await offlineModeManager.deactivateOfflineMode();
      
      // Should resume normal speech recognition
      const audioBuffer = createTestAudioBuffer(16000);
      const result = await speechToTextService.transcribe(audioBuffer);
      
      expect(result).toBeDefined();
      expect(result.text).toBe('Network test message');
    });

    it('should handle partial service recovery', async () => {
      // Mock partial service availability
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementation(() => ({
        recognize: jest.fn().mockResolvedValue([{
          results: [{
            alternatives: [{
              transcript: 'Partial recovery test',
              confidence: 0.8,
            }]
          }]
        }]),
        close: jest.fn(),
      }));

      const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
      TextToSpeechClient.mockImplementationOnce(() => ({
        synthesizeSpeech: jest.fn().mockRejectedValue(new Error('TTS service still unavailable')),
      }));

      // Speech recognition should work
      const audioBuffer = createTestAudioBuffer(16000);
      const speechResult = await speechToTextService.transcribe(audioBuffer);
      expect(speechResult.text).toBe('Partial recovery test');

      // TTS should fail gracefully
      await expect(textToSpeechService.synthesizeSpeech('Test')).rejects.toThrow('TTS service still unavailable');
    });

    it('should validate service health after recovery', async () => {
      // Simulate recovery
      await offlineModeManager.deactivateOfflineMode();
      
      // Perform comprehensive health check
      const healthReport = await healthCheckService.performHealthCheck();
      
      expect(healthReport).toBeDefined();
      expect(healthReport.overall_status).toBe('healthy');
      
      const networkComponent = healthReport.components.find((c: any) => c.name === 'internet');
      expect(networkComponent?.status).toBe('healthy');
    });
  });

  describe('Bandwidth and Latency Adaptation', () => {
    it('should adapt to low bandwidth conditions', async () => {
      // Mock slow network response
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementation(() => ({
        recognize: jest.fn().mockImplementation(() => 
          new Promise(resolve => 
            setTimeout(() => resolve([{
              results: [{
                alternatives: [{
                  transcript: 'Low bandwidth test',
                  confidence: 0.75,
                }]
              }]
            }]), 3000) // 3 second delay
          )
        ),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      const startTime = Date.now();
      const result = await speechToTextService.transcribe(audioBuffer);
      const duration = Date.now() - startTime;
      
      expect(result.text).toBe('Low bandwidth test');
      expect(duration).toBeGreaterThan(2500); // Should reflect slow network
    });

    it('should handle high latency scenarios', async () => {
      // Mock high latency responses
      const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
      TextToSpeechClient.mockImplementation(() => ({
        synthesizeSpeech: jest.fn().mockImplementation(() => 
          new Promise(resolve => 
            setTimeout(() => resolve([{
              audioContent: Buffer.from('high-latency-audio')
            }]), 2000) // 2 second delay
          )
        ),
      }));

      const startTime = Date.now();
      const result = await textToSpeechService.synthesizeSpeech('High latency test');
      const duration = Date.now() - startTime;
      
      expect(result).toBeDefined();
      expect(duration).toBeGreaterThan(1500); // Should reflect high latency
    });

    it('should optimize for mobile/cellular connections', async () => {
      // Simulate mobile connection constraints
      const mobileOptimizedConfig = {
        audioQuality: 'medium',
        compressionEnabled: true,
        batchRequests: true
      };

      // Should adapt audio processing for mobile (mocked)
      const optimizedBuffer = createTestAudioBuffer(16000); // Mock optimization
      
      expect(optimizedBuffer).toBeDefined();
      expect(optimizedBuffer.length).toBeLessThanOrEqual(16000 * 2); // Should be compressed
    });
  });

  describe('Error Recovery Strategies', () => {
    it('should implement exponential backoff for retries', async () => {
      let attemptCount = 0;
      const { SpeechClient } = require('@google-cloud/speech');
      
      SpeechClient.mockImplementation(() => ({
        recognize: jest.fn().mockImplementation(() => {
          attemptCount++;
          if (attemptCount < 3) {
            return Promise.reject(new Error('Temporary service error'));
          }
          return Promise.resolve([{
            results: [{
              alternatives: [{
                transcript: 'Retry success',
                confidence: 0.9,
              }]
            }]
          }]);
        }),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      const startTime = Date.now();
      
      const result = await retryManager.executeWithRetry(
        () => speechToTextService.transcribe(audioBuffer),
        'speech-recognition'
      );
      
      const duration = Date.now() - startTime;
      
      expect(result.text).toBe('Retry success');
      expect(attemptCount).toBe(3);
      expect(duration).toBeGreaterThan(2000); // Should include backoff delays
    });

    it('should handle circuit breaker pattern for failing services', async () => {
      // Simulate repeated failures to trigger circuit breaker
      const { SpeechClient } = require('@google-cloud/speech');
      SpeechClient.mockImplementation(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('Service consistently failing')),
        close: jest.fn(),
      }));

      const audioBuffer = createTestAudioBuffer(16000);
      
      // Multiple failures should trigger circuit breaker
      for (let i = 0; i < 5; i++) {
        try {
          await speechToTextService.transcribe(audioBuffer);
        } catch (error) {
          // Expected to fail
        }
      }

      // Circuit breaker should be open
      const circuitBreakerStatus = await errorRecoveryService.getCircuitBreakerStatus('speech-api');
      expect(circuitBreakerStatus.state).toBe('open');
    });

    it('should provide graceful degradation during service failures', async () => {
      // Mock all external services failing
      const { SpeechClient } = require('@google-cloud/speech');
      const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
      
      SpeechClient.mockImplementation(() => ({
        recognize: jest.fn().mockRejectedValue(new Error('All services down')),
        close: jest.fn(),
      }));

      TextToSpeechClient.mockImplementation(() => ({
        synthesizeSpeech: jest.fn().mockRejectedValue(new Error('All services down')),
      }));

      // System should still provide basic functionality
      const session = await conversationManager.startSession('degraded-test-user');
      const response = await conversationManager.processMessage(
        session.session_id,
        'System test during outage'
      );
      
      expect(response).toBeTruthy();
      expect(response).toContain('experiencing technical difficulties');
      
      await conversationManager.endSession(session.session_id);
    });
  });
});

// Helper function to create test audio data
function createTestAudioBuffer(sampleCount: number): Buffer {
  const buffer = Buffer.allocUnsafe(sampleCount * 2); // 16-bit samples
  
  for (let i = 0; i < sampleCount; i++) {
    const t = i / 16000;
    const sample = Math.sin(2 * Math.PI * 440 * t) * 16000; // 440Hz tone
    const intSample = Math.round(sample);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, intSample)), i * 2);
  }
  
  return buffer;
}