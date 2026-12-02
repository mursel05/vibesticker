import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';

export const CLIENT_COOKIE = 'vs_client';
export const CLIENT_COOKIE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

@Injectable()
export class ClientIdentityService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  createToken(): { clientId: string; token: string } {
    const clientId = randomBytes(16).toString('base64url');
    return { clientId, token: `${clientId}.${this.sign(clientId)}` };
  }

  verifyToken(token: string | undefined): string | null {
    if (!token) return null;
    const [clientId, signature] = token.split('.');
    if (!clientId || !signature || !CLIENT_ID_PATTERN.test(clientId)) return null;
    const expected = Buffer.from(this.sign(clientId));
    const actual = Buffer.from(signature);
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? clientId : null;
  }

  readFromCookieHeader(header: string | undefined): string | null {
    if (!header) return null;
    for (const part of header.split(';')) {
      const [name, ...value] = part.trim().split('=');
      if (name === CLIENT_COOKIE) return this.verifyToken(decodeURIComponent(value.join('=')));
    }
    return null;
  }

  get secureCookies(): boolean {
    return this.config.secureCookies;
  }

  private sign(clientId: string): string {
    return createHmac('sha256', this.config.sessionSecret).update(clientId).digest('base64url');
  }
}
