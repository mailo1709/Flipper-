/** Mindestabstand zwischen Anfragen (pro API) + optionales Tageslimit */
export class Limiter {
  private next = 0;
  private chain: Promise<void> = Promise.resolve();
  private day = '';
  private count = 0;
  constructor(public minIntervalMs: number, private perDay = Infinity, private clock: () => number = Date.now, private sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))) {}
  /** Wartet bis zur nächsten erlaubten Anfrage; wirft, wenn das Tageslimit erreicht ist */
  wait(): Promise<void> {
    this.chain = this.chain.then(async () => {
      const d = new Date(this.clock()).toISOString().slice(0, 10);
      if (d !== this.day) { this.day = d; this.count = 0; }
      if (this.count >= this.perDay) throw Object.assign(new Error('Tageslimit der API erreicht – morgen weiter'), { permanent: false, daily: true });
      const now = this.clock();
      if (now < this.next) await this.sleep(this.next - now);
      this.next = Math.max(now, this.next) + this.minIntervalMs;
      this.count++;
    });
    const p = this.chain;
    this.chain = this.chain.catch(() => {});
    return p;
  }
  /** Nach HTTP 429: länger pausieren */
  backoff(ms: number) { this.next = Math.max(this.next, this.clock() + ms); }
  restore(day: string, count: number) { this.day = day; this.count = count; }
  usage() { return { day: this.day, count: this.count }; }
}
