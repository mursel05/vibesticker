"use client";

import { useCallback } from "react";
import { useStudioSocket } from "@/hooks/use-studio-socket";
import { api } from "@/lib/api";
import { ConnectPanel } from "./connect-panel";
import { StickerForm } from "./sticker-form";
import { Button } from "./ui/button";
import { Wordmark } from "./wordmark";

export function Studio({ onSignedOut }: { onSignedOut: () => void }) {
  const handleAuthRequired = useCallback(() => onSignedOut(), [onSignedOut]);
  const { status, setStatus, qr, progress, setProgress } = useStudioSocket(handleAuthRequired);

  async function signOut() {
    await api.logout().catch(() => undefined);
    onSignedOut();
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="mesh" aria-hidden />
      <header className="relative mx-auto flex max-w-[1200px] items-center justify-between px-4 py-5 sm:px-8">
        <Wordmark />
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </header>

      <main className="relative mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <section className="max-w-[60ch] pt-10 pb-12 sm:pt-16">
          <p className="text-xs font-semibold tracking-[0.06em] text-accent-foreground uppercase">Sound stickers</p>
          <h1 className="mt-3 text-[40px] leading-[1.05] font-light tracking-[-0.035em] sm:text-[64px]">
            Stickers that make a sound.
          </h1>
          <p className="mt-4 text-muted-foreground">
            Pick a short clip, choose who gets it, and it lands in WhatsApp as an animated sticker that plays its sound
            when tapped. Sound plays on up-to-date Android; iPhone and WhatsApp Web show it silently for now.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <StickerForm connected={status.state === "connected"} progress={progress} onProgress={setProgress} />
          <ConnectPanel status={status} qr={qr} onStatus={setStatus} />
        </div>
      </main>
    </div>
  );
}
