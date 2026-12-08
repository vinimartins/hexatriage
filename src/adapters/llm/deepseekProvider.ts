// Adaptador DeepSeek (BYOK). A API é compatível com o formato OpenAI, mas sem os campos
// específicos da OpenAI (store, max_completion_tokens): usa max_tokens, que é o campo aceito pelo DeepSeek.

import type { Ticket } from '../../core/ports/triagePorts';
import type { ModelBudget, TokenUsage } from './budget';
import type { CredentialSource } from './credentials';
import { buildDiagnosisPrompt, ContextFile, Diagnosis, parseDiagnosis, SYSTEM_PROMPT } from './diagnosisProtocol';
import { FetchLike, CompletionModel, ProviderError } from './providers';
import type { DiagnosisModel } from './redactingModel';

export interface DeepSeekOptions {
  model: string;
  credentials: CredentialSource;
  baseUrl?: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  maxOutputTokens?: number;
  onUsage?: (usage: TokenUsage) => void;
  budget?: ModelBudget;
}

const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 1024;

export class DeepSeekDiagnosisModel implements DiagnosisModel, CompletionModel {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;

  constructor(private readonly options: DeepSeekOptions) {
    if (!options.model.trim()) throw new Error('Modelo DeepSeek é obrigatório.');
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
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
    this.options.budget?.beforeCall();
    const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.options.credentials.getApiKey()}`,
      },
      body: JSON.stringify({
        model: this.options.model,
        max_tokens: this.maxOutputTokens,
        stream: false,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new ProviderError('deepseek', response.status);
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    this.options.onUsage?.({
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
    });
    this.options.budget?.record({
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
    });
    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error('Resposta do DeepSeek sem texto.');
    return text;
  }
}
