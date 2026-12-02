"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { api, type JobProgress, type WhatsappStatus } from "@/lib/api";

const INITIAL_STATUS: WhatsappStatus = {
  state: "disconnected",
  message: "Opening your studio…",
  hasSavedLogin: false,
  account: null,
  pairingCode: null,
};

export function useStudioSocket() {
  const [status, setStatus] = useState<WhatsappStatus>(INITIAL_STATUS);
  const [qr, setQr] = useState<string | null>(null);
  const [progress, setProgress] = useState<JobProgress | null>(null);

  useEffect(() => {
    const socket = io({ path: "/socket.io", transports: ["websocket", "polling"], withCredentials: true, autoConnect: false });
    socket.on("whatsapp:status", setStatus);
    socket.on("whatsapp:qr", setQr);
    socket.on("job:progress", setProgress);
    socket.on("session:required", () => {
      void api.session().then(() => socket.connect());
    });

    let cancelled = false;
    api
      .session()
      .then(({ whatsapp }) => {
        if (cancelled) return;
        setStatus(whatsapp);
        socket.connect();
      })
      .catch(() => {
        if (!cancelled) setStatus({ ...INITIAL_STATUS, state: "error", message: "Could not reach the studio. Refresh to try again." });
      });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, []);

  return { status, setStatus, qr, progress, setProgress };
}
