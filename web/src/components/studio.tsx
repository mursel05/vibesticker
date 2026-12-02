"use client";

import { useStudioSocket } from "@/hooks/use-studio-socket";
import { ConnectPanel } from "./connect-panel";
import { StickerForm } from "./sticker-form";
import { Wordmark } from "./wordmark";

const steps = [
  { title: "Link your WhatsApp", body: "Scan the QR or enter a pairing code once. The link stays private to this browser." },
  { title: "Pick a short clip", body: "Any video with sound. The first 10 seconds become the sticker." },
  { title: "Send it", body: "Use any number with country code, or your own to forward it from “Message yourself”." },
];

const faqs = [
  {
    q: "Where does the sound play?",
    a: "On up-to-date WhatsApp for Android, tap the sticker to hear it. iPhone and WhatsApp Web/Desktop currently show it without sound.",
  },
  {
    q: "Can other visitors use my WhatsApp?",
    a: "No. Each browser gets its own private studio and linked device. Unlink here or from WhatsApp › Linked devices at any time.",
  },
  {
    q: "Do you keep my videos?",
    a: "No. Each clip is converted, sent, and deleted from the server right away.",
  },
];

export function Studio() {
  const { status, setStatus, qr, progress, setProgress } = useStudioSocket();

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="mesh" aria-hidden />
      <header className="relative mx-auto flex max-w-[1200px] items-center justify-between px-4 py-5 sm:px-8">
        <Wordmark />
        <a href="#how" className="text-sm font-medium text-accent-foreground hover:underline">
          How it works
        </a>
      </header>

      <main className="relative mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <section className="max-w-[60ch] pt-10 pb-12 sm:pt-16">
          <p className="text-xs font-semibold tracking-[0.06em] text-accent-foreground uppercase">WhatsApp sound stickers</p>
          <h1 className="mt-3 text-[40px] leading-[1.05] font-light tracking-[-0.035em] sm:text-[64px]">
            Stickers that make a sound.
          </h1>
          <p className="mt-4 text-muted-foreground">
            Turn a short video into an animated WhatsApp sticker that plays its own sound when tapped. Free, in your
            browser, sent from your own WhatsApp.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <StickerForm connected={status.state === "connected"} progress={progress} onProgress={setProgress} />
          <ConnectPanel status={status} qr={qr} onStatus={setStatus} />
        </div>

        <section id="how" className="mt-24 grid gap-6 sm:grid-cols-3">
          {steps.map((step, index) => (
            <div key={step.title} className="rounded-[var(--radius)] border border-border bg-card p-6 shadow-sm">
              <p className="text-xs font-semibold tracking-[0.06em] text-muted-foreground tabular-nums">0{index + 1}</p>
              <h2 className="mt-2 text-[15px] font-semibold">{step.title}</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">{step.body}</p>
            </div>
          ))}
        </section>

        <section className="mt-16 max-w-[68ch]">
          <h2 className="text-[28px] font-light tracking-[-0.02em]">Questions</h2>
          <div className="mt-4 divide-y divide-border rounded-[var(--radius)] border border-border bg-card">
            {faqs.map((faq) => (
              <details key={faq.q} className="group px-5 py-4">
                <summary className="cursor-pointer list-none text-sm font-medium">{faq.q}</summary>
                <p className="mt-2 text-[13px] text-muted-foreground">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative border-t border-border">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-8">
          <span>Unofficial project, not affiliated with WhatsApp or Meta.</span>
          <span>Unofficial linked-device connections can risk account restrictions. A secondary number is safer.</span>
        </div>
      </footer>
    </div>
  );
}
