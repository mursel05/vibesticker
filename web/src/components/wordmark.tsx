export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em]">
      <svg viewBox="0 0 24 24" className="size-6 text-primary" aria-hidden>
        <rect x="2" y="2" width="20" height="20" rx="6" fill="currentColor" />
        <path d="M7 10v4M10 8v8M13 6v12M16 9v6" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      vibesticker
    </span>
  );
}
