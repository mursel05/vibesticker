"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import type { JobProgress, WhatsappStatus } from "@/lib/api";

const INITIAL_STATUS: WhatsappStatus = {
  state: "disconnected",
  message: "Connecting to your studio…",
  hasSavedLogin: false,
  account: null,
  pairingCode: null,
};

export function useStudioSocket(onAuthRequired: () => void) {
  const [status, setStatus] = useState<WhatsappStatus>(INITIAL_STATUS);
  const [qr, setQr] = useState<string | null>(null);
  const [progress, setProgress] = useState<JobProgress | null>(null);

  useEffect(() => {
    const socket = io({ path: "/socket.io", transports: ["websocket", "polling"], withCredentials: true });
    socket.on("whatsapp:status", setStatus);
    socket.on("whatsapp:qr", setQr);
    socket.on("job:progress", setProgress);
    socket.on("auth:required", onAuthRequired);
    return () => {
      socket.disconnect();
    };
  }, [onAuthRequired]);

  return { status, setStatus, qr, progress, setProgress };
}
