# vibesticker

Private studio that turns a short video into an animated WhatsApp sticker that plays its own sound, and sends it from your linked WhatsApp account.

## How it works

- **web/** — Next.js (App Router, Tailwind v4), exported as static files.
- **server/** — NestJS + socket.io. Links WhatsApp as a companion device through [Baileys](https://github.com/WhiskeySockets/Baileys), converts video with FFmpeg, and serves the web build.

A sound sticker is a regular `StickerMessage` that carries an `AudioMessage` in protobuf field 26, wrapped in top-level `Message` field 134. Baileys 7.0.0 does not define those fields, so `server/src/whatsapp/sound-sticker.encoder.ts` appends them during `proto.Message.encode` for messages created with `createSoundStickerMessage`. All other messages are encoded unchanged.

Media pipeline (`server/src/sticker/media.service.ts`):

- First `MAX_STICKER_SECONDS` (default 10) of the clip.
- Animated WebP, 512×512 letterboxed, re-encoded with lower fps/quality until it fits `MAX_STICKER_BYTES` (500 KB).
- Ogg/Opus mono 48 kHz 32 kbps, encoded in two passes and kept 0.1 s shorter than the animation.

Sound playback currently works on up-to-date WhatsApp for Android. iPhone and WhatsApp Web/Desktop show the sticker without sound.

## Risk

This uses an unofficial linked-device connection. WhatsApp can restrict accounts that use it. Use a secondary number if that matters to you. The `data/` volume holds the WhatsApp session — never commit or share it.

## Run locally

Requirements: Node 22+, FFmpeg with `libwebp_anim` and `libopus`.

```bash
cp .env.example server/.env   # set APP_PASSWORD; SESSION_SECRET (32+ chars) keeps logins across restarts
cd web && npm ci && npm run build && cd ..
cd server && npm ci && npm run build
WEB_DIR=../web/out node --env-file=.env dist/main.js
```

Open http://localhost:4000. For frontend work run `npm run dev` in `web/` (it proxies `/api` and `/socket.io` to `http://localhost:4000`).

## Docker

```bash
cp .env.example .env   # fill in the secrets
docker compose up -d --build
```

Behind HTTPS set `SECURE_COOKIES=true`. The proxy must forward WebSocket upgrades for `/socket.io`.

## Tests

```bash
cd server && npm test
```

Covers the sound-sticker wire format (including Baileys' padded and device-sent encodings) and the FFmpeg pipeline.
