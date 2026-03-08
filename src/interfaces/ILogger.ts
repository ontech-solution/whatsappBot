import { LogMetadata } from './types';

export interface ILogger {
  /**
   * Log informational message
   */
  info(message: string, metadata?: LogMetadata): void;
  
  /**
   * Log warning message
   */
  warn(message: string, metadata?: LogMetadata): void;
  
  /**
   * Log error message with optional error object
   */
  error(message: string, error?: Error, metadata?: LogMetadata): void;
  
  /**
   * Log debug message
   */
  debug(message: string, metadata?: LogMetadata): void;
}