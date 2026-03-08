import { ErrorContext, ErrorResponse } from './types';

export interface IErrorHandler {
  /**
   * Handle error with context and return appropriate response
   */
  handleError(error: Error, context: ErrorContext): Promise<ErrorResponse>;
  
  /**
   * Determine if error is recoverable
   */
  isRecoverable(error: Error): boolean;
}