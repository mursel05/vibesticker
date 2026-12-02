import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { MediaService } from '../dist/sticker/media.service.js';

const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const workRoot = mkdtempSync(join(tmpdir(), 'vibesticker-test-'));
after(() => rmSync(workRoot, { recursive: true, force: true }));

const config = { maxStickerSeconds: 10, maxStickerBytes: 500 * 1024 };
const media = new MediaService(config);

const makeVideo = (name, videoSource, seconds, withAudio = true) => {
  const output = join(workRoot, name);
  const args = ['-y', '-v', 'error', '-f', 'lavfi', '-t', String(seconds), '-i', videoSource];
  if (withAudio) args.push('-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`);
  args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p');
  if (withAudio) args.push('-c:a', 'aac', '-shortest');
  args.push(output);
  execFileSync(FFMPEG, args);
  return output;
};

const workDir = (name) => mkdtempSync(join(workRoot, `${name}-`));

const assertAnimatedWebp = (buffer) => {
  assert.equal(buffer.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buffer.subarray(8, 12).toString('ascii'), 'WEBP');
  assert.ok(buffer.includes(Buffer.from('ANIM')), 'webp must be animated');
  const vp8x = buffer.indexOf(Buffer.from('VP8X'));
  assert.ok(vp8x > 0, 'animated webp must have a VP8X header');
  const width = buffer.readUIntLE(vp8x + 12, 3) + 1;
  const height = buffer.readUIntLE(vp8x + 15, 3) + 1;
  assert.deepEqual([width, height], [512, 512]);
};

test('converts a landscape clip with sound into a sticker under the size limit', async () => {
  const input = makeVideo('landscape.mp4', 'testsrc2=size=1280x720:rate=30', 14);
  const result = await media.buildSoundSticker(input, workDir('landscape'));

  assertAnimatedWebp(result.webp);
  assert.ok(result.webp.length <= config.maxStickerBytes, `webp is ${result.webp.length} bytes`);
  assert.equal(result.ogg.subarray(0, 4).toString('ascii'), 'OggS');
  assert.ok(result.ogg.includes(Buffer.from('OpusHead')));
  assert.ok(result.audioSeconds > 9 && result.audioSeconds < 10, `audio is ${result.audioSeconds}s`);

  const probe = await media.probe(join(workRoot, 'landscape.mp4'));
  assert.ok(probe.hasAudio && probe.hasVideo);
});

test('shrinks noisy footage until it fits', async () => {
  const input = makeVideo('noise.mp4', 'mandelbrot=size=720x1280:rate=30', 10);
  const result = await media.buildSoundSticker(input, workDir('noise'));
  assertAnimatedWebp(result.webp);
  assert.ok(result.webp.length <= config.maxStickerBytes, `webp is ${result.webp.length} bytes`);
});

test('rejects a video without sound', async () => {
  const input = makeVideo('silent.mp4', 'testsrc2=size=640x640:rate=30', 3, false);
  await assert.rejects(media.buildSoundSticker(input, workDir('silent')), /no sound/);
});
