import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService, SESSION_COOKIE, SESSION_TTL_MS } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';

@Controller('api')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get('session')
  session(@Req() request: Request): { authenticated: boolean } {
    const token = (request.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    return { authenticated: this.auth.verifyToken(token) };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): { authenticated: true } {
    if (this.auth.isRateLimited(request.ip ?? 'unknown')) {
      throw new HttpException('Too many attempts. Wait a minute and try again.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!this.auth.verifyPassword(body.password)) {
      throw new UnauthorizedException('Wrong password.');
    }
    response.cookie(SESSION_COOKIE, this.auth.issueToken(), {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.auth.secureCookies,
      maxAge: SESSION_TTL_MS,
      path: '/',
    });
    return { authenticated: true };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) response: Response): { authenticated: false } {
    response.clearCookie(SESSION_COOKIE, { path: '/' });
    return { authenticated: false };
  }
}
