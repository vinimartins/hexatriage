// Limites de execução lidos do ambiente. Ficam fora do código para o operador
// ajustar custo sem recompilar, mas são validados antes de qualquer chamada.

export interface RuntimeLimits {
  timeoutMs?: number;
  maxOutputTokens?: number;
  maxCalls: number;
  maxTotalTokens: number;
  priceInputPerMTok?: number;
  priceOutputPerMTok?: number;
}

export const LIMITES_PADRAO = {
  maxCalls: 50,
  maxTotalTokens: 1_000_000,
} as const;

function inteiroOpcional(raw: string | undefined, nome: string): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const valor = Number(raw);
  if (!Number.isInteger(valor) || valor < 1) {
    throw new Error(`${nome} precisa ser um inteiro positivo.`);
  }
  return valor;
}

function precoOpcional(raw: string | undefined, nome: string): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const valor = Number(raw);
  if (!Number.isFinite(valor) || valor < 0) {
    throw new Error(`${nome} precisa ser um número não negativo.`);
  }
  return valor;
}

/**
 * Lê `HEXATRIAGE_TIMEOUT_MS`, `HEXATRIAGE_MAX_OUTPUT_TOKENS`,
 * `HEXATRIAGE_MAX_CALLS`, `HEXATRIAGE_MAX_TOKENS` e os dois preços opcionais.
 * Erros de forma citam a variável, nunca o valor recebido.
 */
export function limitsFromEnv(env: NodeJS.ProcessEnv): RuntimeLimits {
  return {
    timeoutMs: inteiroOpcional(env.HEXATRIAGE_TIMEOUT_MS, 'HEXATRIAGE_TIMEOUT_MS'),
    maxOutputTokens: inteiroOpcional(env.HEXATRIAGE_MAX_OUTPUT_TOKENS, 'HEXATRIAGE_MAX_OUTPUT_TOKENS'),
    maxCalls: inteiroOpcional(env.HEXATRIAGE_MAX_CALLS, 'HEXATRIAGE_MAX_CALLS') ?? LIMITES_PADRAO.maxCalls,
    maxTotalTokens:
      inteiroOpcional(env.HEXATRIAGE_MAX_TOKENS, 'HEXATRIAGE_MAX_TOKENS') ?? LIMITES_PADRAO.maxTotalTokens,
    priceInputPerMTok: precoOpcional(env.HEXATRIAGE_PRICE_INPUT_PER_MTOK, 'HEXATRIAGE_PRICE_INPUT_PER_MTOK'),
    priceOutputPerMTok: precoOpcional(env.HEXATRIAGE_PRICE_OUTPUT_PER_MTOK, 'HEXATRIAGE_PRICE_OUTPUT_PER_MTOK'),
  };
}

/** Custo estimado em dólares; `undefined` quando o operador não informou preço. */
export function estimarCustoUsd(
  usage: { inputTokens: number; outputTokens: number },
  limits: Pick<RuntimeLimits, 'priceInputPerMTok' | 'priceOutputPerMTok'>
): number | undefined {
  if (limits.priceInputPerMTok === undefined && limits.priceOutputPerMTok === undefined) return undefined;
  const entrada = (usage.inputTokens / 1_000_000) * (limits.priceInputPerMTok ?? 0);
  const saida = (usage.outputTokens / 1_000_000) * (limits.priceOutputPerMTok ?? 0);
  return Number((entrada + saida).toFixed(6));
}
