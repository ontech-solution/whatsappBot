import { Container } from 'inversify';
import 'reflect-metadata';

import { TYPES } from './types';

// Import interfaces
import {
  IMessageHandler,
  IResponseGenerator,
  IConfigurationManager,
  ILogger,
  IErrorHandler,
  IHealthMonitor,
} from '../interfaces';

// Import implementations
import {
  ConfigurationManager,
  Logger,
  ErrorHandler,
  HealthMonitor,
  MessageHandler,
  ResponseGenerator,
} from '../components';

// Create container
const container = new Container();

// Bind implementations to interfaces
container.bind<IConfigurationManager>(TYPES.IConfigurationManager).to(ConfigurationManager).inSingletonScope();
container.bind<ILogger>(TYPES.ILogger).to(Logger).inSingletonScope();
container.bind<IErrorHandler>(TYPES.IErrorHandler).to(ErrorHandler).inSingletonScope();
container.bind<IHealthMonitor>(TYPES.IHealthMonitor).to(HealthMonitor).inSingletonScope();
container.bind<IMessageHandler>(TYPES.IMessageHandler).to(MessageHandler).inSingletonScope();
container.bind<IResponseGenerator>(TYPES.IResponseGenerator).to(ResponseGenerator).inSingletonScope();

export { container, TYPES };