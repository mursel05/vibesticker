import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { LinkWhatsappDto } from './dto/link-whatsapp.dto.js';
import { WhatsappService } from './whatsapp.service.js';
import type { WhatsappStatus } from './whatsapp.types.js';

@Controller('api/whatsapp')
@UseGuards(AuthGuard)
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  @Get('status')
  status(): WhatsappStatus {
    return this.whatsapp.getStatus();
  }

  @Post('link')
  @HttpCode(HttpStatus.OK)
  link(@Body() body: LinkWhatsappDto): Promise<WhatsappStatus> {
    return this.whatsapp.link(body.phone);
  }

  @Post('unlink')
  @HttpCode(HttpStatus.OK)
  unlink(): Promise<WhatsappStatus> {
    return this.whatsapp.unlink();
  }
}
