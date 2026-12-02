import { ConflictException, HttpException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StudioGateway } from '../whatsapp/studio.gateway.js';
import { WhatsappService } from '../whatsapp/whatsapp.service.js';
import { MediaService } from './media.service.js';

export interface SendStickerResult {
  messageId: string;
  message: string;
}

@Injectable()
export class StickerService {
  private readonly logger = new Logger(StickerService.name);
  private busy = false;

  constructor(
    private readonly media: MediaService,
    private readonly whatsapp: WhatsappService,
    private readonly gateway: StudioGateway,
  ) {}

  async send(videoPath: string, phone: string): Promise<SendStickerResult> {
    if (this.busy) throw new ConflictException('Another sticker is being made. Wait a moment.');
    this.busy = true;
    const workDir = await mkdtemp(join(tmpdir(), 'vibesticker-'));

    try {
      this.gateway.emitJobProgress({ stage: 'convert', progress: 15, message: 'Checking the recipient…' });
      const jid = await this.whatsapp.resolveRecipient(phone);

      this.gateway.emitJobProgress({ stage: 'convert', progress: 30, message: 'Converting video and sound…' });
      const media = await this.media.buildSoundSticker(videoPath, workDir);

      this.gateway.emitJobProgress({ stage: 'send', progress: 75, message: 'Uploading to WhatsApp…' });
      const messageId = await this.whatsapp.sendSoundSticker(jid, media);

      const message = `Sound sticker sent to +${phone} (${Math.round(media.webp.length / 1024)} KB, ${media.audioSeconds.toFixed(1)}s sound).`;
      this.gateway.emitJobProgress({ stage: 'done', progress: 100, message });
      return { messageId, message };
    } catch (error) {
      const known = error instanceof HttpException;
      if (!known) this.logger.error(error instanceof Error ? error.stack : String(error));
      const failure = known ? error : new InternalServerErrorException('Could not send the sticker.');
      this.gateway.emitJobProgress({ stage: 'error', progress: 0, message: failure.message });
      throw failure;
    } finally {
      this.busy = false;
      await Promise.all([rm(workDir, { recursive: true, force: true }), rm(videoPath, { force: true })]);
    }
  }
}
