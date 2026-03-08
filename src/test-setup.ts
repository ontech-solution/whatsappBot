// Test setup for Jest
import 'reflect-metadata';

// Global test configuration
jest.setTimeout(10000);

// Mock environment variables for tests
process.env.NODE_ENV = 'test';
process.env.WHATSAPP_TOKEN = 'test-token';
process.env.PHONE_ID = 'test-phone-id';
process.env.DEEPLSEEK_API_KEY = 'test-api-key';
process.env.VERIFY_TOKEN = 'test-verify-token';