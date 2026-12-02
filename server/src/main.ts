import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { join } from 'node:path';
import { AppModule } from './app.module.js';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';

const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<AppConfig>(APP_CONFIG);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: false }));
  app.enableShutdownHooks();

  if (config.webDir) {
    const webDir = config.webDir;
    app.useStaticAssets(webDir, { extensions: ['html'], index: 'index.html' });
    app.use((request: Request, response: Response, next: NextFunction) => {
      const isApi = request.path.startsWith('/api') || request.path.startsWith('/socket.io');
      if (request.method !== 'GET' || isApi) return next();
      response.sendFile(join(webDir, 'index.html'));
    });
  }

  await app.listen(config.port, '0.0.0.0');
  new Logger('Bootstrap').log(`Server listening on http://localhost:${config.port}`);
};

void bootstrap();
