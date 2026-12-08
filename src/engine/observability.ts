// Observabilidade sem conteúdo: contadores e logs estruturados.
// Regra: nenhum campo aqui pode carregar payload, token, IP, e-mail ou texto de chamado.
// Os contadores vivem na memória do processo/isolate; para série histórica, use os logs.

export type WebhookOutcome = 'accepted' | 'duplicate' | 'rejected' | 'rate_limited' | 'error';

export interface MetricsSnapshot {
  received: number;
  accepted: number;
  duplicate: number;
  rejected: number;
  rateLimited: number;
  errors: number;
  latency: {
    count: number;
    totalMs: number;
    maxMs: number;
  };
}

export class WebhookMetrics {
  private received = 0;
  private accepted = 0;
  private duplicate = 0;
  private rejected = 0;
  private rateLimited = 0;
  private errors = 0;
  private latencyCount = 0;
  private latencyTotalMs = 0;
  private latencyMaxMs = 0;

  recordReceived(): void {
    this.received += 1;
  }

  recordOutcome(outcome: WebhookOutcome, durationMs: number): void {
    switch (outcome) {
      case 'accepted':
        this.accepted += 1;
        break;
      case 'duplicate':
        this.duplicate += 1;
        break;
      case 'rejected':
        this.rejected += 1;
        break;
      case 'rate_limited':
        this.rateLimited += 1;
        break;
      case 'error':
        this.errors += 1;
        break;
    }

    const duracao = Number.isFinite(durationMs) ? Math.max(0, Math.round(durationMs)) : 0;
    this.latencyCount += 1;
    this.latencyTotalMs += duracao;
    if (duracao > this.latencyMaxMs) this.latencyMaxMs = duracao;
  }

  snapshot(): MetricsSnapshot {
    return {
      received: this.received,
      accepted: this.accepted,
      duplicate: this.duplicate,
      rejected: this.rejected,
      rateLimited: this.rateLimited,
      errors: this.errors,
      latency: {
        count: this.latencyCount,
        totalMs: this.latencyTotalMs,
        maxMs: this.latencyMaxMs,
      },
    };
  }
}

export type LogLevel = 'info' | 'warn' | 'error';

export type LogFields = Record<string, string | number | boolean | undefined>;

/** Emite uma linha JSON. Campos devem ser sempre metadados não sensíveis. */
export function logEvent(level: LogLevel, event: string, fields: LogFields = {}): void {
  const limpos: Record<string, string | number | boolean> = {};
  for (const [chave, valor] of Object.entries(fields)) {
    if (valor !== undefined) limpos[chave] = valor;
  }
  const linha = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: 'hexatriage',
    event,
    ...limpos,
  });
  if (level === 'error') console.error(linha);
  else if (level === 'warn') console.warn(linha);
  else console.log(linha);
}
