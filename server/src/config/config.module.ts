import { Global, Logger, Module } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { APP_CONFIG, loadAppConfig, type AppConfig } from './app-config.js';

const createAppConfig = (): AppConfig => {
  const config = loadAppConfig();
  if (config.password) return config;
  const password = randomBytes(6).toString('base64url');
  new Logger('Auth').warn(`APP_PASSWORD is not set. Studio password for this run: ${password}`);
  return { ...config, password };
};

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: createAppConfig }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
