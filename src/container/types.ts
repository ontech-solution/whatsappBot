// Dependency injection container type identifiers

export const TYPES = {
  // Core interfaces
  IMessageHandler: Symbol.for('IMessageHandler'),
  IResponseGenerator: Symbol.for('IResponseGenerator'),
  IConfigurationManager: Symbol.for('IConfigurationManager'),
  ILogger: Symbol.for('ILogger'),
  IErrorHandler: Symbol.for('IErrorHandler'),
  IHealthMonitor: Symbol.for('IHealthMonitor'),
  
  // External services
  WhatsAppApiClient: Symbol.for('WhatsAppApiClient'),
  DeepseekAiClient: Symbol.for('DeepseekAiClient'),
  
  // Express app
  ExpressApp: Symbol.for('ExpressApp'),
};