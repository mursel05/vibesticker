"use client";

import { useCallback, useEffect, useState } from "react";
import { LoginForm } from "@/components/login-form";
import { Studio } from "@/components/studio";
import { api } from "@/lib/api";

type SessionState = "loading" | "signed-in" | "signed-out";

export default function Home() {
  const [session, setSession] = useState<SessionState>("loading");

  const refresh = useCallback(() => {
    api
      .session()
      .then(({ authenticated }) => setSession(authenticated ? "signed-in" : "signed-out"))
      .catch(() => setSession("signed-out"));
  }, []);

  const signOut = useCallback(() => setSession("signed-out"), []);

  useEffect(refresh, [refresh]);

  if (session === "loading") return <main className="min-h-screen" />;
  if (session === "signed-out") return <LoginForm onSignedIn={refresh} />;
  return <Studio onSignedOut={signOut} />;
}
