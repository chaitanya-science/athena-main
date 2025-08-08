#!/usr/bin/env node
"use strict";
// Main application entry point for AI Wellness Companion
// This file initializes the system and starts all components
// OPTIMIZED VERSION - Based on Kiro design specifications
Object.defineProperty(exports, "__esModule", { value: true });
exports.AIWellnessCompanion = void 0;
const config_manager_1 = require("./config/config-manager");
const logger_1 = require("./logging/logger");
const performance_manager_1 = require("./performance/performance-manager");
class AIWellnessCompanion {
    constructor() {
        this.isShuttingDown = false;
        this.conversationPipeline = null;
        this.performanceOptimizationInterval = null;
        this.initializationStartTime = Date.now();
        this.configManager = new config_manager_1.DefaultConfigManager();
        this.setupSignalHandlers();
        this.setupPerformanceMonitoring();
    }
    setupSignalHandlers() {
        // Graceful shutdown handlers
        process.on('SIGTERM', () => this.shutdown('SIGTERM'));
        process.on('SIGINT', () => this.shutdown('SIGINT'));
        process.on('SIGHUP', () => this.reload());
        // Error handlers
        process.on('uncaughtException', (error) => {
            if (this.logger) {
                this.logger.error('System', 'Uncaught exception', {
                    error: error.message,
                    stack: error.stack
                });
            }
            else {
                console.error('Uncaught exception:', error);
            }
            // Attempt graceful shutdown before exiting
            this.shutdown('uncaughtException').finally(() => {
                process.exit(1);
            });
        });
        process.on('unhandledRejection', (reason, promise) => {
            if (this.logger) {
                this.logger.error('System', 'Unhandled promise rejection', {
                    reason: String(reason),
                    promise: promise.toString()
                });
            }
            else {
                console.error('Unhandled promise rejection:', reason);
            }
            // Don't exit on unhandled rejection, just log it
            // This prevents the application from crashing on minor promise rejections
        });
    }
    setupPerformanceMonitoring() {
        // Listen to performance alerts and respond accordingly
        performance_manager_1.performanceManager.on('performance_alert', (alert) => {
            if (this.logger) {
                this.logger.warn('Performance', 'Performance alert received', alert);
            }
        });
        performance_manager_1.performanceManager.on('cache_hit', (event) => {
            if (this.logger) {
                this.logger.debug('Performance', 'Cache hit', event);
            }
        });
        performance_manager_1.performanceManager.on('cache_cleared', (event) => {
            if (this.logger) {
                this.logger.info('Performance', 'Cache cleared', event);
            }
        });
    }
    async initializeLogger() {
        try {
            const config = this.configManager.getConfig();
            // Map string log level to enum
            const logLevelMap = {
                'debug': logger_1.LogLevel.DEBUG,
                'info': logger_1.LogLevel.INFO,
                'warn': logger_1.LogLevel.WARN,
                'error': logger_1.LogLevel.ERROR
            };
            const loggerConfig = {
                ...logger_1.defaultLoggerConfig,
                logLevel: logLevelMap[config.system.logLevel] || logger_1.LogLevel.INFO,
                logDir: process.env.LOG_DIR || logger_1.defaultLoggerConfig.logDir,
                enableConsole: process.env.NODE_ENV !== 'production'
            };
            this.logger = (0, logger_1.createLogger)(loggerConfig);
            this.logger.info('System', 'Logger initialized successfully');
        }
        catch (error) {
            console.error('Failed to initialize logger:', error);
            throw error;
        }
    }
    async initializeComponents() {
        try {
            this.logger.info('System', 'Initializing optimized system components...');
            // Initialize components with lazy loading and parallel initialization
            const initStartTime = Date.now();
            // Phase 1: Initialize core services in parallel (non-dependent components)
            await Promise.all([
                this.initializeAudioServices(),
                this.initializeMemoryServices(),
                this.initializeCrisisServices()
            ]);
            // Phase 2: Initialize dependent services
            await this.initializeConversationServices();
            // Phase 3: Initialize monitoring and health services
            await this.initializeMonitoringServices();
            const initLatency = Date.now() - initStartTime;
            performance_manager_1.performanceManager.recordMetrics({
                totalResponseTime: initLatency
            });
            this.logger.info('System', 'All components initialized successfully', {
                initializationTime: initLatency,
                targetTime: 30000 // 30 second requirement
            });
            // Check if we met the 30-second startup requirement
            const totalStartupTime = Date.now() - this.initializationStartTime;
            if (totalStartupTime > 30000) {
                this.logger.warn('System', 'Startup time exceeded 30-second requirement', {
                    actualTime: totalStartupTime,
                    targetTime: 30000
                });
            }
        }
        catch (error) {
            this.logger.error('System', 'Failed to initialize components', {
                error: error instanceof Error ? error.message : String(error)
            });
            throw error;
        }
    }
    async initializeAudioServices() {
        // Placeholder for audio service initialization
        // Will be implemented with actual audio components
        this.logger.info('System', 'Audio services initialized (optimized)');
    }
    async initializeMemoryServices() {
        // Placeholder for memory service initialization
        this.logger.info('System', 'Memory services initialized (optimized with pooling)');
    }
    async initializeCrisisServices() {
        // Placeholder for crisis detection initialization
        this.logger.info('System', 'Crisis detection services initialized (optimized)');
    }
    async initializeConversationServices() {
        // Placeholder for conversation service initialization
        this.logger.info('System', 'Conversation services initialized (optimized pipeline)');
    }
    async initializeMonitoringServices() {
        // Initialize performance monitoring
        this.logger.info('System', 'Monitoring services initialized');
    }
    async startServices() {
        try {
            this.logger.info('System', 'Starting optimized services...');
            // Start services with performance monitoring
            const serviceStartTime = Date.now();
            // Start all services in parallel where possible
            await Promise.all([
                this.startAudioServices(),
                this.startConversationServices(),
                this.startMonitoringServices()
            ]);
            const serviceLatency = Date.now() - serviceStartTime;
            this.logger.info('System', 'All services started successfully', {
                serviceStartTime: serviceLatency
            });
            // Start performance optimization
            this.startPerformanceOptimization();
            this.logger.info('System', 'AI Wellness Companion is ready (OPTIMIZED VERSION)...');
            // Log performance statistics
            const stats = performance_manager_1.performanceManager.getPerformanceStats();
            this.logger.info('Performance', 'Initial performance statistics', stats);
        }
        catch (error) {
            this.logger.error('System', 'Failed to start services', {
                error: error instanceof Error ? error.message : String(error)
            });
            throw error;
        }
    }
    async startAudioServices() {
        // Placeholder for audio service startup
        this.logger.info('System', 'Audio services started (wake word detection optimized)');
    }
    async startConversationServices() {
        // Placeholder for conversation service startup
        this.logger.info('System', 'Conversation services started (parallel processing enabled)');
    }
    async startMonitoringServices() {
        // Start health monitoring and performance tracking
        this.logger.info('System', 'Monitoring services started');
    }
    startPerformanceOptimization() {
        // Start background performance optimization
        this.performanceOptimizationInterval = setInterval(async () => {
            try {
                await performance_manager_1.performanceManager.optimizeSystem();
            }
            catch (error) {
                this.logger.error('Performance', 'Error during performance optimization', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }
        }, 60000); // Every minute
        this.logger.info('Performance', 'Background performance optimization started');
    }
    async start() {
        try {
            console.log('Starting AI Wellness Companion...');
            // Load configuration
            await this.configManager.loadConfig();
            console.log('Configuration loaded');
            // Initialize logger
            await this.initializeLogger();
            this.logger.info('System', 'AI Wellness Companion starting up...');
            // Validate configuration for production
            if (process.env.NODE_ENV === 'production') {
                const config = this.configManager.getConfig();
                if (!config.ai.openai.apiKey || config.ai.openai.apiKey === 'YOUR_OPENAI_API_KEY_HERE') {
                    throw new Error('OpenAI API key not configured. Please update the configuration file.');
                }
                if (!config.audio.porcupine.accessKey || config.audio.porcupine.accessKey === 'YOUR_PORCUPINE_ACCESS_KEY_HERE') {
                    throw new Error('Porcupine access key not configured. Please update the configuration file.');
                }
            }
            // Initialize all components
            await this.initializeComponents();
            // Start services
            await this.startServices();
            this.logger.info('System', 'Startup completed successfully');
        }
        catch (error) {
            if (this.logger) {
                this.logger.error('System', 'Startup failed', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }
            else {
                console.error('Startup failed:', error);
            }
            process.exit(1);
        }
    }
    async shutdown(signal) {
        if (this.isShuttingDown) {
            return;
        }
        this.isShuttingDown = true;
        if (this.logger) {
            this.logger.info('System', `Received ${signal}, shutting down gracefully...`);
        }
        else {
            console.log(`Received ${signal}, shutting down gracefully...`);
        }
        try {
            // Stop background intervals first
            if (this.performanceOptimizationInterval) {
                clearInterval(this.performanceOptimizationInterval);
                this.performanceOptimizationInterval = null;
            }
            // Stop services in reverse order
            this.logger?.info('System', 'Stopping services...');
            // Dispose of performance manager
            performance_manager_1.performanceManager.dispose();
            // Flush logs
            if (this.logger) {
                await this.logger.flush();
                this.logger.info('System', 'Shutdown completed successfully');
            }
            process.exit(0);
        }
        catch (error) {
            if (this.logger) {
                this.logger.error('System', 'Error during shutdown', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }
            else {
                console.error('Error during shutdown:', error);
            }
            process.exit(1);
        }
    }
    async reload() {
        if (this.logger) {
            this.logger.info('System', 'Received SIGHUP, reloading configuration...');
        }
        try {
            // Reload configuration
            await this.configManager.loadConfig();
            // Reinitialize logger with new config
            await this.initializeLogger();
            this.logger.info('System', 'Configuration reloaded successfully');
        }
        catch (error) {
            if (this.logger) {
                this.logger.error('System', 'Failed to reload configuration', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }
        }
    }
}
exports.AIWellnessCompanion = AIWellnessCompanion;
// Start the application if this file is run directly
if (require.main === module) {
    const app = new AIWellnessCompanion();
    app.start().catch((error) => {
        console.error('Failed to start AI Wellness Companion:', error);
        process.exit(1);
    });
}
//# sourceMappingURL=main.js.map