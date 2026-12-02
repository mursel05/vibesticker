import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ClientMiddleware } from './client/client.middleware.js';
import { ClientModule } from './client/client.module.js';
import { AppConfigModule } from './config/config.module.js';
import { HealthController } from './health.controller.js';
import { StickerModule } from './sticker/sticker.module.js';
import { WhatsappModule } from './whatsapp/whatsapp.module.js';

@Module({
  imports: [AppConfigModule, ClientModule, WhatsappModule, StickerModule],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(ClientMiddleware).forRoutes('api/session', 'api/whatsapp/*path', 'api/stickers/*path');
  }
}
