import { Module } from '@nestjs/common';
import { StudioGateway } from './studio.gateway.js';
import { WhatsappController } from './whatsapp.controller.js';
import { WhatsappService } from './whatsapp.service.js';

@Module({
  controllers: [WhatsappController],
  providers: [WhatsappService, StudioGateway],
  exports: [WhatsappService, StudioGateway],
})
export class WhatsappModule {}
