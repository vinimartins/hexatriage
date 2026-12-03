// Credenciais BYOK: a chave de API vem do ambiente do operador e nunca entra no código, no log ou na configuração versionada.
// OAuth de assinatura de terceiros não é suportado: a Anthropic proíbe esse uso, e a OpenAI ainda não foi verificada (ver docs/modelos.md).

export interface CredentialSource {
  readonly provider: 'anthropic' | 'openai' | 'deepseek';
  getApiKey(): string;
}

export class MissingCredentialError extends Error {
  constructor(envName: string) {
    super(`Chave de API ausente: defina a variável de ambiente ${envName}.`);
    this.name = 'MissingCredentialError';
  }
}

/** Lê a chave do ambiente do processo. O valor não aparece em mensagens de erro. */
export function envCredentialSource(
  provider: CredentialSource['provider'],
  envName: string,
  env: NodeJS.ProcessEnv = process.env
): CredentialSource {
  return {
    provider,
    getApiKey() {
      const value = env[envName]?.trim();
      if (!value) throw new MissingCredentialError(envName);
      return value;
    },
  };
}
