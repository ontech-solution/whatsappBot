import 'reflect-metadata';
import { config } from 'dotenv';

// Load environment variables
config();

import { container } from './container/container';
import { TYPES } from './container/types';
import { ILogger, IConfigurationManager } from './interfaces';

async function bootstrap() {
  try {
    // Get logger and configuration manager from container
    const logger = container.get<ILogger>(TYPES.ILogger);
    const configManager = container.get<IConfigurationManager>(TYPES.IConfigurationManager);
    
    // Validate configuration
    const configValidation = configManager.validateConfiguration();
    if (!configValidation.isValid) {
      logger.error('Configuration validation failed', undefined, {
        errors: configValidation.errors,
        component: 'bootstrap'
      });
      process.exit(1);
    }
    
    logger.info('WhatsApp Bot starting...', { component: 'bootstrap' });
    
    // TODO: Start Express server and initialize components
    // This will be implemented in subsequent tasks
    
    logger.info('WhatsApp Bot started successfully', { component: 'bootstrap' });
    
  } catch (error) {
    console.error('Failed to start application:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully');
  process.exit(0);
});

// Start the application
if (require.main === module) {
  bootstrap();
}

export { bootstrap };