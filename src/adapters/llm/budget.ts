// Teto de custo por execução: conta chamadas e tokens consumidos. O limite é
// verificado antes de cada chamada; um estouro já registrado bloqueia a próxima,
// mas não descarta a resposta que chegou dentro do orçamento.
//
// Não guarda prompt, resposta nem identidade: apenas números.

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface BudgetCaps {
  maxCalls: number;
  maxTotalTokens: number;
}

export class BudgetExceededError extends Error {
  constructor(recurso: 'chamadas' | 'tokens', limite: number) {
    super(`Orçamento de ${recurso} esgotado (limite: ${limite}). A execução foi interrompida antes da próxima chamada ao modelo.`);
    this.name = 'BudgetExceededError';
  }
}

function inteiroPositivo(valor: number, nome: string): number {
  if (!Number.isInteger(valor) || valor < 1) {
    throw new Error(`${nome} precisa ser um inteiro positivo.`);
  }
  return valor;
}

export class ModelBudget {
  private readonly maxCalls: number;
  private readonly maxTotalTokens: number;
  private calls = 0;
  private tokens = 0;
  private callLimitHit = false;
  private tokenLimitHit = false;

  constructor(caps: BudgetCaps) {
    this.maxCalls = inteiroPositivo(caps.maxCalls, 'maxCalls');
    this.maxTotalTokens = inteiroPositivo(caps.maxTotalTokens, 'maxTotalTokens');
  }

  /** Chame antes de cada requisição ao provedor. Lança se o teto já foi atingido. */
  beforeCall(): void {
    if (this.callLimitHit) throw new BudgetExceededError('chamadas', this.maxCalls);
    if (this.tokenLimitHit) throw new BudgetExceededError('tokens', this.maxTotalTokens);
  }

  /** Registra o consumo de uma chamada concluída. Não lança: o estouro bloqueia a próxima. */
  record(usage: TokenUsage): void {
    this.calls += 1;
    this.tokens += Math.max(0, usage.inputTokens) + Math.max(0, usage.outputTokens);
    if (this.calls >= this.maxCalls) this.callLimitHit = true;
    if (this.tokens > this.maxTotalTokens) this.tokenLimitHit = true;
  }

  snapshot(): { calls: number; tokens: number } {
    return { calls: this.calls, tokens: this.tokens };
  }

  get restante(): { calls: number; tokens: number } {
    return {
      calls: Math.max(0, this.maxCalls - this.calls),
      tokens: Math.max(0, this.maxTotalTokens - this.tokens),
    };
  }
}
