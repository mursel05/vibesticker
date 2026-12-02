import { Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  type OnGatewayConnection,
  type OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service.js';
import { WhatsappService } from './whatsapp.service.js';
import type { WhatsappStatus } from './whatsapp.types.js';

const AUTHENTICATED_ROOM = 'studio';

export interface JobProgress {
  stage: 'upload' | 'convert' | 'send' | 'done' | 'error';
  progress: number;
  message: string;
}

@WebSocketGateway({ path: '/socket.io' })
export class StudioGateway implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy {
  private readonly logger = new Logger(StudioGateway.name);
  private readonly onStatus = (status: WhatsappStatus) => this.server.to(AUTHENTICATED_ROOM).emit('whatsapp:status', status);
  private readonly onQr = (qr: string | null) => this.server.to(AUTHENTICATED_ROOM).emit('whatsapp:qr', qr);

  @WebSocketServer()
  private readonly server: Server;

  constructor(
    private readonly auth: AuthService,
    private readonly whatsapp: WhatsappService,
  ) {}

  afterInit(): void {
    this.whatsapp.on('status', this.onStatus);
    this.whatsapp.on('qr', this.onQr);
  }

  onModuleDestroy(): void {
    this.whatsapp.off('status', this.onStatus);
    this.whatsapp.off('qr', this.onQr);
  }

  handleConnection(client: Socket): void {
    const token = this.auth.readTokenFromCookieHeader(client.handshake.headers.cookie);
    if (!this.auth.verifyToken(token)) {
      client.emit('auth:required');
      client.disconnect(true);
      return;
    }
    void client.join(AUTHENTICATED_ROOM);
    client.emit('whatsapp:status', this.whatsapp.getStatus());
    client.emit('whatsapp:qr', this.whatsapp.getQr());
  }

  emitJobProgress(progress: JobProgress): void {
    this.server.to(AUTHENTICATED_ROOM).emit('job:progress', progress);
    if (progress.stage === 'error') this.logger.warn(progress.message);
  }
}
