import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JobQueue, QueueFullError } from '../common/job-queue.js';
import { RateLimiter } from '../common/rate-limiter.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { StudioGateway } from '../whatsapp/studio.gateway.js';
import { WhatsappSessionsService } from '../whatsapp/whatsapp-sessions.service.js';
import { MediaService } from './media.service.js';

export interface SendStickerResult {
  messageId: string;
  message: string;
}

@Injectable()
export class StickerService {
  private readonly logger = new Logger(StickerService.name);
  private readonly busyClients = new Set<string>();
  private readonly queue: JobQueue;
  private readonly limiter: RateLimiter;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly media: MediaService,
    private readonly sessions: WhatsappSessionsService,
    private readonly gateway: StudioGateway,
  ) {
    this.queue = new JobQueue(1, config.maxQueuedJobs);
    this.limiter = new RateLimiter(config.stickersPerHour, 60 * 60_000);
  }

  async send(clientId: string, videoPath: string, phone: string): Promise<SendStickerResult> {
    if (this.busyClients.has(clientId)) {
      await rm(videoPath, { force: true });
      throw new ConflictException('Your previous sticker is still being made.');
    }
    if (!this.limiter.tryConsume(clientId)) {
      await rm(videoPath, { force: true });
      const minutes = Math.ceil(this.limiter.retryAfterSeconds(clientId) / 60);
      throw new HttpException(`Hourly sticker limit reached. Try again in about ${minutes} min.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    this.busyClients.add(clientId);
    const progress = (stage: Parameters<StudioGateway['emitJobProgress']>[1]['stage'], percent: number, message: string) =>
      this.gateway.emitJobProgress(clientId, { stage, progress: percent, message });
    let workDir: string | null = null;

    try {
      progress('convert', 10, 'Checking the recipient…');
      const jid = await this.sessions.resolveRecipient(clientId, phone);

      const media = await this.queue.run(
        async () => {
          progress('convert', 30, 'Converting video and sound…');
          workDir = await mkdtemp(join(tmpdir(), 'vibesticker-'));
          return this.media.buildSoundSticker(videoPath, workDir);
        },
        (position) => progress('queued', 20, `Waiting in line (${position} ahead)…`),
      );

      progress('send', 75, 'Uploading to WhatsApp…');
      const messageId = await this.sessions.sendSoundSticker(clientId, jid, media);

      const message = `Sound sticker sent to +${phone} (${Math.round(media.webp.length / 1024)} KB, ${media.audioSeconds.toFixed(1)}s sound).`;
      progress('done', 100, message);
      return { messageId, message };
    } catch (error) {
      const failure =
        error instanceof HttpException
          ? error
          : error instanceof QueueFullError
            ? new ServiceUnavailableException('The studio is busy. Try again in a minute.')
            : new InternalServerErrorException('Could not send the sticker.');
      if (!(error instanceof HttpException) && !(error instanceof QueueFullError)) {
        this.logger.error(error instanceof Error ? error.stack : String(error));
      }
      progress('error', 0, failure.message);
      throw failure;
    } finally {
      this.busyClients.delete(clientId);
      await Promise.all([
        workDir ? rm(workDir, { recursive: true, force: true }) : Promise.resolve(),
        rm(videoPath, { force: true }),
      ]);
    }
  }
}
