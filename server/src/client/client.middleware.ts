import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { CLIENT_COOKIE, CLIENT_COOKIE_MAX_AGE_MS, ClientIdentityService } from './client-identity.service.js';

export interface ClientRequest extends Request {
  clientId: string;
}

@Injectable()
export class ClientMiddleware implements NestMiddleware {
  constructor(private readonly identity: ClientIdentityService) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const existing = this.identity.verifyToken((request.cookies as Record<string, string> | undefined)?.[CLIENT_COOKIE]);
    if (existing) {
      (request as ClientRequest).clientId = existing;
      return next();
    }
    const { clientId, token } = this.identity.createToken();
    response.cookie(CLIENT_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.identity.secureCookies,
      maxAge: CLIENT_COOKIE_MAX_AGE_MS,
      path: '/',
    });
    (request as ClientRequest).clientId = clientId;
    next();
  }
}
