import { CustomerInquiry, BotResponse, ConversationContext, InquiryType } from './types';

export interface IResponseGenerator {
  /**
   * Generate intelligent response using AI integration
   */
  generateResponse(inquiry: CustomerInquiry, context?: ConversationContext): Promise<BotResponse>;
  
  /**
   * Get fallback response when AI service is unavailable
   */
  getFallbackResponse(inquiryType: InquiryType): BotResponse;
}