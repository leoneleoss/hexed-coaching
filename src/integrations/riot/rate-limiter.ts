export interface RateWindow {
  nLimit: number;
  nWindowMs: number;
}

export interface LimiterClock {
  nowMs(): number;
  sleep(nMs: number): Promise<void>;
}

export const realLimiterClock: LimiterClock = {
  nowMs: () => Date.now(),
  sleep: (nMs) => new Promise((resolve) => setTimeout(resolve, nMs)),
};

/** Límites por defecto de una development key de Riot: 20 req/1 s y 100 req/2 min. */
export const RIOT_DEV_KEY_WINDOWS: RateWindow[] = [
  { nLimit: 20, nWindowMs: 1_000 },
  { nLimit: 100, nWindowMs: 120_000 },
];

export class RateLimitExceededError extends Error {
  constructor(readonly nWaitMs: number) {
    super(`Rate limit local excedido; se requeriría esperar ${nWaitMs} ms.`);
    this.name = 'RateLimitExceededError';
  }
}

/**
 * Limitador de ventana deslizante multi-ventana. Si la espera necesaria supera
 * `nMaxWaitMs`, falla de inmediato para que el llamador use la caché (degradación elegante).
 */
export class SlidingWindowRateLimiter {
  private arrTimestamps: number[] = [];

  constructor(
    private readonly arrWindows: RateWindow[],
    private readonly nMaxWaitMs: number,
    private readonly objClock: LimiterClock = realLimiterClock,
  ) {}

  /** Milisegundos a esperar antes de poder emitir una solicitud (0 si hay cupo). */
  computeWaitMs(): number {
    const nNow = this.objClock.nowMs();
    let nWait = 0;
    for (const objWindow of this.arrWindows) {
      const arrInWindow = this.arrTimestamps.filter((t) => nNow - t < objWindow.nWindowMs);
      if (arrInWindow.length >= objWindow.nLimit) {
        const nOldestRelevant = arrInWindow[arrInWindow.length - objWindow.nLimit] ?? nNow;
        nWait = Math.max(nWait, nOldestRelevant + objWindow.nWindowMs - nNow);
      }
    }
    return nWait;
  }

  async acquire(): Promise<void> {
    const nWait = this.computeWaitMs();
    if (nWait > this.nMaxWaitMs) throw new RateLimitExceededError(nWait);
    if (nWait > 0) await this.objClock.sleep(nWait);
    const nNow = this.objClock.nowMs();
    const nLongest = Math.max(...this.arrWindows.map((w) => w.nWindowMs));
    this.arrTimestamps = this.arrTimestamps.filter((t) => nNow - t < nLongest);
    this.arrTimestamps.push(nNow);
  }

  /** Penaliza tras un 429 del servidor: bloquea el cupo durante `nMs`. */
  penalize(nMs: number): void {
    const nNow = this.objClock.nowMs();
    const objShortest = this.arrWindows.reduce((a, b) => (a.nWindowMs < b.nWindowMs ? a : b));
    const nFakeStamp = nNow + nMs - objShortest.nWindowMs;
    for (let i = 0; i < objShortest.nLimit; i++) this.arrTimestamps.push(nFakeStamp);
  }
}
