import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { AppConfigModule } from './config/config.module.js';
import { HealthController } from './health.controller.js';
import { StickerModule } from './sticker/sticker.module.js';
import { WhatsappModule } from './whatsapp/whatsapp.module.js';

@Module({
  imports: [AppConfigModule, AuthModule, WhatsappModule, StickerModule],
  controllers: [HealthController],
})
export class AppModule {}
