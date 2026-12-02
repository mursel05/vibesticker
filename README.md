# vibesticker

Public web studio that turns a short video into an animated WhatsApp sticker that plays its own sound. Each visitor links their own WhatsApp; stickers are sent from that account.

Live: https://sticker.mursal.dev

## How it works

- **web/** — Next.js (App Router, Tailwind v4), exported as static files.
- **server/** — NestJS + socket.io. Serves the web build, links WhatsApp as a companion device through [Baileys](https://github.com/WhiskeySockets/Baileys), and converts video with FFmpeg.

Every browser gets a signed `vs_client` cookie. The server keeps one Baileys session per client under `DATA_DIR/sessions/<clientId>` and pushes status, QR and job progress only to that client's socket.io room.

A sound sticker is a regular `StickerMessage` that carries an `AudioMessage` in protobuf field 26, wrapped in top-level `Message` field 134. Baileys 7.0.0 does not define those fields, so `server/src/whatsapp/sound-sticker.encoder.ts` appends them during `proto.Message.encode` for messages created with `createSoundStickerMessage`. All other messages are encoded unchanged.

Media pipeline (`server/src/sticker/media.service.ts`):

- First `MAX_STICKER_SECONDS` (default 10) of the clip.
- Animated WebP, 512×512 letterboxed, re-encoded with lower fps/quality until it fits `MAX_STICKER_BYTES` (500 KB).
- Ogg/Opus mono 48 kHz 32 kbps, encoded in two passes and kept 0.1 s shorter than the animation.

Sound playback currently works on up-to-date WhatsApp for Android. iPhone and WhatsApp Web/Desktop show the sticker without sound.

## Limits

| Variable | Default | Purpose |
| --- | --- | --- |
| `MAX_ACTIVE_SESSIONS` | 6 | Concurrent Baileys connections (memory bound) |
| `SESSION_IDLE_MINUTES` | 20 | Idle linked sessions are closed; saved logins reconnect on the next visit |
| `MAX_QUEUED_JOBS` | 4 | FFmpeg runs one job at a time; extra requests wait or get 503 |
| `STICKERS_PER_HOUR` | 20 | Per client |
| `LINK_ATTEMPTS_PER_HOUR` | 6 | Per client (double per IP), protects pairing-code requests |
| `MAX_UPLOAD_MB` | 50 | Upload size |
| `SESSION_SECRET` | random per boot | Set it (32+ chars) to keep client cookies valid across restarts |

Without a persistent volume, linked sessions are lost on every restart or redeploy.

## Risk

This uses an unofficial linked-device connection. WhatsApp can restrict accounts that use it.

## Run locally

Requirements: Node 22+, FFmpeg with `libwebp_anim` and `libopus`.

```bash
cd web && npm ci && npm run build && cd ..
cd server && npm ci && npm run build
WEB_DIR=../web/out node dist/main.js
```

Open http://localhost:4000. For frontend work run `npm run dev` in `web/` (it proxies `/api` and `/socket.io` to `http://localhost:4000`).

## Docker

```bash
cp .env.example .env
docker compose up -d --build
```

Behind HTTPS set `SECURE_COOKIES=true`. The proxy must forward WebSocket upgrades for `/socket.io`.

## Tests

```bash
cd server && npm test
```

Covers the sound-sticker wire format (including Baileys' padded and device-sent encodings), the FFmpeg pipeline, rate limiting and the job queue.
