// Adaptador de modelo local (Ollama). Não exige chave de API: útil para clientes com dados sensíveis.
// Se a URL base apontar para outra máquina, os dados saem da máquina local: a documentação deve dizer isso.

import type { Ticket } from '../../core/ports/triagePorts';
import type { ModelBudget, TokenUsage } from './budget';
import { buildDiagnosisPrompt, ContextFile, Diagnosis, parseDiagnosis, SYSTEM_PROMPT } from './diagnosisProtocol';
import { FetchLike, CompletionModel, ProviderError } from './providers';
import type { DiagnosisModel } from './redactingModel';

export interface LocalModelOptions {
  model: string;
  baseUrl?: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  maxOutputTokens?: number;
  onUsage?: (usage: TokenUsage) => void;
  budget?: ModelBudget;
}

const DEFAULT_BASE_URL = 'http://localhost:11434';
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 1024;

/** Valida a URL base do modelo local: somente http/https, sem credenciais embutidas, sem barra final. */
export function normalizeLocalBaseUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('URL base do modelo local é inválida.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('URL base do modelo local deve usar http ou https.');
  }
  if (url.username || url.password) {
    throw new Error('URL base do modelo local não deve conter credenciais.');
  }
  return url.href.replace(/\/+$/, '');
}

export class LocalDiagnosisModel implements DiagnosisModel, CompletionModel {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;

  constructor(private readonly options: LocalModelOptions) {
    if (!options.model.trim()) throw new Error('Modelo local é obrigatório.');
    this.baseUrl = normalizeLocalBaseUrl(options.baseUrl ?? DEFAULT_BASE_URL);
    this.fetchImpl = options.fetch ?? ((url, init) => fetch(url, init));
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxOutputTokens = options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  }

  async diagnose(ticket: Ticket, files: ContextFile[]): Promise<Diagnosis> {
    const text = await this.complete(SYSTEM_PROMPT, buildDiagnosisPrompt(ticket, files));
    return parseDiagnosis(
      text,
      files.map((f) => f.path)
    );
  }

  async complete(system: string, user: string): Promise<string> {
    return this.request(system, user, 'json');
  }

  /** Modo opt-in do benchmark: exclusivamente Ollama no loopback, sem redirects. */
  async completeStructured(system: string, user: string, schema: Record<string, unknown>): Promise<string> {
    if (!['http://127.0.0.1:11434', 'http://[::1]:11434'].includes(this.baseUrl)) {
      throw new Error('Benchmark estruturado exige endpoint Ollama loopback explícito.');
    }
    return this.request(system, user, schema);
  }

  private async request(system: string, user: string, format: 'json' | Record<string, unknown>): Promise<string> {
    this.options.budget?.beforeCall();
    const response = await this.fetchImpl(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: this.options.model,
        stream: false,
        format,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        options: { num_predict: this.maxOutputTokens, ...(format === 'json' ? {} : { temperature: 0, seed: 42 }) },
      }),
      ...(format === 'json' ? {} : { redirect: 'error' as const }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new ProviderError('ollama', response.status);
    const body = (await response.json()) as {
      message?: { content?: unknown };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    this.options.onUsage?.({
      inputTokens: body.prompt_eval_count ?? 0,
      outputTokens: body.eval_count ?? 0,
    });
    this.options.budget?.record({
      inputTokens: body.prompt_eval_count ?? 0,
      outputTokens: body.eval_count ?? 0,
    });
    const text = body.message?.content;
    if (typeof text !== 'string') throw new Error('Resposta do modelo local sem texto.');
    return text;
  }
}
