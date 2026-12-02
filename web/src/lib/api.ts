export type WhatsappState = "disconnected" | "connecting" | "qr" | "connected" | "error";

export interface WhatsappStatus {
  state: WhatsappState;
  message: string;
  hasSavedLogin: boolean;
  account: string | null;
  pairingCode: string | null;
}

export interface JobProgress {
  stage: "upload" | "convert" | "send" | "done" | "error";
  progress: number;
  message: string;
}

export interface SendStickerResult {
  messageId: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const readError = async (response: Response): Promise<string> => {
  const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
  const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
  return message ?? `Request failed (${response.status}).`;
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, { credentials: "same-origin", ...init });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as T;
};

const postJson = <T>(path: string, body?: unknown): Promise<T> =>
  request<T>(path, {
    method: "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const api = {
  session: () => request<{ authenticated: boolean }>("/api/session"),
  login: (password: string) => postJson<{ authenticated: true }>("/api/login", { password }),
  logout: () => postJson<{ authenticated: false }>("/api/logout"),
  linkWhatsapp: (phone?: string) => postJson<WhatsappStatus>("/api/whatsapp/link", phone ? { phone } : {}),
  unlinkWhatsapp: () => postJson<WhatsappStatus>("/api/whatsapp/unlink"),
  sendSticker: (video: File, phone: string) => {
    const form = new FormData();
    form.append("video", video);
    form.append("phone", phone);
    return request<SendStickerResult>("/api/stickers/send", { method: "POST", body: form });
  },
};
