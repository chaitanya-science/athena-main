#!/usr/bin/env node
declare class AIWellnessCompanion {
    private configManager;
    private logger;
    private isShuttingDown;
    private conversationPipeline;
    private initializationStartTime;
    private performanceOptimizationInterval;
    constructor();
    private setupSignalHandlers;
    private setupPerformanceMonitoring;
    private initializeLogger;
    private initializeComponents;
    private initializeAudioServices;
    private initializeMemoryServices;
    private initializeCrisisServices;
    private initializeConversationServices;
    private initializeMonitoringServices;
    private startServices;
    private startAudioServices;
    private startConversationServices;
    private startMonitoringServices;
    private startPerformanceOptimization;
    start(): Promise<void>;
    private shutdown;
    private reload;
}
export { AIWellnessCompanion };
//# sourceMappingURL=main.d.ts.map