"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { Button } from "./ui/button";
import { Notice } from "./ui/notice";
import { Wordmark } from "./wordmark";

export function LoginForm({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api.login(password);
      onSignedIn();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="mesh" aria-hidden />
      <form
        onSubmit={submit}
        className="relative w-full max-w-sm rounded-[var(--radius)] border border-border bg-card p-8 shadow-lg"
      >
        <Wordmark />
        <h1 className="mt-8 text-[28px] font-light tracking-[-0.02em]">Private studio</h1>
        <p className="mt-1 text-muted-foreground">Enter your studio password to continue.</p>
        <label htmlFor="password" className="mt-6 block text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={error ? true : undefined}
          className="mt-1.5 h-[38px] w-full rounded-md border border-input bg-background px-3 outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background aria-invalid:border-destructive"
        />
        {error && (
          <div className="mt-4">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Button type="submit" size="lg" className="mt-6 w-full" disabled={pending || !password}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </main>
  );
}
