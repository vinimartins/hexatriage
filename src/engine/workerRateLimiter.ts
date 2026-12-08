// Limite de falhas de autenticação no Cloudflare Worker (lacuna L1 do modelo de ameaças).
// A memória do processo não é compartilhada entre isolates; por isso o contador vive no D1.
// A chave é derivada de rota + IP e guardada como hash, para não persistir o IP em claro.

export interface FailureBucket {
  windowStart: number;
  failures: number;
}

export interface FailureStore {
  get(bucket: string): Promise<FailureBucket | undefined>;
  increment(bucket: string, now: number, windowMs: number): Promise<void>;
  clear(bucket: string): Promise<void>;
  prune(before: number): Promise<void>;
}

export interface LimitStatus {
  limited: boolean;
  retryAfterSeconds: number;
}

export interface WorkerRateLimiterOptions {
  maxFailures?: number;
  windowMs?: number;
  now?: () => number;
  onStoreError?: (error: unknown) => void;
}

export const DEFAULT_MAX_FAILURES = 10;
export const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

const BUCKET_PATTERN = /^[a-z-]{1,32}:[a-f0-9]{32}$/;

/** Deriva a chave do bucket sem guardar o IP em claro. */
export async function bucketKey(request: Request, route: string): Promise<string> {
  // O Cloudflare injeta `CF-Connecting-IP`; um `X-Forwarded-For` enviado pelo
  // cliente não é confiável e por isso não é usado como fallback.
  const ip = request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
  const data = new TextEncoder().encode(`${route}\u0000${ip}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
  return `${route}:${hash}`;
}

export class MemoryFailureStore implements FailureStore {
  private readonly buckets = new Map<string, FailureBucket>();

  async get(bucket: string): Promise<FailureBucket | undefined> {
    return this.buckets.get(bucket);
  }

  async increment(bucket: string, now: number, windowMs: number): Promise<void> {
    const current = this.buckets.get(bucket);
    if (!current || now - current.windowStart >= windowMs) {
      this.buckets.set(bucket, { windowStart: now, failures: 1 });
      return;
    }
    current.failures += 1;
  }

  async clear(bucket: string): Promise<void> {
    this.buckets.delete(bucket);
  }

  async prune(before: number): Promise<void> {
    for (const [bucket, value] of this.buckets) {
      if (value.windowStart < before) this.buckets.delete(bucket);
    }
  }
}

export class D1FailureStore implements FailureStore {
  constructor(private readonly db: D1Database) {}

  async get(bucket: string): Promise<FailureBucket | undefined> {
    const row = await this.db
      .prepare('SELECT window_start, failures FROM rate_limit_failures WHERE bucket = ?')
      .bind(bucket)
      .first<{ window_start: number; failures: number }>();
    if (!row) return undefined;
    return { windowStart: Number(row.window_start), failures: Number(row.failures) };
  }

  async increment(bucket: string, now: number, windowMs: number): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO rate_limit_failures (bucket, window_start, failures)
         VALUES (?, ?, 1)
         ON CONFLICT (bucket) DO UPDATE SET
           failures = CASE
             WHEN ? - rate_limit_failures.window_start >= ? THEN 1
             ELSE rate_limit_failures.failures + 1
           END,
           window_start = CASE
             WHEN ? - rate_limit_failures.window_start >= ? THEN ?
             ELSE rate_limit_failures.window_start
           END`
      )
      .bind(bucket, now, now, windowMs, now, windowMs, now)
      .run();
  }

  async clear(bucket: string): Promise<void> {
    await this.db.prepare('DELETE FROM rate_limit_failures WHERE bucket = ?').bind(bucket).run();
  }

  async prune(before: number): Promise<void> {
    await this.db
      .prepare('DELETE FROM rate_limit_failures WHERE window_start < ?')
      .bind(before)
      .run();
  }
}

export class WorkerFailureLimiter {
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly onStoreError: (error: unknown) => void;

  constructor(
    private readonly store: FailureStore,
    options: WorkerRateLimiterOptions = {}
  ) {
    this.maxFailures = options.maxFailures ?? DEFAULT_MAX_FAILURES;
    this.windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    this.now = options.now ?? Date.now;
    this.onStoreError = options.onStoreError ?? (() => {});

    if (!Number.isInteger(this.maxFailures) || this.maxFailures < 1) {
      throw new Error('maxFailures precisa ser um inteiro positivo.');
    }
    if (!Number.isInteger(this.windowMs) || this.windowMs < 1) {
      throw new Error('windowMs precisa ser um inteiro positivo.');
    }
  }

  /** Falha aberta: um erro no D1 não pode bloquear login nem webhook legítimos. */
  async status(bucket: string): Promise<LimitStatus> {
    if (!BUCKET_PATTERN.test(bucket)) {
      this.onStoreError(new Error('Bucket de limite em formato inválido.'));
      return { limited: false, retryAfterSeconds: 0 };
    }
    try {
      const current = await this.store.get(bucket);
      if (!current) return { limited: false, retryAfterSeconds: 0 };
      const now = this.now();
      if (now - current.windowStart >= this.windowMs) {
        return { limited: false, retryAfterSeconds: 0 };
      }
      if (current.failures < this.maxFailures) {
        return { limited: false, retryAfterSeconds: 0 };
      }
      const remainingMs = current.windowStart + this.windowMs - now;
      return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
    } catch (error) {
      this.onStoreError(error);
      return { limited: false, retryAfterSeconds: 0 };
    }
  }

  async recordFailure(bucket: string): Promise<void> {
    if (!BUCKET_PATTERN.test(bucket)) {
      this.onStoreError(new Error('Bucket de limite em formato inválido.'));
      return;
    }
    try {
      await this.store.increment(bucket, this.now(), this.windowMs);
    } catch (error) {
      this.onStoreError(error);
    }
  }

  async clear(bucket: string): Promise<void> {
    try {
      await this.store.clear(bucket);
    } catch (error) {
      this.onStoreError(error);
    }
  }
}
