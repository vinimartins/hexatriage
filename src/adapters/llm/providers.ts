// Adaptadores de provedor de modelo (BYOK). Usam HTTP direto, sem SDK, e recebem o fetch por injeção.
// Nenhuma resposta de erro do provedor é repassada ao chamador: pode ecoar trechos do prompt.

import type { Ticket } from '../../core/ports/triagePorts';
import { buildDiagnosisPrompt, ContextFile, Diagnosis, parseDiagnosis, SYSTEM_PROMPT } from './diagnosisProtocol';
import type { ModelBudget, TokenUsage } from './budget';
import type { CredentialSource } from './credentials';
import type { DiagnosisModel } from './redactingModel';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Contrato mínimo para gerar texto (diagnóstico ou patch) em um provedor. */
export interface CompletionModel {
  complete(system: string, user: string): Promise<string>;
}

export interface ProviderOptions {
  model: string;
  credentials: CredentialSource;
  fetch?: FetchLike;
  timeoutMs?: number;
  maxOutputTokens?: number;
  /** Recebe o consumo de cada chamada concluída. Nunca recebe prompt nem resposta. */
  onUsage?: (usage: TokenUsage) => void;
  /** Bloqueia a próxima chamada quando o teto de custo foi atingido. */
  budget?: ModelBudget;
}

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 1024;

export class ProviderError extends Error {
  constructor(provider: string, status: number) {
    super(`Falha na chamada ao provedor ${provider} (HTTP ${status}).`);
    this.name = 'ProviderError';
  }
}

abstract class BaseProvider implements DiagnosisModel, CompletionModel {
  protected readonly fetchImpl: FetchLike;
  protected readonly timeoutMs: number;
  protected readonly maxOutputTokens: number;

  constructor(protected readonly options: ProviderOptions, protected readonly providerName: string) {
    if (!options.model.trim()) throw new Error(`Modelo do provedor ${providerName} é obrigatório.`);
    this.fetchImpl = options.fetch ?? ((url, init) => fetch(url, init));
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxOutputTokens = options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  }

  async diagnose(ticket: Ticket, files: ContextFile[]): Promise<Diagnosis> {
    const prompt = buildDiagnosisPrompt(ticket, files);
    const text = await this.completeWithSystem(SYSTEM_PROMPT, prompt);
    return parseDiagnosis(
      text,
      files.map((f) => f.path)
    );
  }

  async complete(system: string, user: string): Promise<string> {
    return this.completeWithSystem(system, user);
  }

  protected abstract completeWithSystem(system: string, user: string): Promise<string>;

  protected signal(): AbortSignal {
    return AbortSignal.timeout(this.timeoutMs);
  }

  protected beginCall(): void {
    this.options.budget?.beforeCall();
  }

  protected recordUsage(usage: TokenUsage): void {
    this.options.onUsage?.(usage);
    this.options.budget?.record(usage);
  }
}

export class AnthropicDiagnosisModel extends BaseProvider {
  constructor(options: ProviderOptions) {
    super(options, 'anthropic');
  }

  protected async completeWithSystem(system: string, user: string): Promise<string> {
    this.beginCall();
    const response = await this.fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.options.credentials.getApiKey(),
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.options.model,
        max_tokens: this.maxOutputTokens,
        system,
        messages: [{ role: 'user', content: user }],
      }),
      signal: this.signal(),
    });
    if (!response.ok) throw new ProviderError('anthropic', response.status);
    const body = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    this.recordUsage({
      inputTokens: body.usage?.input_tokens ?? 0,
      outputTokens: body.usage?.output_tokens ?? 0,
    });
    const text = body.content?.find((block) => block.type === 'text')?.text;
    if (typeof text !== 'string') throw new Error('Resposta do provedor sem texto.');
    return text;
  }
}

export class OpenAiDiagnosisModel extends BaseProvider {
  constructor(options: ProviderOptions) {
    super(options, 'openai');
  }

  protected async completeWithSystem(system: string, user: string): Promise<string> {
    this.beginCall();
    const response = await this.fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.options.credentials.getApiKey()}`,
      },
      body: JSON.stringify({
        model: this.options.model,
        max_completion_tokens: this.maxOutputTokens,
        store: false,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: this.signal(),
    });
    if (!response.ok) throw new ProviderError('openai', response.status);
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    this.recordUsage({
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
    });
    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error('Resposta do provedor sem texto.');
    return text;
  }
}
