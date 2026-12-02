import { Inject, Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';

export const SESSION_COOKIE = 'vs_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const LOGIN_WINDOW_MS = 60_000;
const LOGIN_MAX_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isRateLimited(clientKey: string): boolean {
    const now = Date.now();
    const entry = this.attempts.get(clientKey);
    if (!entry || entry.resetAt <= now) {
      this.attempts.set(clientKey, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
      return false;
    }
    entry.count += 1;
    return entry.count > LOGIN_MAX_ATTEMPTS;
  }

  verifyPassword(candidate: string): boolean {
    return this.safeEqual(this.digest(candidate), this.digest(this.config.password));
  }

  issueToken(): string {
    const expiresAt = Date.now() + SESSION_TTL_MS;
    return `${expiresAt}.${this.sign(String(expiresAt))}`;
  }

  verifyToken(token: string | undefined): boolean {
    if (!token) return false;
    const [expiresAt, signature] = token.split('.');
    if (!expiresAt || !signature || Number(expiresAt) <= Date.now()) return false;
    return this.safeEqual(Buffer.from(signature), Buffer.from(this.sign(expiresAt)));
  }

  readTokenFromCookieHeader(header: string | undefined): string | undefined {
    if (!header) return undefined;
    for (const part of header.split(';')) {
      const [name, ...value] = part.trim().split('=');
      if (name === SESSION_COOKIE) return decodeURIComponent(value.join('='));
    }
    return undefined;
  }

  get secureCookies(): boolean {
    return this.config.secureCookies;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.config.sessionSecret).update(payload).digest('base64url');
  }

  private digest(value: string): Buffer {
    return createHmac('sha256', this.config.sessionSecret).update(value).digest();
  }

  private safeEqual(a: Buffer, b: Buffer): boolean {
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
