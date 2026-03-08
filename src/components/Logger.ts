import { injectable } from 'inversify';
import { ILogger } from '../interfaces/ILogger';
import { LogMetadata, LogLevel } from '../interfaces/types';

@injectable()
export class Logger implements ILogger {
  private logLevel: LogLevel = 'info';
  
  constructor() {
    this.logLevel = (process.env.LOG_LEVEL as LogLevel) || 'info';
  }
  
  info(message: string, metadata?: LogMetadata): void {
    if (this.shouldLog('info')) {
      this.writeLog('info', message, undefined, metadata);
    }
  }
  
  warn(message: string, metadata?: LogMetadata): void {
    if (this.shouldLog('warn')) {
      this.writeLog('warn', message, undefined, metadata);
    }
  }
  
  error(message: string, error?: Error, metadata?: LogMetadata): void {
    if (this.shouldLog('error')) {
      this.writeLog('error', message, error, metadata);
    }
  }
  
  debug(message: string, metadata?: LogMetadata): void {
    if (this.shouldLog('debug')) {
      this.writeLog('debug', message, undefined, metadata);
    }
  }
  
  private shouldLog(level: LogLevel): boolean {
    const levels: Record<LogLevel, number> = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3
    };
    
    return levels[level] >= levels[this.logLevel];
  }
  
  private writeLog(level: LogLevel, message: string, error?: Error, metadata?: LogMetadata): void {
    // TODO: Implement structured logging with proper formatting and destinations
    // This is a placeholder implementation
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      correlationId: metadata?.correlationId || this.generateCorrelationId(),
      component: metadata?.component || 'unknown',
      ...(metadata || {}),
      ...(error && {
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack
        }
      })
    };
    
    // Simple console output for now
    console.log(JSON.stringify(logEntry));
  }
  
  private generateCorrelationId(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }
}