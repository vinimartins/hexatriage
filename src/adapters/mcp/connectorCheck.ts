// Verificação de um conector MCP antes de ligá-lo à triagem: lista, busca e valida o mapeamento de campos.
// Usado pela CLI `npm run conector:check`. Não grava nada no sistema conectado.

import type { ToolCaller, McpTicketSourceConfig } from './mcpTicketSource';
import { McpTicketSource } from './mcpTicketSource';
import type { Ticket } from '../../core/ports/triagePorts';

export interface ConnectorCheckConfig {
  connector: {
    command: string;
    args?: string[];
    env?: Record<string, string>;
  };
  mcp: McpTicketSourceConfig;
}

export interface ConnectorCheckReport {
  ok: boolean;
  steps: Array<{ name: string; ok: boolean; detail: string }>;
  sample?: Ticket;
}

/** Valida a forma da configuração antes de conectar. Devolve a lista de problemas (vazia se válida). */
export function validateConnectorConfig(config: unknown): string[] {
  const problems: string[] = [];
  if (!config || typeof config !== 'object') return ['A configuração deve ser um objeto JSON.'];
  const c = config as Partial<ConnectorCheckConfig>;
  if (!c.connector || typeof c.connector.command !== 'string' || c.connector.command.trim() === '') {
    problems.push('connector.command é obrigatório.');
  }
  if (!c.mcp) {
    problems.push('mcp é obrigatório.');
    return problems;
  }
  if (typeof c.mcp.listTool !== 'string' || typeof c.mcp.getTool !== 'string') {
    problems.push('mcp.listTool e mcp.getTool são obrigatórios.');
  }
  const fields = c.mcp.fields;
  if (!fields || typeof fields.id !== 'string' || typeof fields.title !== 'string' || typeof fields.description !== 'string') {
    problems.push('mcp.fields precisa informar id, title e description (caminhos pontuados).');
  }
  return problems;
}

/** Executa as etapas de verificação usando um ToolCaller já conectado. */
export async function runConnectorCheck(caller: ToolCaller, mcp: McpTicketSourceConfig): Promise<ConnectorCheckReport> {
  const steps: ConnectorCheckReport['steps'] = [];
  const source = new McpTicketSource(caller, mcp);

  let listed: Ticket[];
  try {
    listed = await source.listTickets(5);
    steps.push({ name: 'listar', ok: true, detail: `${listed.length} chamado(s) listado(s).` });
  } catch (error) {
    steps.push({ name: 'listar', ok: false, detail: describe(error) });
    return { ok: false, steps };
  }

  if (listed.length === 0) {
    steps.push({ name: 'buscar', ok: true, detail: 'Lista vazia: nada para buscar. Verifique se há chamados abertos.' });
    return { ok: true, steps };
  }

  try {
    const sample = await source.fetchTicket(listed[0].id);
    steps.push({ name: 'buscar', ok: true, detail: `Chamado ${sample.id} carregado com título e descrição.` });
    return { ok: true, steps, sample };
  } catch (error) {
    steps.push({ name: 'buscar', ok: false, detail: describe(error) });
    return { ok: false, steps };
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'Erro desconhecido.';
}
