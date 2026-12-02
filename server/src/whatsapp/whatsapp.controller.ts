import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ClientId, ClientIp } from '../client/client-id.decorator.js';
import { LinkWhatsappDto } from './dto/link-whatsapp.dto.js';
import { WhatsappSessionsService } from './whatsapp-sessions.service.js';
import type { WhatsappStatus } from './whatsapp.types.js';

@Controller('api')
export class WhatsappController {
  constructor(private readonly sessions: WhatsappSessionsService) {}

  @Get('session')
  session(@ClientId() clientId: string): { ready: true; whatsapp: WhatsappStatus } {
    return { ready: true, whatsapp: this.sessions.getStatus(clientId) };
  }

  @Get('whatsapp/status')
  status(@ClientId() clientId: string): WhatsappStatus {
    return this.sessions.getStatus(clientId);
  }

  @Post('whatsapp/link')
  @HttpCode(HttpStatus.OK)
  link(@ClientId() clientId: string, @ClientIp() ip: string, @Body() body: LinkWhatsappDto): Promise<WhatsappStatus> {
    return this.sessions.link(clientId, ip, body.phone);
  }

  @Post('whatsapp/unlink')
  @HttpCode(HttpStatus.OK)
  unlink(@ClientId() clientId: string): Promise<WhatsappStatus> {
    return this.sessions.unlink(clientId);
  }
}
