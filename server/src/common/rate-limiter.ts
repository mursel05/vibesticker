export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  tryConsume(key: string): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((at) => at > now - this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  retryAfterSeconds(key: string): number {
    const oldest = this.hits.get(key)?.[0];
    return oldest ? Math.max(1, Math.ceil((oldest + this.windowMs - Date.now()) / 1000)) : 0;
  }

  prune(): void {
    const cutoff = Date.now() - this.windowMs;
    for (const [key, hits] of this.hits) {
      const recent = hits.filter((at) => at > cutoff);
      if (recent.length) this.hits.set(key, recent);
      else this.hits.delete(key);
    }
  }
}
