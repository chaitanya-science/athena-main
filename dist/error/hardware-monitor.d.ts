import { HardwareMonitor, HardwareStatus, SystemResourceStatus, HardwareFailure } from './interfaces';
export declare class HardwareMonitorImpl implements HardwareMonitor {
    private lastMicrophoneCheck;
    private lastSpeakerCheck;
    private microphoneStatus;
    private speakerStatus;
    checkMicrophone(): Promise<HardwareStatus>;
    checkSpeaker(): Promise<HardwareStatus>;
    checkSystemResources(): Promise<SystemResourceStatus>;
    detectHardwareFailures(): Promise<HardwareFailure[]>;
    generateUserFriendlyReport(failures: HardwareFailure[]): string;
    private checkAudioDevice;
    private testMicrophoneAccess;
    private testSpeakerAccess;
    private getCPUUsage;
    private getStorageInfo;
    private parseSize;
}
//# sourceMappingURL=hardware-monitor.d.ts.map