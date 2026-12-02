"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, type JobProgress } from "@/lib/api";
import { Button } from "./ui/button";
import { Notice } from "./ui/notice";

const MAX_UPLOAD_MB = 100;
const PHONE_PATTERN = /^\d{7,15}$/;

interface StickerFormProps {
  connected: boolean;
  progress: JobProgress | null;
  onProgress: (progress: JobProgress | null) => void;
}

export function StickerForm({ connected, progress, onProgress }: StickerFormProps) {
  const [video, setVideo] = useState<File | null>(null);
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const previewUrl = useMemo(() => (video ? URL.createObjectURL(video) : null), [video]);
  useEffect(() => () => void (previewUrl && URL.revokeObjectURL(previewUrl)), [previewUrl]);

  const digits = phone.replace(/\D/g, "");
  const phoneInvalid = phone.length > 0 && !PHONE_PATTERN.test(digits);
  const tooLarge = video !== null && video.size > MAX_UPLOAD_MB * 1024 * 1024;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!video || phoneInvalid || tooLarge) return;
    setPending(true);
    setResult(null);
    onProgress({ stage: "upload", progress: 5, message: "Uploading your video…" });
    try {
      const response = await api.sendSticker(video, digits);
      setResult({ tone: "success", text: response.message });
      setVideo(null);
    } catch (cause) {
      setResult({ tone: "error", text: cause instanceof Error ? cause.message : "Could not send the sticker." });
      onProgress(null);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-[var(--radius)] border border-border bg-card p-6 shadow-sm">
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Make a sound sticker</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        The first 10 seconds become a 512×512 animated sticker under 500 KB, with the clip&apos;s sound attached.
      </p>

      <label htmlFor="video" className="mt-6 block text-sm font-medium">
        Video
      </label>
      <label
        htmlFor="video"
        className="mt-1.5 flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted p-4 text-center transition-colors hover:border-primary"
      >
        {previewUrl ? (
          <video src={previewUrl} className="max-h-56 rounded-md" muted playsInline autoPlay loop />
        ) : (
          <svg viewBox="0 0 24 24" className="size-6 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span className="text-sm font-medium">{video ? video.name : "Choose a video with sound"}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {video ? `${(video.size / (1024 * 1024)).toFixed(1)} MB · click to change` : `MP4, MOV or WebM · up to ${MAX_UPLOAD_MB} MB`}
        </span>
        <input
          id="video"
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(event) => setVideo(event.target.files?.[0] ?? null)}
        />
      </label>
      {tooLarge && <p className="mt-1.5 text-[13px] text-destructive">This file is over {MAX_UPLOAD_MB} MB. Trim it first.</p>}

      <label htmlFor="phone" className="mt-5 block text-sm font-medium">
        Send to
      </label>
      <input
        id="phone"
        inputMode="tel"
        autoComplete="tel"
        placeholder="994501234567"
        required
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        aria-invalid={phoneInvalid || undefined}
        aria-describedby="phone-help"
        className="mt-1.5 h-[38px] w-full rounded-md border border-input bg-background px-3 tabular-nums outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background aria-invalid:border-destructive"
      />
      <p id="phone-help" className={`mt-1.5 text-[13px] ${phoneInvalid ? "text-destructive" : "text-muted-foreground"}`}>
        {phoneInvalid
          ? "Use the full number with country code, 7–15 digits."
          : "Country code + number. Use your own number to get it in “Message yourself” and forward from there."}
      </p>

      {progress && pending && (
        <div className="mt-5" aria-live="polite">
          <div className="flex justify-between text-[13px]">
            <span>{progress.message}</span>
            <span className="tabular-nums text-muted-foreground">{progress.progress}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${progress.progress}%` }} />
          </div>
        </div>
      )}

      {result && (
        <div className="mt-5">
          <Notice tone={result.tone}>{result.text}</Notice>
        </div>
      )}

      <Button
        type="submit"
        size="lg"
        className="mt-6 w-full"
        disabled={!connected || !video || !digits || phoneInvalid || tooLarge || pending}
      >
        {pending ? "Making your sticker…" : "Send sound sticker"}
      </Button>
      {!connected && <p className="mt-2 text-center text-[13px] text-muted-foreground">Link WhatsApp first to send.</p>}
    </form>
  );
}
