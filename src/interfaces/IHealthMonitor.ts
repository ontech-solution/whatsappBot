import { HealthStatus } from './types';

export interface IHealthMonitor {
  /**
   * Get current health status of all services
   */
  getHealthStatus(): HealthStatus;
  
  /**
   * Record metric for monitoring
   */
  recordMetric(name: string, value: number, tags?: Record<string, string>): void;
}