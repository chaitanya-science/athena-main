export interface SystemConfig {
    audio: AudioSystemConfig;
    ai: AIServiceConfig;
    privacy: PrivacyConfig;
    system: SystemSettings;
}
export interface AudioSystemConfig {
    sampleRate: number;
    channels: number;
    bitDepth: number;
    bufferSize: number;
    wakeWordSensitivity: number;
    noiseReductionEnabled: boolean;
    porcupine: {
        accessKey: string;
        keyword: string;
        sensitivity: number;
    };
}
export interface AIServiceConfig {
    openai: {
        apiKey: string;
        model: string;
        maxTokens: number;
        temperature: number;
        baseUrl?: string;
        timeout?: number;
        empathyLevel?: 'moderate' | 'high' | 'very_high';
        emotionalAdaptation?: boolean;
    };
    speechServices: {
        provider: 'google' | 'aws' | 'local';
        apiKey: string;
        region?: string;
        language: string;
        voice: string;
        projectId?: string;
    };
}
export interface PrivacyConfig {
    dataRetentionDays: number;
    autoDeleteAudio: boolean;
    encryptionEnabled: boolean;
    allowMemoryStorage: boolean;
    allowConversationHistory: boolean;
}
export interface SystemSettings {
    responseTimeoutMs: number;
    maxConversationLength: number;
    healthCheckIntervalMs: number;
    autoUpdateEnabled: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}
export interface ConfigManager {
    loadConfig(): Promise<SystemConfig>;
    saveConfig(config: SystemConfig): Promise<void>;
    getConfig(): SystemConfig;
    updateConfig(updates: Partial<SystemConfig>): Promise<void>;
    validateConfig(config: SystemConfig): boolean;
    getDefaultConfig(): SystemConfig;
}
//# sourceMappingURL=interfaces.d.ts.map