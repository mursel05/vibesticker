import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

export interface AppConfig {
  port: number;
  sessionSecret: string;
  secureCookies: boolean;
  dataDir: string;
  webDir: string | null;
  maxStickerSeconds: number;
  maxStickerBytes: number;
  maxUploadBytes: number;
  maxActiveSessions: number;
  sessionIdleMinutes: number;
  maxQueuedJobs: number;
  stickersPerHour: number;
  linkAttemptsPerHour: number;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

const numberOr = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const loadAppConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const configuredSecret = env.SESSION_SECRET?.trim();
  if (configuredSecret && configuredSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }

  return {
    port: numberOr(env.PORT, 4000),
    sessionSecret: configuredSecret || randomBytes(48).toString('base64url'),
    secureCookies: env.SECURE_COOKIES === 'true',
    dataDir: resolve(env.DATA_DIR ?? 'data'),
    webDir: env.WEB_DIR ? resolve(env.WEB_DIR) : null,
    maxStickerSeconds: Math.min(numberOr(env.MAX_STICKER_SECONDS, 10), 25),
    maxStickerBytes: numberOr(env.MAX_STICKER_BYTES, 500 * 1024),
    maxUploadBytes: numberOr(env.MAX_UPLOAD_MB, 50) * 1024 * 1024,
    maxActiveSessions: numberOr(env.MAX_ACTIVE_SESSIONS, 6),
    sessionIdleMinutes: numberOr(env.SESSION_IDLE_MINUTES, 20),
    maxQueuedJobs: numberOr(env.MAX_QUEUED_JOBS, 4),
    stickersPerHour: numberOr(env.STICKERS_PER_HOUR, 20),
    linkAttemptsPerHour: numberOr(env.LINK_ATTEMPTS_PER_HOUR, 6),
  };
};
