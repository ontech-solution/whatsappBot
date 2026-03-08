import { ValidationResult } from './types';

export interface IConfigurationManager {
  /**
   * Get configuration value by key with type safety
   */
  getConfig<T>(key: string): T;
  
  /**
   * Validate all configuration parameters
   */
  validateConfiguration(): ValidationResult;
  
  /**
   * Reload configuration from sources
   */
  reloadConfiguration(): Promise<void>;
}