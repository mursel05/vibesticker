import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pino } from 'pino';
import { RateLimiter } from '../common/rate-limiter.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { installSoundStickerEncoder } from './sound-sticker.encoder.js';
import { WhatsappSession } from './whatsapp-session.js';
import type { SoundStickerMedia, WhatsappStatus } from './whatsapp.types.js';

const SWEEP_INTERVAL_MS = 60_000;
const STALE_UNLINKED_MS = 2 * 60_000;
const HOUR_MS = 60 * 60_000;

interface SessionEvents {
  status: [clientId: string, status: WhatsappStatus];
  qr: [clientId: string, qr: string | null];
}

@Injectable()
export class WhatsappSessionsService extends EventEmitter<SessionEvents> implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappSessionsService.name);
  private readonly baileysLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL ?? 'warn' });
  private readonly sessions = new Map<string, WhatsappSession>();
  private readonly viewers = new Map<string, number>();
  private readonly linkLimiterByIp: RateLimiter;
  private readonly linkLimiterByClient: RateLimiter;
  private sweeper: NodeJS.Timeout | null = null;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
    installSoundStickerEncoder();
    this.linkLimiterByIp = new RateLimiter(config.linkAttemptsPerHour * 2, HOUR_MS);
    this.linkLimiterByClient = new RateLimiter(config.linkAttemptsPerHour, HOUR_MS);
  }

  onModuleInit(): void {
    this.sweeper = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.sweeper.unref();
  }

  onModuleDestroy(): void {
    if (this.sweeper) clearInterval(this.sweeper);
    for (const session of this.sessions.values()) session.close();
    this.sessions.clear();
  }

  getStatus(clientId: string): WhatsappStatus {
    return this.get(clientId).getStatus();
  }

  getQr(clientId: string): string | null {
    return this.sessions.get(clientId)?.getQr() ?? null;
  }

  async attach(clientId: string): Promise<WhatsappStatus> {
    const session = this.get(clientId);
    session.touch();
    if (!session.hasSocket && this.hasCapacity()) {
      await session.restore().catch((error: unknown) => this.logger.warn(`Restore failed: ${String(error)}`));
    }
    return session.getStatus();
  }

  async link(clientId: string, ip: string, pairingPhone?: string): Promise<WhatsappStatus> {
    const session = this.get(clientId);
    if (session.getStatus().state === 'connected') return session.getStatus();
    if (!this.linkLimiterByClient.tryConsume(clientId) || !this.linkLimiterByIp.tryConsume(ip)) {
      throw new HttpException('Too many linking attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!session.hasSocket) this.reserveCapacity(clientId);
    return session.link(pairingPhone);
  }

  async unlink(clientId: string): Promise<WhatsappStatus> {
    const session = this.sessions.get(clientId);
    if (!session) return this.get(clientId).getStatus();
    return session.unlink();
  }

  resolveRecipient(clientId: string, phone: string): Promise<string> {
    return this.get(clientId).resolveRecipient(phone);
  }

  sendSoundSticker(clientId: string, jid: string, media: SoundStickerMedia): Promise<string> {
    return this.get(clientId).sendSoundSticker(jid, media);
  }

  touch(clientId: string): void {
    this.sessions.get(clientId)?.touch();
  }

  addViewer(clientId: string): void {
    this.viewers.set(clientId, (this.viewers.get(clientId) ?? 0) + 1);
  }

  removeViewer(clientId: string): void {
    const remaining = (this.viewers.get(clientId) ?? 1) - 1;
    if (remaining > 0) this.viewers.set(clientId, remaining);
    else this.viewers.delete(clientId);
    this.sessions.get(clientId)?.touch();
  }

  private get(clientId: string): WhatsappSession {
    const existing = this.sessions.get(clientId);
    if (existing) return existing;

    const session = new WhatsappSession(clientId, this.authDir(clientId), this.baileysLogger);
    session.on('status', (status) => this.emit('status', clientId, status));
    session.on('qr', (qr) => this.emit('qr', clientId, qr));
    this.sessions.set(clientId, session);
    return session;
  }

  private activeCount(): number {
    let count = 0;
    for (const session of this.sessions.values()) if (session.hasSocket) count += 1;
    return count;
  }

  private hasCapacity(): boolean {
    return this.activeCount() < this.config.maxActiveSessions;
  }

  private reserveCapacity(clientId: string): void {
    if (this.hasCapacity()) return;
    const evictable = [...this.sessions.values()]
      .filter((s) => s.clientId !== clientId && s.hasSocket && s.getStatus().state !== 'connected')
      .sort((a, b) => b.idleForMs - a.idleForMs)[0];
    if (evictable && evictable.idleForMs > STALE_UNLINKED_MS) {
      this.evict(evictable);
      return;
    }
    throw new ServiceUnavailableException('The studio is busy right now. Try again in a few minutes.');
  }

  private evict(session: WhatsappSession): void {
    const keepLogin = session.getStatus().hasSavedLogin;
    session.close();
    this.sessions.delete(session.clientId);
    if (!keepLogin) void rm(this.authDir(session.clientId), { recursive: true, force: true });
  }

  private async sweep(): Promise<void> {
    const idleLimit = this.config.sessionIdleMinutes * 60_000;
    for (const session of [...this.sessions.values()]) {
      if (this.viewers.has(session.clientId)) {
        session.touch();
        continue;
      }
      const linked = session.getStatus().state === 'connected';
      const limit = linked ? idleLimit : Math.min(idleLimit, STALE_UNLINKED_MS * 3);
      if (session.idleForMs > limit) this.evict(session);
    }
    this.linkLimiterByIp.prune();
    this.linkLimiterByClient.prune();
  }

  private authDir(clientId: string): string {
    return join(this.config.dataDir, 'sessions', clientId);
  }
}
