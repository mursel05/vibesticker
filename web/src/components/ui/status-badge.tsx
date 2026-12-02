import type { WhatsappState } from "@/lib/api";

const tones: Record<WhatsappState, { label: string; className: string }> = {
  connected: { label: "Linked", className: "text-success" },
  connecting: { label: "Connecting", className: "text-warning" },
  qr: { label: "Waiting for scan", className: "text-warning" },
  disconnected: { label: "Not linked", className: "text-muted-foreground" },
  error: { label: "Error", className: "text-destructive" },
};

export function StatusBadge({ state }: { state: WhatsappState }) {
  const tone = tones[state];
  return (
    <span className="inline-flex h-[22px] items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-xs font-medium">
      <span className={`size-1.5 rounded-full bg-current ${tone.className}`} aria-hidden />
      <span className={tone.className}>{tone.label}</span>
    </span>
  );
}
