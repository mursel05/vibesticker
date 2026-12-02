import { BadRequestException, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  Browsers,
  DisconnectReason,
  generateMessageIDV2,
  makeWASocket,
  prepareWAMessageMedia,
  useMultiFileAuthState,
  type WASocket,
} from 'baileys';
import { EventEmitter } from 'node:events';
import { access, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Logger as PinoLogger } from 'pino';
import { createSoundStickerMessage } from './sound-sticker.encoder.js';
import type { SoundStickerMedia, WhatsappEvents, WhatsappStatus } from './whatsapp.types.js';

const RECONNECT_DELAY_MS = 3_000;
const MAX_RECONNECTS = 5;
const STICKER_SIZE = 512;
const OPUS_MIMETYPE = 'audio/ogg; codecs=opus';

interface DisconnectError {
  output?: { statusCode?: number };
}

export class WhatsappSession extends EventEmitter<WhatsappEvents> {
  private readonly logger: Logger;
  private socket: WASocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnects = 0;
  private closed = false;
  private currentQr: string | null = null;
  private pairingPhone: string | null = null;
  private lastActiveAt = Date.now();
  private status: WhatsappStatus = {
    state: 'disconnected',
    message: 'WhatsApp is not linked.',
    hasSavedLogin: false,
    account: null,
    pairingCode: null,
  };

  constructor(
    readonly clientId: string,
    private readonly authDir: string,
    private readonly baileysLogger: PinoLogger,
  ) {
    super();
    this.logger = new Logger(`WhatsappSession:${clientId.slice(0, 6)}`);
  }

  get hasSocket(): boolean {
    return this.socket !== null;
  }

  get idleForMs(): number {
    return Date.now() - this.lastActiveAt;
  }

  touch(): void {
    this.lastActiveAt = Date.now();
  }

  getStatus(): WhatsappStatus {
    return this.status;
  }

  getQr(): string | null {
    return this.currentQr;
  }

  async restore(): Promise<void> {
    const hasSavedLogin = await this.hasSavedLogin();
    this.setStatus({ hasSavedLogin });
    if (hasSavedLogin && !this.socket) await this.connect();
  }

  async link(pairingPhone?: string): Promise<WhatsappStatus> {
    this.touch();
    if (this.status.state === 'connected') return this.status;
    const nextPairingPhone = pairingPhone ?? null;
    const busy = this.status.state === 'connecting' || this.status.state === 'qr';
    if (busy && nextPairingPhone === this.pairingPhone) return this.status;

    this.pairingPhone = nextPairingPhone;
    if (busy) this.dropSocket();
    await this.connect();
    return this.status;
  }

