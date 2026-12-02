import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClientId } from '../client/client-id.decorator.js';
import { loadAppConfig } from '../config/app-config.js';
import { StickerService, type SendStickerResult } from './sticker.service.js';

const ALLOWED_VIDEO = /^video\//;
const PHONE_PATTERN = /^\d{7,15}$/;

@Controller('api/stickers')
export class StickerController {
  constructor(private readonly stickers: StickerService) {}

  @Post('send')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('video', {
      dest: join(tmpdir(), 'vibesticker-uploads'),
      limits: { fileSize: loadAppConfig().maxUploadBytes, files: 1, fields: 4 },
      fileFilter: (_request, file, accept) => accept(null, ALLOWED_VIDEO.test(file.mimetype)),
    }),
  )
  async send(
    @ClientId() clientId: string,
    @UploadedFile() video: Express.Multer.File | undefined,
    @Body('phone') rawPhone: unknown,
  ): Promise<SendStickerResult> {
    const phone = typeof rawPhone === 'string' ? rawPhone.replace(/\D/g, '') : '';
    if (!PHONE_PATTERN.test(phone)) {
      if (video) await rm(video.path, { force: true });
      throw new BadRequestException('Enter the phone number with its country code, 7–15 digits.');
    }
    if (!video) throw new BadRequestException('Choose a video file (MP4, MOV or WebM).');
    return this.stickers.send(clientId, video.path, phone);
  }
}
