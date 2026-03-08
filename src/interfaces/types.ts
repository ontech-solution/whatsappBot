// Core data types for the WhatsApp bot system

export interface WhatsAppMessage {
  id: string;
  from: string;
  timestamp: number;
  type: 'text' | 'image' | 'document' | 'audio';
  content: string;
  metadata?: Record<string, any>;
}

export interface CustomerInquiry {
  messageId: string;
  customerId: string;
  inquiryType: InquiryType;
  content: string;
  timestamp: Date;
  context?: ConversationContext;
}

export interface BotResponse {
  messageId: string;
  content: string;
  responseType: 'ai_generated' | 'fallback' | 'cached';
  metadata: {
    processingTime: number;
    aiConfidence?: number;
    fallbackReason?: string;
  };
}

export interface ConversationContext {
  customerId: string;
  previousInquiries: CustomerInquiry[];
  sessionStartTime: Date;
  lastInteractionTime: Date;
  inquiryCount: number;
}

export interface ProcessingResult {
  success: boolean;
  response?: BotResponse;
  error?: ProcessingError;
  metrics: ProcessingMetrics;
}

export interface ProcessingError {
  code: string;
  message: string;
  details?: any;
  recoverable: boolean;
}

export interface ProcessingMetrics {
  processingTime: number;
  timestamp: Date;
  componentMetrics: Record<string, number>;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  services: ServiceHealth[];
  uptime: number;
  version: string;
  timestamp: Date;
}

export interface ServiceHealth {
  name: string;
  status: 'up' | 'down' | 'degraded';
  responseTime?: number;
  lastCheck: Date;
  errorCount: number;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings?: string[];
}

export interface LogMetadata {
  correlationId?: string;
  component?: string;
  userId?: string;
  [key: string]: any;
}

export interface ErrorContext {
  component: string;
  method: string;
  correlationId?: string;
  userId?: string;
  requestData?: any;
}

export interface ErrorResponse {
  handled: boolean;
  shouldRetry: boolean;
  fallbackResponse?: BotResponse;
}

export type InquiryType = 
  | 'service_inquiry' 
  | 'pricing_request' 
  | 'contact_request' 
  | 'general_question' 
  | 'unknown';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

// Configuration types
export interface BotConfiguration {
  server: {
    port: number;
    host: string;
    timeout: number;
  };
  whatsapp: {
    apiUrl: string;
    accessToken: string;
    webhookSecret: string;
    retryAttempts: number;
    retryDelay: number;
  };
  deepseek: {
    apiUrl: string;
    apiKey: string;
    model: string;
    timeout: number;
    maxTokens: number;
  };
  logging: {
    level: LogLevel;
    format: 'json' | 'text';
    destination: 'console' | 'file' | 'both';
  };
  cache: {
    ttl: number;
    maxSize: number;
    cleanupInterval: number;
  };
  monitoring: {
    enabled: boolean;
    metricsPort: number;
    healthCheckInterval: number;
  };
}