  async unlink(): Promise<WhatsappStatus> {
    this.touch();
    this.clearReconnect();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      await socket.logout().catch((error: unknown) => this.logger.warn(`Logout failed: ${String(error)}`));
      socket.end(undefined);
    }
    await rm(this.authDir, { recursive: true, force: true });
    this.pairingPhone = null;
    this.setQr(null);
    this.setStatus({
      state: 'disconnected',
      message: 'WhatsApp is not linked.',
      hasSavedLogin: false,
      account: null,
      pairingCode: null,
    });
    return this.status;
  }

  async resolveRecipient(phone: string): Promise<string> {
    const socket = this.requireConnectedSocket();
    const digits = phone.replace(/\D/g, '');
    const [result] = (await socket.onWhatsApp(digits)) ?? [];
    if (!result?.exists) {
      throw new BadRequestException(`+${digits} is not on WhatsApp. Check the country code.`);
    }
    return result.jid;
  }

  async sendSoundSticker(jid: string, media: SoundStickerMedia): Promise<string> {
    this.touch();
    const socket = this.requireConnectedSocket();
    const uploadOptions = { upload: socket.waUploadToServer, logger: this.baileysLogger };

    const { stickerMessage } = await prepareWAMessageMedia(
      { sticker: media.webp, isAnimated: true, width: STICKER_SIZE, height: STICKER_SIZE },
      uploadOptions,
    );
    const { audioMessage } = await prepareWAMessageMedia(
      { audio: media.ogg, mimetype: OPUS_MIMETYPE, seconds: Math.ceil(media.audioSeconds), ptt: false },
      uploadOptions,
    );
    if (!stickerMessage || !audioMessage) {
      throw new ServiceUnavailableException('WhatsApp did not accept the media upload. Try again.');
    }

    stickerMessage.mimetype = 'image/webp';
    stickerMessage.isAnimated = true;
    stickerMessage.width = STICKER_SIZE;
    stickerMessage.height = STICKER_SIZE;

    const messageId = generateMessageIDV2(socket.user?.id);
    await socket.relayMessage(jid, createSoundStickerMessage(stickerMessage, audioMessage), { messageId });
    return messageId;
  }

  close(): void {
    this.closed = true;
    this.clearReconnect();
    this.socket?.end(undefined);
    this.socket = null;
    this.removeAllListeners();
  }

  private requireConnectedSocket(): WASocket {
    if (!this.socket || this.status.state !== 'connected') {
      throw new ServiceUnavailableException('Link WhatsApp before sending a sticker.');
    }
    return this.socket;
  }

  private async connect(): Promise<void> {
    if (this.closed) return;
    this.clearReconnect();
    this.setStatus({ state: 'connecting', message: 'Connecting to WhatsApp…', pairingCode: null });

    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
    const socket = makeWASocket({
      auth: state,
      logger: this.baileysLogger,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
    });
    this.socket = socket;

    socket.ev.on('creds.update', saveCreds);
    socket.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
      if (this.socket !== socket) return;

      if (qr) {
        if (this.pairingPhone) {
          void this.requestPairingCode(socket, this.pairingPhone, state.creds.registered);
        } else {
          this.setQr(qr);
          this.setStatus({
            state: 'qr',
            message: 'Open WhatsApp › Linked devices › Link a device and scan the code.',
            pairingCode: null,
          });
        }
      }

      if (connection === 'open') {
        this.reconnects = 0;
        this.pairingPhone = null;
        this.setQr(null);
        this.setStatus({
          state: 'connected',
          message: 'Ready to send sound stickers.',
          hasSavedLogin: true,
          account: socket.user?.id.split(':')[0]?.split('@')[0] ?? null,
          pairingCode: null,
        });
      }

      if (connection === 'close') {
        this.handleClose(socket, (lastDisconnect?.error as DisconnectError | undefined)?.output?.statusCode);
      }
    });
  }

  private handleClose(socket: WASocket, statusCode: number | undefined): void {
    if (this.socket === socket) this.socket = null;
    if (this.closed) return;

    if (statusCode === DisconnectReason.loggedOut) {
      void rm(this.authDir, { recursive: true, force: true });
      this.setQr(null);
      this.setStatus({
        state: 'disconnected',
        message: 'This device was unlinked from your phone. Link again to continue.',
        hasSavedLogin: false,
        account: null,
        pairingCode: null,
      });
      return;
    }

    const waitingForPhone = this.status.state === 'qr' && statusCode === DisconnectReason.timedOut;
    if (waitingForPhone || this.reconnects >= MAX_RECONNECTS) {
      this.setQr(null);
      this.pairingPhone = null;
      this.setStatus({
        state: 'disconnected',
        message: waitingForPhone ? 'The code expired. Request a new one to link.' : 'Lost the connection to WhatsApp. Try linking again.',
        pairingCode: null,
      });
      return;
    }

    this.reconnects += 1;
    this.setStatus({ state: 'connecting', message: 'Connection dropped, reconnecting…' });
    const delay = statusCode === DisconnectReason.restartRequired ? 0 : RECONNECT_DELAY_MS;
    this.reconnectTimer = setTimeout(() => {
      this.connect().catch((error: unknown) => {
        this.logger.error(`Reconnect failed: ${String(error)}`);
        this.setStatus({ state: 'error', message: 'Could not reconnect to WhatsApp.' });
      });
    }, delay);
  }

  private async requestPairingCode(socket: WASocket, phone: string, registered: boolean): Promise<void> {
    if (registered || this.status.pairingCode) return;
    try {
      const code = await socket.requestPairingCode(phone);
      if (this.socket !== socket) return;
      const formatted = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
      this.setStatus({
        state: 'qr',
        message: `On +${phone}: WhatsApp › Linked devices › Link a device › Link with phone number instead, then enter the code.`,
        pairingCode: formatted,
      });
    } catch (error) {
      this.logger.warn(`Pairing code request failed: ${String(error)}`);
      this.setStatus({ state: 'error', message: 'Could not get a pairing code. Check the number and try again.' });
    }
  }

  private dropSocket(): void {
    this.clearReconnect();
    const socket = this.socket;
    this.socket = null;
    socket?.end(undefined);
    this.setQr(null);
    this.setStatus({ pairingCode: null });
  }

  private async hasSavedLogin(): Promise<boolean> {
    return access(join(this.authDir, 'creds.json')).then(
      () => true,
      () => false,
    );
  }

  private clearReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private setQr(qr: string | null): void {
    this.currentQr = qr;
    this.emit('qr', qr);
  }

  private setStatus(patch: Partial<WhatsappStatus>): void {
    this.status = { ...this.status, ...patch };
    this.emit('status', this.status);
  }
}
