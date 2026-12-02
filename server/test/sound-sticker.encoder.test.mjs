import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeWAMessage, proto } from 'baileys';
import { createSoundStickerMessage, installSoundStickerEncoder } from '../dist/whatsapp/sound-sticker.encoder.js';

const readFields = (bytes) => {
  const fields = [];
  let offset = 0;
  const readVarint = () => {
    let result = 0;
    let shift = 0;
    for (;;) {
      const byte = bytes[offset++];
      result += (byte & 0x7f) * 2 ** shift;
      if (byte < 0x80) return result;
      shift += 7;
    }
  };
  while (offset < bytes.length) {
    const key = readVarint();
    const field = Math.floor(key / 8);
    const wire = key & 7;
    if (wire === 2) {
      const length = readVarint();
      fields.push({ field, wire, value: bytes.subarray(offset, offset + length) });
      offset += length;
    } else if (wire === 0) {
      fields.push({ field, wire, value: readVarint() });
    } else {
      throw new Error(`Unexpected wire type ${wire}`);
    }
  }
  return fields;
};

const sticker = {
  url: 'https://mmg.whatsapp.net/sticker',
  mimetype: 'image/webp',
  fileSha256: new Uint8Array(32).fill(1),
  fileEncSha256: new Uint8Array(32).fill(2),
  mediaKey: new Uint8Array(32).fill(3),
  directPath: '/v/sticker',
  fileLength: 123456,
  width: 512,
  height: 512,
  isAnimated: true,
};

const audio = {
  url: 'https://mmg.whatsapp.net/audio',
  mimetype: 'audio/ogg; codecs=opus',
  fileSha256: new Uint8Array(32).fill(4),
  fileLength: 4321,
  seconds: 5,
  ptt: false,
  mediaKey: new Uint8Array(32).fill(5),
  fileEncSha256: new Uint8Array(32).fill(6),
  directPath: '/v/audio',
};

installSoundStickerEncoder();

const assertSoundStickerWire = (messageBytes) => {
  const top = readFields(messageBytes);
  assert.equal(top.some((f) => f.field === 26), false, 'plain stickerMessage must not be sent');
  const wrapper = top.find((f) => f.field === 134);
  assert.ok(wrapper, 'field 134 must be present');

  const inner = readFields(wrapper.value).find((f) => f.field === 1);
  assert.ok(inner, 'FutureProofMessage.message must be present');

  const decodedInner = proto.Message.decode(inner.value);
  assert.equal(decodedInner.stickerMessage?.mimetype, 'image/webp');
  assert.equal(decodedInner.stickerMessage?.isAnimated, true);

  const stickerFields = readFields(readFields(inner.value).find((f) => f.field === 26).value);
  const audioField = stickerFields.find((f) => f.field === 26);
  assert.ok(audioField, 'StickerMessage field 26 must carry the audio');

  const decodedAudio = proto.Message.AudioMessage.decode(audioField.value);
  assert.equal(decodedAudio.mimetype, 'audio/ogg; codecs=opus');
  assert.equal(decodedAudio.seconds, 5);
  assert.equal(decodedAudio.directPath, '/v/audio');
};

test('top-level message carries the sound sticker in field 134', () => {
  const message = createSoundStickerMessage(sticker, audio);
  message.messageContextInfo = { messageSecret: new Uint8Array(32).fill(9) };
  const bytes = proto.Message.encode(message).finish();
  assertSoundStickerWire(bytes);
  assert.ok(readFields(bytes).some((f) => f.field === 35), 'messageContextInfo stays at the top level');
});

test('padded encodeWAMessage output used by Baileys keeps the sound sticker', () => {
  const message = createSoundStickerMessage(sticker, audio);
  const padded = encodeWAMessage(message);
  const padLength = padded[padded.length - 1];
  assertSoundStickerWire(padded.subarray(0, padded.length - padLength));
});

test('deviceSentMessage wrapper used for own devices keeps the sound sticker', () => {
  const message = createSoundStickerMessage(sticker, audio);
  const wrapped = proto.Message.encode({ deviceSentMessage: { destinationJid: '1@s.whatsapp.net', message } }).finish();
  const deviceSent = readFields(wrapped).find((f) => f.field === 31);
  assert.ok(deviceSent);
  const innerMessage = readFields(deviceSent.value).find((f) => f.field === 2);
  assertSoundStickerWire(innerMessage.value);
});

test('ordinary messages are unaffected', () => {
  const bytes = proto.Message.encode({ conversation: 'hello' }).finish();
  assert.equal(proto.Message.decode(bytes).conversation, 'hello');
});
