import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

export interface AppConfig {
  port: number;
  password: string;
  sessionSecret: string;
  secureCookies: boolean;
  dataDir: string;
  webDir: string | null;
  maxStickerSeconds: number;
  maxStickerBytes: number;
  maxUploadBytes: number;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

const required = (env: NodeJS.ProcessEnv, key: string): string => {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${key}`);
  }
  return value;
};

const numberOr = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const loadAppConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const configuredSecret = env.SESSION_SECRET?.trim();
  if (configuredSecret && configuredSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }
  const sessionSecret = configuredSecret || randomBytes(48).toString('base64url');

  return {
    port: numberOr(env.PORT, 4000),
    password: required(env, 'APP_PASSWORD'),
    sessionSecret,
    secureCookies: env.SECURE_COOKIES === 'true',
    dataDir: resolve(env.DATA_DIR ?? 'data'),
    webDir: env.WEB_DIR ? resolve(env.WEB_DIR) : null,
    maxStickerSeconds: Math.min(numberOr(env.MAX_STICKER_SECONDS, 10), 25),
    maxStickerBytes: numberOr(env.MAX_STICKER_BYTES, 500 * 1024),
    maxUploadBytes: numberOr(env.MAX_UPLOAD_MB, 100) * 1024 * 1024,
  };
};
