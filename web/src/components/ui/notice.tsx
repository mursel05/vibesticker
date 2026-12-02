interface NoticeProps {
  tone: "success" | "error";
  children: React.ReactNode;
}

export function Notice({ tone, children }: NoticeProps) {
  const isError = tone === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] ${
        isError ? "border-destructive/30 text-destructive" : "border-success/30 text-success"
      }`}
    >
      <span aria-hidden className="font-semibold">
        {isError ? "!" : "✓"}
      </span>
      <span>{children}</span>
    </div>
  );
}
