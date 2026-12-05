// Limitador de falhas por chave (por exemplo, IP de origem) com janela fixa e memória limitada.
// Conta apenas falhas de autenticação; requisições válidas não consomem a cota.

export interface FailureRateLimiterOptions {
  /** Falhas toleradas dentro da janela antes de bloquear a chave. */
  maxFailures: number;
  /** Duração da janela, em milissegundos. */
  windowMs: number;
  /** Número máximo de chaves em memória. Acima disso, as mais antigas são descartadas. */
  maxKeys?: number;
  now?: () => number;
}

interface Bucket {
  count: number;
  windowStart: number;
}

export interface LimitStatus {
  limited: boolean;
  retryAfterSeconds: number;
}

export class FailureRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly maxKeys: number;
  private readonly now: () => number;

  constructor(private readonly options: FailureRateLimiterOptions) {
    if (!Number.isInteger(options.maxFailures) || options.maxFailures < 1) {
      throw new Error('maxFailures precisa ser um inteiro positivo.');
    }
    if (!Number.isInteger(options.windowMs) || options.windowMs < 1) {
      throw new Error('windowMs precisa ser um inteiro positivo.');
    }
    this.maxKeys = options.maxKeys ?? 10_000;
    this.now = options.now ?? Date.now;
  }

  status(key: string): LimitStatus {
    const bucket = this.activeBucket(key);
    if (!bucket || bucket.count < this.options.maxFailures) {
      return { limited: false, retryAfterSeconds: 0 };
    }
    const remainingMs = bucket.windowStart + this.options.windowMs - this.now();
    return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
  }

  recordFailure(key: string): void {
    const now = this.now();
    const bucket = this.activeBucket(key);
    if (bucket) {
      bucket.count += 1;
      return;
    }
    this.buckets.delete(key);
    this.buckets.set(key, { count: 1, windowStart: now });
    this.enforceCapacity();
  }

  private activeBucket(key: string): Bucket | undefined {
    const bucket = this.buckets.get(key);
    if (!bucket) return undefined;
    if (this.now() - bucket.windowStart >= this.options.windowMs) {
      this.buckets.delete(key);
      return undefined;
    }
    return bucket;
  }

  private enforceCapacity(): void {
    while (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) return;
      this.buckets.delete(oldest);
    }
  }
}
