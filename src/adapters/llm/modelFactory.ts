// Seleção de provedor a partir da configuração do operador. Toda chamada passa pelo redator.
// Nunca ecoa valores de configuração em erros: uma variável mal colocada pode conter uma chave.

import type { ModelBudget, TokenUsage } from './budget';
import { ClaudeCodeModel } from './claudeCodeProvider';
import { envCredentialSource } from './credentials';
import { DeepSeekDiagnosisModel } from './deepseekProvider';
import { LocalDiagnosisModel } from './localProvider';
import {
  AnthropicDiagnosisModel,
  CompletionModel,
  FetchLike,
  OpenAiDiagnosisModel,
} from './providers';
import type { CompleteText } from './patchPort';
import type { RuntimeLimits } from './limits';
import { DiagnosisModel, RedactingDiagnosisModel, RedactionEvent } from './redactingModel';

export const PROVIDER_NAMES = ['anthropic', 'openai', 'deepseek', 'ollama', 'claude-code'] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];

export interface ModelSelection {
  provider: ProviderName;
  model: string;
  baseUrl?: string;
}

export interface FactoryOptions {
  env?: NodeJS.ProcessEnv;
  fetch?: FetchLike;
  onRedaction?: (event: RedactionEvent) => void;
  /** Teto de custo compartilhado entre diagnóstico e patch. */
  budget?: ModelBudget;
  /** Consumo por chamada, sem prompt nem resposta. */
  onUsage?: (usage: TokenUsage) => void;
  limit?: Pick<RuntimeLimits, 'timeoutMs' | 'maxOutputTokens'>;
}

function isProviderName(value: string): value is ProviderName {
  return (PROVIDER_NAMES as readonly string[]).includes(value);
}

/** Lê HEXATRIAGE_PROVIDER, HEXATRIAGE_MODEL e, para Ollama, OLLAMA_BASE_URL. */
export function selectionFromEnv(env: NodeJS.ProcessEnv): ModelSelection {
  const provider = env.HEXATRIAGE_PROVIDER?.trim();
  if (!provider) {
    throw new Error('Defina HEXATRIAGE_PROVIDER (anthropic, openai, deepseek, ollama ou claude-code).');
  }
  if (!isProviderName(provider)) {
    throw new Error('Provedor desconhecido: use anthropic, openai, deepseek, ollama ou claude-code.');
  }
  const model = env.HEXATRIAGE_MODEL?.trim();
  if (!model) throw new Error('Defina HEXATRIAGE_MODEL com o nome do modelo.');
  const baseUrl = env.OLLAMA_BASE_URL?.trim() || undefined;
  return { provider, model, baseUrl };
}

/** N1 só classifica texto: pode usar um modelo menor. Sem as variáveis, usa o modelo principal. */
export function selecaoDoN1(env: NodeJS.ProcessEnv, principal: ModelSelection): ModelSelection {
  const provider = env.HEXATRIAGE_N1_PROVIDER?.trim();
  const model = env.HEXATRIAGE_N1_MODEL?.trim();
  if (!provider && !model) return principal;
  if (!model) throw new Error('Defina HEXATRIAGE_N1_MODEL junto com HEXATRIAGE_N1_PROVIDER.');
  return selectionFromEnv({ ...env, HEXATRIAGE_PROVIDER: provider || principal.provider, HEXATRIAGE_MODEL: model });
}

type ProviderModel = DiagnosisModel & CompletionModel;

/** Instancia o provedor escolhido, sem nenhum wrapper de redação. */
function createProvider(selection: ModelSelection, options: FactoryOptions = {}): ProviderModel {
  const env = options.env ?? process.env;
  const comuns = {
    fetch: options.fetch,
    timeoutMs: options.limit?.timeoutMs,
    maxOutputTokens: options.limit?.maxOutputTokens,
    onUsage: options.onUsage,
    budget: options.budget,
  };
  switch (selection.provider) {
    case 'anthropic':
      return new AnthropicDiagnosisModel({
        model: selection.model,
        credentials: envCredentialSource('anthropic', 'ANTHROPIC_API_KEY', env),
        ...comuns,
      });
    case 'openai':
      return new OpenAiDiagnosisModel({
        model: selection.model,
        credentials: envCredentialSource('openai', 'OPENAI_API_KEY', env),
        ...comuns,
      });
    case 'deepseek':
      return new DeepSeekDiagnosisModel({
        model: selection.model,
        credentials: envCredentialSource('deepseek', 'DEEPSEEK_API_KEY', env),
        ...comuns,
      });
    case 'ollama':
      return new LocalDiagnosisModel({
        model: selection.model,
        baseUrl: selection.baseUrl,
        ...comuns,
      });
    case 'claude-code':
      return new ClaudeCodeModel({
        model: selection.model,
        env,
        timeoutMs: options.limit?.timeoutMs,
        onUsage: options.onUsage,
        budget: options.budget,
      });
  }
}

/** Cria o modelo escolhido já envolvido pelo redator. Não há caminho que pule a redação. */
export function createDiagnosisModel(
  selection: ModelSelection,
  options: FactoryOptions = {}
): DiagnosisModel {
  return new RedactingDiagnosisModel(createProvider(selection, options), options.onRedaction ?? (() => {}));
}

/**
 * Cria o gerador de texto usado pelo patch. O prompt do patch é redigido em
 * `createLanguageModelPort` antes de chegar aqui; o system prompt é fixo e não
 * carrega dados do cliente.
 */
export function createCompletionModel(
  selection: ModelSelection,
  options: FactoryOptions = {}
): CompletionModel {
  return createProvider(selection, options);
}

export function createPatchCompleter(
  selection: ModelSelection,
  options: FactoryOptions = {}
): CompleteText {
  const model = createCompletionModel(selection, options);
  return (system, user) => model.complete(system, user);
}

/**
 * Cria diagnóstico e patch sobre a mesma instância de provedor, para que os
 * dois compartilhem orçamento e contagem de uso. O diagnóstico sai redigido;
 * o patch é redigido em `createLanguageModelPort` antes de chegar aqui.
 */
export function createModels(
  selection: ModelSelection,
  options: FactoryOptions = {}
): { diagnosis: DiagnosisModel; complete: CompleteText } {
  const provider = createProvider(selection, options);
  return {
    diagnosis: new RedactingDiagnosisModel(provider, options.onRedaction ?? (() => {})),
    complete: (system, user) => provider.complete(system, user),
  };
}
