export type WhatsappState = 'disconnected' | 'connecting' | 'qr' | 'connected' | 'error';

export interface WhatsappStatus {
  state: WhatsappState;
  message: string;
  hasSavedLogin: boolean;
  account: string | null;
  pairingCode: string | null;
}

export interface WhatsappEvents {
  status: [WhatsappStatus];
  qr: [string | null];
}

export interface SoundStickerMedia {
  webp: Buffer;
  ogg: Buffer;
  audioSeconds: number;
}
