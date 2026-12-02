import { BadRequestException, Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import type { SoundStickerMedia } from '../whatsapp/whatsapp.types.js';

const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH ?? 'ffprobe';
const STICKER_SIZE = 512;
const AUDIO_TAIL_PADDING_SECONDS = 0.1;
const WEBP_ATTEMPTS = [
  { fps: 15, quality: 70 },
  { fps: 15, quality: 55 },
  { fps: 12, quality: 45 },
  { fps: 10, quality: 35 },
  { fps: 10, quality: 25 },
  { fps: 8, quality: 20 },
  { fps: 8, quality: 12 },
  { fps: 6, quality: 10 },
] as const;

interface ProbeResult {
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

interface FfprobeOutput {
  format?: { duration?: string };
  streams?: { codec_type?: string; duration?: string }[];
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async buildSoundSticker(inputPath: string, workDir: string): Promise<SoundStickerMedia> {
    const source = await this.probe(inputPath);
    if (!source.hasVideo) throw new BadRequestException('That file has no video track.');
    if (!source.hasAudio) throw new BadRequestException('That video has no sound. Pick a clip with audio.');

    const seconds = Math.min(source.duration, this.config.maxStickerSeconds);
    if (seconds < 0.5) throw new BadRequestException('The video is too short.');

    const [webp, audio] = await Promise.all([
      this.renderWebp(inputPath, join(workDir, 'sticker.webp'), seconds),
      this.renderAudio(inputPath, workDir, Math.max(seconds - AUDIO_TAIL_PADDING_SECONDS, 0.4)),
    ]);
    return { webp, ogg: audio.buffer, audioSeconds: audio.seconds };
  }

  async probe(inputPath: string): Promise<ProbeResult> {
    const output = await this.run(FFPROBE, [
      '-v', 'error',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      inputPath,
    ]).catch(() => {
      throw new BadRequestException('Could not read that video. Try an MP4, MOV or WebM file.');
    });
    const parsed = JSON.parse(output) as FfprobeOutput;
    const streams = parsed.streams ?? [];
    const duration = Number(parsed.format?.duration ?? streams.find((s) => s.duration)?.duration ?? 0);
    return {
      duration: Number.isFinite(duration) ? duration : 0,
      hasVideo: streams.some((s) => s.codec_type === 'video'),
      hasAudio: streams.some((s) => s.codec_type === 'audio'),
    };
  }

  private async renderWebp(inputPath: string, outputPath: string, seconds: number): Promise<Buffer> {
    for (const { fps, quality } of WEBP_ATTEMPTS) {
      await this.run(FFMPEG, [
        '-y', '-v', 'error',
        '-t', seconds.toFixed(2),
        '-i', inputPath,
        '-an',
        '-vf', [
          `fps=${fps}`,
          `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease:flags=lanczos`,
          `pad=${STICKER_SIZE}:${STICKER_SIZE}:-1:-1:color=#00000000`,
          'format=yuva420p',
        ].join(','),
        '-c:v', 'libwebp_anim',
        '-lossless', '0',
        '-quality', String(quality),
        '-compression_level', '4',
        '-loop', '0',
        outputPath,
      ]);
      const { size } = await stat(outputPath);
      if (size <= this.config.maxStickerBytes) return readFile(outputPath);
      this.logger.debug(`WebP ${size}B at fps=${fps} q=${quality} exceeds limit, retrying smaller`);
    }
    throw new BadRequestException(
      `Could not fit this clip under ${Math.round(this.config.maxStickerBytes / 1024)} KB. Try a shorter or simpler video.`,
    );
  }

  private async renderAudio(inputPath: string, workDir: string, seconds: number): Promise<{ buffer: Buffer; seconds: number }> {
    const stereoPath = join(workDir, 'audio-stereo.ogg');
    const monoPath = join(workDir, 'audio.ogg');
    await this.run(FFMPEG, [
      '-y', '-v', 'error',
      '-t', seconds.toFixed(2),
      '-i', inputPath,
      '-vn', '-ac', '2', '-ar', '48000',
      '-c:a', 'libopus', '-b:a', '64k',
      stereoPath,
    ]);
    await this.run(FFMPEG, [
      '-y', '-v', 'error',
      '-i', stereoPath,
      '-ac', '1', '-ar', '48000',
      '-c:a', 'libopus', '-b:a', '32k', '-application', 'audio',
      monoPath,
    ]);
    const { duration } = await this.probe(monoPath);
    return { buffer: await readFile(monoPath), seconds: duration || seconds };
  }

  private run(command: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { windowsHide: true });
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
      child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
      child.on('error', (error) => reject(new InternalServerErrorException(`${command} is not available: ${error.message}`)));
      child.on('close', (code) => {
        if (code === 0) return resolve(Buffer.concat(stdout).toString('utf8'));
        const details = Buffer.concat(stderr).toString('utf8').trim().split('\n').slice(-3).join(' ');
        this.logger.warn(`${command} exited with ${code}: ${details}`);
        reject(new InternalServerErrorException('Video conversion failed.'));
      });
    });
  }
}
