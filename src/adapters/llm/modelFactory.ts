// Seleção de provedor a partir da configuração do operador. Toda chamada passa pelo redator.
// Nunca ecoa valores de configuração em erros: uma variável mal colocada pode conter uma chave.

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
import { DiagnosisModel, RedactingDiagnosisModel, RedactionEvent } from './redactingModel';

export const PROVIDER_NAMES = ['anthropic', 'openai', 'deepseek', 'ollama'] as const;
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
}

function isProviderName(value: string): value is ProviderName {
  return (PROVIDER_NAMES as readonly string[]).includes(value);
}

/** Lê HEXATRIAGE_PROVIDER, HEXATRIAGE_MODEL e, para Ollama, OLLAMA_BASE_URL. */
export function selectionFromEnv(env: NodeJS.ProcessEnv): ModelSelection {
  const provider = env.HEXATRIAGE_PROVIDER?.trim();
  if (!provider) {
    throw new Error('Defina HEXATRIAGE_PROVIDER (anthropic, openai, deepseek ou ollama).');
  }
  if (!isProviderName(provider)) {
    throw new Error('Provedor desconhecido: use anthropic, openai, deepseek ou ollama.');
  }
  const model = env.HEXATRIAGE_MODEL?.trim();
  if (!model) throw new Error('Defina HEXATRIAGE_MODEL com o nome do modelo.');
  const baseUrl = env.OLLAMA_BASE_URL?.trim() || undefined;
  return { provider, model, baseUrl };
}

type ProviderModel = DiagnosisModel & CompletionModel;

/** Instancia o provedor escolhido, sem nenhum wrapper de redação. */
function createProvider(selection: ModelSelection, options: FactoryOptions = {}): ProviderModel {
  const env = options.env ?? process.env;
  switch (selection.provider) {
    case 'anthropic':
      return new AnthropicDiagnosisModel({
        model: selection.model,
        credentials: envCredentialSource('anthropic', 'ANTHROPIC_API_KEY', env),
        fetch: options.fetch,
      });
    case 'openai':
      return new OpenAiDiagnosisModel({
        model: selection.model,
        credentials: envCredentialSource('openai', 'OPENAI_API_KEY', env),
        fetch: options.fetch,
      });
    case 'deepseek':
      return new DeepSeekDiagnosisModel({
        model: selection.model,
        credentials: envCredentialSource('deepseek', 'DEEPSEEK_API_KEY', env),
        fetch: options.fetch,
      });
    case 'ollama':
      return new LocalDiagnosisModel({
        model: selection.model,
        baseUrl: selection.baseUrl,
        fetch: options.fetch,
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
