import { Module } from '@nestjs/common';
import { WhatsappModule } from '../whatsapp/whatsapp.module.js';
import { MediaService } from './media.service.js';
import { StickerController } from './sticker.controller.js';
import { StickerService } from './sticker.service.js';

@Module({
  imports: [WhatsappModule],
  controllers: [StickerController],
  providers: [MediaService, StickerService],
})
export class StickerModule {}
