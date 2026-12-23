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
