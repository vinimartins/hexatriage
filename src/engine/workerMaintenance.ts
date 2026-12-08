// Manutenção periódica do Worker, executada pelo cron do Cloudflare.
// Remove apenas contadores de falhas antigos; não toca em incidentes.
// A retenção de incidentes depende de uma decisão do operador e não é ativada aqui.

export const RATE_LIMIT_PRUNE_AGE_MS = 24 * 60 * 60 * 1000;

export async function pruneRateLimitBuckets(
  db: D1Database,
  now: number = Date.now(),
  maxAgeMs: number = RATE_LIMIT_PRUNE_AGE_MS
): Promise<number> {
  if (!Number.isFinite(now) || !Number.isFinite(maxAgeMs) || maxAgeMs < 0) {
    throw new Error('Parâmetros inválidos para a limpeza do limitador.');
  }
  const before = now - maxAgeMs;
  const result = await db
    .prepare('DELETE FROM rate_limit_failures WHERE window_start < ?')
    .bind(before)
    .run();
  return result.meta.changes ?? 0;
}
