"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { api, type WhatsappStatus } from "@/lib/api";
import { Button } from "./ui/button";
import { Notice } from "./ui/notice";
import { StatusBadge } from "./ui/status-badge";

type LinkMode = "qr" | "phone";

interface ConnectPanelProps {
  status: WhatsappStatus;
  qr: string | null;
  onStatus: (status: WhatsappStatus) => void;
}

export function ConnectPanel({ status, qr, onStatus }: ConnectPanelProps) {
  const [mode, setMode] = useState<LinkMode>("qr");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const connected = status.state === "connected";
  const waiting = status.state === "connecting" || status.state === "qr";
  const digits = phone.replace(/\D/g, "");
  const phoneValid = /^\d{7,15}$/.test(digits);

  async function run(action: () => Promise<WhatsappStatus>) {
    setPending(true);
    setError(null);
    try {
      onStatus(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  function link() {
    void run(() => api.linkWhatsapp(mode === "phone" ? digits : undefined));
  }

  function linkLabel(): string {
    if (mode === "phone") return status.pairingCode ? "Waiting for your phone…" : "Get pairing code";
    if (waiting) return "Waiting for your phone…";
    return status.hasSavedLogin ? "Reconnect WhatsApp" : "Show linking QR code";
  }

  function unlink() {
    if (window.confirm("Unlink WhatsApp from this studio? You can link again any time.")) {
      void run(api.unlinkWhatsapp);
    }
  }

  return (
    <aside className="rounded-[var(--radius)] border border-border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">WhatsApp</h2>
        <StatusBadge state={status.state} />
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground">{status.message}</p>

      {!connected && (
        <div role="tablist" aria-label="Linking method" className="mt-5 grid grid-cols-2 rounded-full border border-border p-1 text-[13px]">
          {(["qr", "phone"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={mode === option}
              onClick={() => setMode(option)}
              className={`h-8 rounded-full font-medium transition-colors ${
                mode === option ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {option === "qr" ? "QR code" : "Phone number"}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex min-h-56 w-full items-center justify-center rounded-lg border border-border bg-muted p-4">
        {connected ? (
          <p className="text-center text-[13px] text-muted-foreground tabular-nums">Linked as +{status.account ?? "your number"}</p>
        ) : status.pairingCode ? (
          <div className="text-center">
            <p className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">Pairing code</p>
            <p className="mt-2 font-mono text-[32px] font-medium tracking-[0.12em] tabular-nums">{status.pairingCode}</p>
          </div>
        ) : qr && mode === "qr" ? (
          <div className="rounded-lg bg-white p-3">
            <QRCodeSVG value={qr} size={192} level="M" fgColor="#0b1f35" bgColor="#ffffff" />
          </div>
        ) : mode === "phone" ? (
          <div className="w-full">
            <label htmlFor="pair-phone" className="block text-sm font-medium">
              Your WhatsApp number
            </label>
            <input
              id="pair-phone"
              inputMode="tel"
              placeholder="994501234567"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              aria-invalid={(phone.length > 0 && !phoneValid) || undefined}
              className="mt-1.5 h-[38px] w-full rounded-md border border-input bg-background px-3 tabular-nums outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background aria-invalid:border-destructive"
            />
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              Best when this page is open on the same phone. You&apos;ll get an 8-character code to enter in WhatsApp.
            </p>
          </div>
        ) : (
          <p className="px-6 text-center text-[13px] text-muted-foreground">Your linking QR code appears here.</p>
        )}
      </div>

      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-2">
        {!connected && (
          <Button
            variant="outline"
            size="lg"
            onClick={link}
            disabled={pending || (mode === "phone" ? !phoneValid || Boolean(status.pairingCode) : waiting)}
          >
            {linkLabel()}
          </Button>
        )}
        {(connected || status.hasSavedLogin) && (
          <Button variant="destructive" onClick={unlink} disabled={pending}>
            Unlink WhatsApp
          </Button>
        )}
      </div>

      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        Uses an unofficial linked-device connection. WhatsApp may restrict accounts that use it, so a secondary number is
        safer. You can unlink any time from WhatsApp › Linked devices.
      </p>
    </aside>
  );
}
