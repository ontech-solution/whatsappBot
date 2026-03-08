import { injectable } from 'inversify';
import * as fs from 'fs';
import * as path from 'path';
import { IConfigurationManager } from '../interfaces/IConfigurationManager';
import { ValidationResult, BotConfiguration } from '../interfaces/types';

@injectable()
export class ConfigurationManager implements IConfigurationManager {
  private config: BotConfiguration;
  private configFilePath: string;
  
  constructor(configFilePath?: string) {
    this.configFilePath = configFilePath || this.getDefaultConfigPath();
    this.config = this.loadConfiguration();
  }
  
  getConfig<T>(key: string): T {
    const value = this.getNestedValue(key);
    if (value === undefined) {
      throw new Error(`Configuration key not found: ${key}`);
    }
    return value as T;
  }
  
  validateConfiguration(): ValidationResult {
    const errors: string[] = [];
    
    // Validate server configuration
    if (!this.config.server) {
      errors.push('Missing server configuration section');
    } else {
      if (!this.config.server.port || this.config.server.port < 1 || this.config.server.port > 65535) {
        errors.push('Invalid server.port: must be between 1 and 65535');
      }
      if (!this.config.server.host || this.config.server.host.trim() === '') {
        errors.push('Invalid server.host: cannot be empty');
      }
      if (!this.config.server.timeout || this.config.server.timeout < 0) {
        errors.push('Invalid server.timeout: must be a positive number');
      }
    }
    
    // Validate WhatsApp configuration
    if (!this.config.whatsapp) {
      errors.push('Missing whatsapp configuration section');
    } else {
      if (!this.config.whatsapp.apiUrl || !this.isValidUrl(this.config.whatsapp.apiUrl)) {
        errors.push('Invalid whatsapp.apiUrl: must be a valid URL');
      }
      if (!this.config.whatsapp.accessToken || this.config.whatsapp.accessToken.trim() === '') {
        errors.push('Missing required configuration: whatsapp.accessToken (WHATSAPP_TOKEN environment variable)');
      }
      if (!this.config.whatsapp.webhookSecret || this.config.whatsapp.webhookSecret.trim() === '') {
        errors.push('Missing required configuration: whatsapp.webhookSecret (VERIFY_TOKEN environment variable)');
      }
      if (this.config.whatsapp.retryAttempts < 0) {
        errors.push('Invalid whatsapp.retryAttempts: must be a non-negative number');
      }
      if (this.config.whatsapp.retryDelay < 0) {
        errors.push('Invalid whatsapp.retryDelay: must be a non-negative number');
      }
    }
    
    // Validate Deepseek configuration
    if (!this.config.deepseek) {
      errors.push('Missing deepseek configuration section');
    } else {
      if (!this.config.deepseek.apiUrl || !this.isValidUrl(this.config.deepseek.apiUrl)) {
        errors.push('Invalid deepseek.apiUrl: must be a valid URL');
      }
      if (!this.config.deepseek.apiKey || this.config.deepseek.apiKey.trim() === '') {
        errors.push('Missing required configuration: deepseek.apiKey (DEEPLSEEK_API_KEY environment variable)');
      }
      if (!this.config.deepseek.model || this.config.deepseek.model.trim() === '') {
        errors.push('Invalid deepseek.model: cannot be empty');
      }
      if (this.config.deepseek.timeout < 0) {
        errors.push('Invalid deepseek.timeout: must be a non-negative number');
      }
      if (this.config.deepseek.maxTokens < 1) {
        errors.push('Invalid deepseek.maxTokens: must be at least 1');
      }
    }
    
    // Validate logging configuration
    if (!this.config.logging) {
      errors.push('Missing logging configuration section');
    } else {
      const validLevels = ['debug', 'info', 'warn', 'error'];
      if (!validLevels.includes(this.config.logging.level)) {
        errors.push(`Invalid logging.level: must be one of ${validLevels.join(', ')}`);
      }
      const validFormats = ['json', 'text'];
      if (!validFormats.includes(this.config.logging.format)) {
        errors.push(`Invalid logging.format: must be one of ${validFormats.join(', ')}`);
      }
      const validDestinations = ['console', 'file', 'both'];
      if (!validDestinations.includes(this.config.logging.destination)) {
        errors.push(`Invalid logging.destination: must be one of ${validDestinations.join(', ')}`);
      }
    }
    
    // Validate cache configuration
    if (!this.config.cache) {
      errors.push('Missing cache configuration section');
    } else {
      if (this.config.cache.ttl < 0) {
        errors.push('Invalid cache.ttl: must be a non-negative number');
      }
      if (this.config.cache.maxSize < 1) {
        errors.push('Invalid cache.maxSize: must be at least 1');
      }
      if (this.config.cache.cleanupInterval < 0) {
        errors.push('Invalid cache.cleanupInterval: must be a non-negative number');
      }
    }
    
    // Validate monitoring configuration
    if (!this.config.monitoring) {
      errors.push('Missing monitoring configuration section');
    } else {
      if (this.config.monitoring.metricsPort < 1 || this.config.monitoring.metricsPort > 65535) {
        errors.push('Invalid monitoring.metricsPort: must be between 1 and 65535');
      }
      if (this.config.monitoring.healthCheckInterval < 0) {
        errors.push('Invalid monitoring.healthCheckInterval: must be a non-negative number');
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
  
  async reloadConfiguration(): Promise<void> {
    this.config = this.loadConfiguration();
  }
  
  private loadConfiguration(): BotConfiguration {
    // Start with default configuration
    let config: BotConfiguration = this.getDefaultConfiguration();
    
    // Load from configuration file if it exists
    if (fs.existsSync(this.configFilePath)) {
      try {
        const fileContent = fs.readFileSync(this.configFilePath, 'utf-8');
        const fileConfig = JSON.parse(fileContent);
        config = this.mergeConfigurations(config, fileConfig);
      } catch (error) {
        throw new Error(`Failed to load configuration file ${this.configFilePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
    
    // Override with environment variables
    config = this.applyEnvironmentOverrides(config);
    
    return config;
  }
  
  private getDefaultConfiguration(): BotConfiguration {
    return {
      server: {
        port: 3000,
        host: 'localhost',
        timeout: 30000
      },
      whatsapp: {
        apiUrl: 'https://graph.facebook.com/v18.0',
        accessToken: '',
        webhookSecret: '',
        retryAttempts: 3,
        retryDelay: 1000
      },
      deepseek: {
        apiUrl: 'https://api.apifree.ai/v1/chat/completions',
        apiKey: '',
        model: 'deepseek-ai/deepseek-v3.2',
        timeout: 30000,
        maxTokens: 1000
      },
      logging: {
        level: 'info',
        format: 'json',
        destination: 'console'
      },
      cache: {
        ttl: 300000, // 5 minutes
        maxSize: 1000,
        cleanupInterval: 60000 // 1 minute
      },
      monitoring: {
        enabled: false,
        metricsPort: 3001,
        healthCheckInterval: 30000
      }
    };
  }
  
  private applyEnvironmentOverrides(config: BotConfiguration): BotConfiguration {
    // Server overrides
    if (process.env.PORT) {
      config.server.port = parseInt(process.env.PORT);
    }
    if (process.env.HOST) {
      config.server.host = process.env.HOST;
    }
    if (process.env.SERVER_TIMEOUT) {
      config.server.timeout = parseInt(process.env.SERVER_TIMEOUT);
    }
    
    // WhatsApp overrides
    if (process.env.WHATSAPP_API_URL) {
      config.whatsapp.apiUrl = process.env.WHATSAPP_API_URL;
    }
    if (process.env.WHATSAPP_TOKEN) {
      config.whatsapp.accessToken = process.env.WHATSAPP_TOKEN;
    }
    if (process.env.PHONE_ID) {
      // Store PHONE_ID for use in WhatsApp API calls
      (config.whatsapp as any).phoneId = process.env.PHONE_ID;
    }
    if (process.env.VERIFY_TOKEN) {
      config.whatsapp.webhookSecret = process.env.VERIFY_TOKEN;
    }
    if (process.env.WHATSAPP_RETRY_ATTEMPTS) {
      config.whatsapp.retryAttempts = parseInt(process.env.WHATSAPP_RETRY_ATTEMPTS);
    }
    if (process.env.WHATSAPP_RETRY_DELAY) {
      config.whatsapp.retryDelay = parseInt(process.env.WHATSAPP_RETRY_DELAY);
    }
    
    // Deepseek overrides
    if (process.env.DEEPSEEK_API_URL) {
      config.deepseek.apiUrl = process.env.DEEPSEEK_API_URL;
    }
    if (process.env.DEEPLSEEK_API_KEY) {
      config.deepseek.apiKey = process.env.DEEPLSEEK_API_KEY;
    }
    if (process.env.DEEPSEEK_MODEL) {
      config.deepseek.model = process.env.DEEPSEEK_MODEL;
    }
    if (process.env.DEEPSEEK_TIMEOUT) {
      config.deepseek.timeout = parseInt(process.env.DEEPSEEK_TIMEOUT);
    }
    if (process.env.DEEPSEEK_MAX_TOKENS) {
      config.deepseek.maxTokens = parseInt(process.env.DEEPSEEK_MAX_TOKENS);
    }
    
    // Logging overrides
    if (process.env.LOG_LEVEL) {
      config.logging.level = process.env.LOG_LEVEL as any;
    }
    if (process.env.LOG_FORMAT) {
      config.logging.format = process.env.LOG_FORMAT as any;
    }
    if (process.env.LOG_DESTINATION) {
      config.logging.destination = process.env.LOG_DESTINATION as any;
    }
    
    // Cache overrides
    if (process.env.CACHE_TTL) {
      config.cache.ttl = parseInt(process.env.CACHE_TTL);
    }
    if (process.env.CACHE_MAX_SIZE) {
      config.cache.maxSize = parseInt(process.env.CACHE_MAX_SIZE);
    }
    if (process.env.CACHE_CLEANUP_INTERVAL) {
      config.cache.cleanupInterval = parseInt(process.env.CACHE_CLEANUP_INTERVAL);
    }
    
    // Monitoring overrides
    if (process.env.MONITORING_ENABLED) {
      config.monitoring.enabled = process.env.MONITORING_ENABLED === 'true';
    }
    if (process.env.METRICS_PORT) {
      config.monitoring.metricsPort = parseInt(process.env.METRICS_PORT);
    }
    if (process.env.HEALTH_CHECK_INTERVAL) {
      config.monitoring.healthCheckInterval = parseInt(process.env.HEALTH_CHECK_INTERVAL);
    }
    
    // Environment-specific configuration
    if (process.env.NODE_ENV) {
      (config as any).environment = process.env.NODE_ENV;
    }
    
    return config;
  }
  
  private mergeConfigurations(base: BotConfiguration, override: Partial<BotConfiguration>): BotConfiguration {
    return {
      server: { ...base.server, ...override.server },
      whatsapp: { ...base.whatsapp, ...override.whatsapp },
      deepseek: { ...base.deepseek, ...override.deepseek },
      logging: { ...base.logging, ...override.logging },
      cache: { ...base.cache, ...override.cache },
      monitoring: { ...base.monitoring, ...override.monitoring }
    };
  }
  
  private getNestedValue(key: string): any {
    const keys = key.split('.');
    let value: any = this.config;
    
    for (const k of keys) {
      value = value?.[k];
      if (value === undefined) break;
    }
    
    return value;
  }
  
  private getDefaultConfigPath(): string {
    const env = process.env.NODE_ENV || 'development';
    const configDir = path.join(process.cwd(), 'config');
    return path.join(configDir, `${env}.json`);
  }
  
  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }
}