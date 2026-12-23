// Leitura de opções `--nome valor` dos CLIs: opção sem valor falha com
// mensagem clara em vez de seguir com `undefined` e quebrar mais adiante.
export function lerArgumento(argv: string[], nome: string): string | undefined {
  const i = argv.indexOf(nome);
  if (i < 0) return undefined;
  const valor = argv[i + 1];
  if (valor === undefined || valor.startsWith('--')) throw new Error(`${nome} precisa de um valor`);
  return valor;
}

export interface ConfigGraph { clientId: string; tenant: string; caminhoToken: string }

/**
 * Coletor próprio do Graph: GRAPH_CLIENT_ID (app do Entra ID, cliente
 * público — não é segredo), GRAPH_TENANT (padrão common) e o arquivo do
 * refresh token (padrão ~/.config/hexatriage/graph-token.json, 600).
 */
export function configGraph(argv: string[], env: Record<string, string | undefined>): ConfigGraph {
  const clientId = env.GRAPH_CLIENT_ID?.trim();
  if (!clientId) throw new Error('defina GRAPH_CLIENT_ID (ID do app registrado no Entra ID)');
  return {
    clientId,
    tenant: env.GRAPH_TENANT?.trim() || 'common',
    caminhoToken: lerArgumento(argv, '--graph-token')
      ?? `${env.HOME ?? '.'}/.config/hexatriage/graph-token.json`,
  };
}

export interface ConfigCota { token: string; accountId: string; limite: number }

/**
 * Medição da cota pela API (mesmas variáveis do quota:usage do
 * sistema-aeepet): token com Account Analytics Read e o ID da conta.
 * CLOUDFLARE_LIMITE_DIARIO muda o limite (padrão: 100 mil do plano Free).
 */
export function configCota(env: Record<string, string | undefined>): ConfigCota {
  const token = env.CLOUDFLARE_WORKERS_API_TOKEN?.trim();
  if (!token) throw new Error('defina CLOUDFLARE_WORKERS_API_TOKEN (Account Analytics Read)');
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (!accountId) throw new Error('defina CLOUDFLARE_ACCOUNT_ID');
  const limite = Number(env.CLOUDFLARE_LIMITE_DIARIO ?? 100_000);
  return { token, accountId, limite: Number.isFinite(limite) && limite > 0 ? limite : 100_000 };
}

export interface ConfigTelegram { token: string; chatId: string }

/** Telegram opcional (mesmas variáveis da AEEPET AI Bridge); meia configuração é erro. */
export function configTelegram(env: Record<string, string | undefined>): ConfigTelegram | undefined {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHAT_ID?.trim();
  if (!token && !chatId) return undefined;
  if (!token) throw new Error('defina TELEGRAM_BOT_TOKEN junto com TELEGRAM_CHAT_ID');
  if (!chatId) throw new Error('defina TELEGRAM_CHAT_ID junto com TELEGRAM_BOT_TOKEN');
  return { token, chatId };
}
