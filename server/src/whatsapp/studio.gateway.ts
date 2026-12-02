import { Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { ClientIdentityService } from '../client/client-identity.service.js';
import { WhatsappSessionsService } from './whatsapp-sessions.service.js';
import type { WhatsappStatus } from './whatsapp.types.js';

export interface JobProgress {
  stage: 'queued' | 'convert' | 'send' | 'done' | 'error';
  progress: number;
  message: string;
}

const room = (clientId: string): string => `client:${clientId}`;

@WebSocketGateway({ path: '/socket.io' })
export class StudioGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  private readonly logger = new Logger(StudioGateway.name);
  private readonly onStatus = (clientId: string, status: WhatsappStatus) =>
    this.server.to(room(clientId)).emit('whatsapp:status', status);
  private readonly onQr = (clientId: string, qr: string | null) => this.server.to(room(clientId)).emit('whatsapp:qr', qr);

  @WebSocketServer()
  private readonly server: Server;

  constructor(
    private readonly identity: ClientIdentityService,
    private readonly sessions: WhatsappSessionsService,
  ) {}

  afterInit(): void {
    this.sessions.on('status', this.onStatus);
    this.sessions.on('qr', this.onQr);
  }

  onModuleDestroy(): void {
    this.sessions.off('status', this.onStatus);
    this.sessions.off('qr', this.onQr);
  }

  async handleConnection(client: Socket): Promise<void> {
    const clientId = this.identity.readFromCookieHeader(client.handshake.headers.cookie);
    if (!clientId) {
      client.emit('session:required');
      client.disconnect(true);
      return;
    }
    client.data.clientId = clientId;
    this.sessions.addViewer(clientId);
    await client.join(room(clientId));
    const status = await this.sessions.attach(clientId);
    client.emit('whatsapp:status', status);
    client.emit('whatsapp:qr', this.sessions.getQr(clientId));
  }

  handleDisconnect(client: Socket): void {
    const clientId = client.data.clientId as string | undefined;
    if (clientId) this.sessions.removeViewer(clientId);
  }

  emitJobProgress(clientId: string, progress: JobProgress): void {
    this.server.to(room(clientId)).emit('job:progress', progress);
    if (progress.stage === 'error') this.logger.debug(progress.message);
  }
}
