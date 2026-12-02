import { Module } from '@nestjs/common';
import { StudioGateway } from './studio.gateway.js';
import { WhatsappSessionsService } from './whatsapp-sessions.service.js';
import { WhatsappController } from './whatsapp.controller.js';

@Module({
  controllers: [WhatsappController],
  providers: [WhatsappSessionsService, StudioGateway],
  exports: [WhatsappSessionsService, StudioGateway],
})
export class WhatsappModule {}
