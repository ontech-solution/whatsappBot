import { WhatsAppMessage, ProcessingResult, ValidationResult } from './types';

export interface IMessageHandler {
  /**
   * Process an incoming WhatsApp message and generate appropriate response
   */
  processMessage(message: WhatsAppMessage): Promise<ProcessingResult>;
  
  /**
   * Validate message format and content
   */
  validateMessage(message: WhatsAppMessage): ValidationResult;
}