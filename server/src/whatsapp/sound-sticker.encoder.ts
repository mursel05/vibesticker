import { proto } from 'baileys';

const AUDIO_STICKER_MESSAGE_FIELD = 134;
const FUTURE_PROOF_MESSAGE_FIELD = 1;
const STICKER_MESSAGE_FIELD = 26;
const STICKER_AUDIO_FIELD = 26;
const LENGTH_DELIMITED = 2;

type MessageEncode = typeof proto.Message.encode;

const pendingAudioStickers = new WeakMap<object, Uint8Array>();
let installed = false;

const varint = (value: number): number[] => {
  const bytes: number[] = [];
  let remaining = value >>> 0;
  while (remaining > 0x7f) {
    bytes.push((remaining & 0x7f) | 0x80);
    remaining >>>= 7;
  }
  bytes.push(remaining);
  return bytes;
};

const lengthDelimited = (field: number, payload: Uint8Array): Uint8Array => {
  const header = [...varint((field << 3) | LENGTH_DELIMITED), ...varint(payload.length)];
  const out = new Uint8Array(header.length + payload.length);
  out.set(header, 0);
  out.set(payload, header.length);
  return out;
};

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

export const installSoundStickerEncoder = (): void => {
  if (installed) return;
  installed = true;

  const originalEncode: MessageEncode = proto.Message.encode.bind(proto.Message);

  const patchedEncode: MessageEncode = (message, writer) => {
    const audioSticker = pendingAudioStickers.get(message);
    if (!audioSticker) return originalEncode(message, writer);

    const { stickerMessage: _replacedByAudioSticker, ...rest } = message;
    return originalEncode(rest, writer)
      .uint32((AUDIO_STICKER_MESSAGE_FIELD << 3) | LENGTH_DELIMITED)
      .bytes(audioSticker);
  };

  proto.Message.encode = patchedEncode;
};

export const buildAudioStickerPayload = (
  sticker: proto.Message.IStickerMessage,
  audio: proto.Message.IAudioMessage,
): Uint8Array => {
  const stickerBytes = proto.Message.StickerMessage.encode(sticker).finish();
  const audioBytes = proto.Message.AudioMessage.encode(audio).finish();
  const stickerWithAudio = concat(stickerBytes, lengthDelimited(STICKER_AUDIO_FIELD, audioBytes));
  const innerMessage = lengthDelimited(STICKER_MESSAGE_FIELD, stickerWithAudio);
  return lengthDelimited(FUTURE_PROOF_MESSAGE_FIELD, innerMessage);
};

export const createSoundStickerMessage = (
  sticker: proto.Message.IStickerMessage,
  audio: proto.Message.IAudioMessage,
): proto.IMessage => {
  if (!installed) {
    throw new Error('Sound sticker encoder is not installed');
  }
  const message: proto.IMessage = { stickerMessage: sticker };
  pendingAudioStickers.set(message, buildAudioStickerPayload(sticker, audio));
  return message;
};
