// Health check service implementation

import { promises as fs } from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';
import {
  HealthCheckService,
  SystemHealth,
  ComponentHealth,
  NetworkHealth,
  HardwareHealth,
  HealthStatus,
  ComponentMonitor
} from './interfaces';
import {
  AudioComponentMonitor,
  ConversationComponentMonitor,
  MemoryComponentMonitor,
  CrisisComponentMonitor
} from './component-monitors';

const execAsync = promisify(exec);

export class DefaultHealthCheckService implements HealthCheckService {
  private monitors: ComponentMonitor[] = [];
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private healthChangeCallbacks: ((health: SystemHealth) => void)[] = [];
  private startupTime: number = 0;
  private systemReady: boolean = false;
  private readyCallbacks: (() => void)[] = [];

  constructor() {
    this.monitors = [
      new AudioComponentMonitor(),
      new ConversationComponentMonitor(),
      new MemoryComponentMonitor(),
      new CrisisComponentMonitor()
    ];
    this.startupTime = 0;
  }

  async startMonitoring(): Promise<void> {
    const startTime = Date.now();
    console.log('Starting health monitoring service...');
    
    // Initial health check
    await this.performHealthCheck();
    
    // Set up periodic health checks (every 30 seconds by default)
    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthCheck();
    }, 30000);

    // Mark system as ready
    this.systemReady = true;
    this.startupTime = Date.now() - startTime;
    
    // Notify ready callbacks
    this.readyCallbacks.forEach(callback => callback());
    
    console.log(`Health monitoring started. System ready in ${this.startupTime}ms`);
  }

  stopMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
    console.log('Health monitoring stopped');
  }

  async getCurrentHealth(): Promise<SystemHealth> {
    const components = await Promise.all(
      this.monitors.map(monitor => monitor.check())
    );

    const networkHealth = await this.checkNetworkConnectivity();
    const hardwareHealth = await this.checkHardwareStatus();

    // Determine overall health status
    const overallStatus = this.determineOverallStatus(components, networkHealth, hardwareHealth);

    return {
      overall: overallStatus,
      components,
      networkConnectivity: networkHealth,
      hardwareStatus: hardwareHealth,
      startupTime: this.startupTime,
      lastHealthCheck: new Date()
    };
  }

  async checkComponent(componentName: string): Promise<ComponentHealth> {
    const monitor = this.monitors.find(m => m.name === componentName);
    if (!monitor) {
      throw new Error(`Component monitor not found: ${componentName}`);
    }
    return await monitor.check();
  }

  async checkNetworkConnectivity(): Promise<NetworkHealth> {
    try {
      const startTime = Date.now();
      
      // Check internet connectivity
      const internetConnectivity = await this.checkInternetConnectivity();
      
      // Check API endpoints
      const openaiStatus = await this.checkApiEndpoint('https://api.openai.com/v1/models');
      const speechServicesStatus = await this.checkApiEndpoint('https://speech.googleapis.com');
      
      const latency = Date.now() - startTime;
      
      const allEndpointsHealthy = internetConnectivity && openaiStatus && speechServicesStatus;
      
      return {
        status: allEndpointsHealthy ? HealthStatus.HEALTHY : 
                internetConnectivity ? HealthStatus.WARNING : HealthStatus.CRITICAL,
        internetConnectivity,
        apiEndpoints: {
          openai: openaiStatus,
          speechServices: speechServicesStatus
        },
        latency,
        message: this.getNetworkStatusMessage(internetConnectivity, openaiStatus, speechServicesStatus)
      };
    } catch (error) {
      return {
        status: HealthStatus.CRITICAL,
        internetConnectivity: false,
        apiEndpoints: {
          openai: false,
          speechServices: false
        },
        message: `Network check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  async checkHardwareStatus(): Promise<HardwareHealth> {
    try {
      const cpuInfo = await this.getCpuInfo();
      const memoryInfo = await this.getMemoryInfo();
      const storageInfo = await this.getStorageInfo();
      const audioInfo = await this.getAudioInfo();

      const status = this.determineHardwareStatus(cpuInfo, memoryInfo, storageInfo, audioInfo);

      return {
        status,
        cpu: cpuInfo,
        memory: memoryInfo,
        storage: storageInfo,
        audio: audioInfo,
        message: this.getHardwareStatusMessage(status, cpuInfo, memoryInfo, storageInfo, audioInfo)
      };
    } catch (error) {
      return {
        status: HealthStatus.CRITICAL,
        cpu: { usage: 0 },
        memory: { used: 0, total: 0, percentage: 0 },
        storage: { used: 0, total: 0, percentage: 0 },
        audio: { microphone: false, speaker: false },
        message: `Hardware check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  getStartupTime(): number {
    return this.startupTime;
  }

  isSystemReady(): boolean {
    return this.systemReady;
  }

  onHealthChange(callback: (health: SystemHealth) => void): void {
    this.healthChangeCallbacks.push(callback);
  }

  private async performHealthCheck(): Promise<void> {
    try {
      const health = await this.getCurrentHealth();
      
      // Notify all health change callbacks
      this.healthChangeCallbacks.forEach(callback => {
        try {
          callback(health);
        } catch (error) {
          console.error('Error in health change callback:', error);
        }
      });
    } catch (error) {
      console.error('Error performing health check:', error);
    }
  }

  private async checkInternetConnectivity(): Promise<boolean> {
    try {
      // Try to ping a reliable server
      await execAsync('ping -c 1 -W 3000 8.8.8.8');
      return true;
    } catch {
      return false;
    }
  }

  private async checkApiEndpoint(url: string): Promise<boolean> {
    try {
      // Simple connectivity check - in production would use actual HTTP requests
      return true; // Placeholder
    } catch {
      return false;
    }
  }

  private async getCpuInfo(): Promise<{ usage: number; temperature?: number }> {
    try {
      // Get CPU usage
      const { stdout } = await execAsync("top -bn1 | grep 'Cpu(s)' | awk '{print $2}' | cut -d'%' -f1");
      const usage = parseFloat(stdout.trim()) || 0;

      // Try to get CPU temperature (Raspberry Pi specific)
      let temperature: number | undefined;
      try {
        const tempData = await fs.readFile('/sys/class/thermal/thermal_zone0/temp', 'utf-8');
        temperature = parseInt(tempData.trim()) / 1000; // Convert from millidegrees
      } catch {
        // Temperature not available on this system
      }

      return { usage, temperature };
    } catch {
      return { usage: 0 };
    }
  }

  private async getMemoryInfo(): Promise<{ used: number; total: number; percentage: number }> {
    try {
      const { stdout } = await execAsync("free -m | grep '^Mem:' | awk '{print $2,$3}'");
      const [total, used] = stdout.trim().split(' ').map(Number);
      const percentage = (used / total) * 100;

      return { used, total, percentage };
    } catch {
      return { used: 0, total: 0, percentage: 0 };
    }
  }

  private async getStorageInfo(): Promise<{ used: number; total: number; percentage: number }> {
    try {
      const { stdout } = await execAsync("df -h / | tail -1 | awk '{print $2,$3,$5}' | sed 's/%//'");
      const [totalStr, usedStr, percentageStr] = stdout.trim().split(' ');
      
      const total = this.parseStorageSize(totalStr);
      const used = this.parseStorageSize(usedStr);
      const percentage = parseInt(percentageStr) || 0;

      return { used, total, percentage };
    } catch {
      return { used: 0, total: 0, percentage: 0 };
    }
  }

  private parseStorageSize(sizeStr: string): number {
    const size = parseFloat(sizeStr);
    if (sizeStr.includes('G')) return size * 1024;
    if (sizeStr.includes('M')) return size;
    if (sizeStr.includes('K')) return size / 1024;
    return size;
  }

  private async getAudioInfo(): Promise<{ microphone: boolean; speaker: boolean }> {
    try {
      // Check for audio devices
      const { stdout } = await execAsync('aplay -l 2>/dev/null || echo "no audio"');
      const speaker = !stdout.includes('no audio');
      
      const { stdout: micStdout } = await execAsync('arecord -l 2>/dev/null || echo "no audio"');
      const microphone = !micStdout.includes('no audio');

      return { microphone, speaker };
    } catch {
      return { microphone: false, speaker: false };
    }
  }

  private determineOverallStatus(
    components: ComponentHealth[],
    network: NetworkHealth,
    hardware: HardwareHealth
  ): HealthStatus {
    const allStatuses = [
      ...components.map(c => c.status),
      network.status,
      hardware.status
    ];

    if (allStatuses.includes(HealthStatus.CRITICAL)) {
      return HealthStatus.CRITICAL;
    }
    if (allStatuses.includes(HealthStatus.WARNING)) {
      return HealthStatus.WARNING;
    }
    if (allStatuses.includes(HealthStatus.UNKNOWN)) {
      return HealthStatus.UNKNOWN;
    }
    return HealthStatus.HEALTHY;
  }

  private determineHardwareStatus(
    cpu: { usage: number; temperature?: number },
    memory: { percentage: number },
    storage: { percentage: number },
    audio: { microphone: boolean; speaker: boolean }
  ): HealthStatus {
    // Critical conditions
    if (cpu.usage > 90 || memory.percentage > 95 || storage.percentage > 95) {
      return HealthStatus.CRITICAL;
    }
    if (!audio.microphone || !audio.speaker) {
      return HealthStatus.CRITICAL;
    }
    if (cpu.temperature && cpu.temperature > 80) {
      return HealthStatus.CRITICAL;
    }

    // Warning conditions
    if (cpu.usage > 70 || memory.percentage > 80 || storage.percentage > 80) {
      return HealthStatus.WARNING;
    }
    if (cpu.temperature && cpu.temperature > 70) {
      return HealthStatus.WARNING;
    }

    return HealthStatus.HEALTHY;
  }

  private getNetworkStatusMessage(
    internet: boolean,
    openai: boolean,
    speech: boolean
  ): string {
    if (!internet) {
      return 'No internet connection detected. The companion will work with limited functionality.';
    }
    if (!openai && !speech) {
      return 'AI services are currently unavailable. Please check your internet connection.';
    }
    if (!openai) {
      return 'AI conversation service is unavailable. Speech recognition may still work.';
    }
    if (!speech) {
      return 'Speech services are unavailable. Conversation may be limited.';
    }
    return 'All network services are working normally.';
  }

  private getHardwareStatusMessage(
    status: HealthStatus,
    cpu: { usage: number; temperature?: number },
    memory: { percentage: number },
    storage: { percentage: number },
    audio: { microphone: boolean; speaker: boolean }
  ): string {
    if (status === HealthStatus.CRITICAL) {
      const issues = [];
      if (cpu.usage > 90) issues.push('high CPU usage');
      if (memory.percentage > 95) issues.push('low memory');
      if (storage.percentage > 95) issues.push('low storage space');
      if (!audio.microphone) issues.push('microphone not detected');
      if (!audio.speaker) issues.push('speaker not detected');
      if (cpu.temperature && cpu.temperature > 80) issues.push('high temperature');
      
      return `Critical hardware issues detected: ${issues.join(', ')}. Please check your system.`;
    }
    
    if (status === HealthStatus.WARNING) {
      const warnings = [];
      if (cpu.usage > 70) warnings.push('elevated CPU usage');
      if (memory.percentage > 80) warnings.push('high memory usage');
      if (storage.percentage > 80) warnings.push('low storage space');
      if (cpu.temperature && cpu.temperature > 70) warnings.push('elevated temperature');
      
      return `Hardware warnings: ${warnings.join(', ')}. System performance may be affected.`;
    }
    
    return 'All hardware components are functioning normally.';
  }
}