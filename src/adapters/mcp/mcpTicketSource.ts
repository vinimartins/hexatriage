// Adaptador genérico: lê chamados de qualquer servidor MCP que exponha ferramentas de listagem e de busca.
// Não conhece nenhum sistema específico: quem conecta informa os nomes das ferramentas e o mapeamento dos campos.

import type { Ticket, TicketSourcePort } from '../../core/ports/triagePorts';

/** Chamada de ferramenta MCP. Implementada pelo cliente real (stdio.ts) ou por um fake nos testes. */
export interface ToolCaller {
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
}

export interface TicketFieldMapping {
  /** Caminho pontuado até o identificador do chamado, por exemplo "id" ou "dados.codigo". */
  id: string;
  title: string;
  description: string;
}

export interface McpTicketSourceConfig {
  /** Ferramenta que lista chamados. Deve aceitar { limite?: number } e devolver uma lista. */
  listTool: string;
  /** Ferramenta que devolve um chamado. Recebe o identificador no argumento `idArgument`. */
  getTool: string;
  /** Nome do argumento que recebe o identificador. Padrão: "id". */
  idArgument?: string;
  /** Caminho até a lista dentro da resposta da listagem. Vazio quando a resposta já é a lista. */
  listPath?: string;
  fields: TicketFieldMapping;
}

/** Lê um caminho pontuado ("a.b.c") de um objeto. Devolve undefined se algum nível faltar. */
export function getByPath(source: unknown, path: string): unknown {
  let current: unknown = source;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object' || !(key in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * Extrai o payload JSON de um resultado de ferramenta MCP.
 * Prefere `structuredContent`; se ausente, lê o primeiro bloco de texto como JSON.
 */
export function parseToolResult(result: unknown): unknown {
  if (result === null || typeof result !== 'object') {
    throw new Error('Resposta de ferramenta MCP inválida.');
  }
  const envelope = result as { isError?: boolean; structuredContent?: unknown; content?: unknown };
  if (envelope.isError) {
    const text = firstText(envelope.content);
    throw new Error(`Ferramenta MCP retornou erro${text ? `: ${text}` : '.'}`);
  }
  if (envelope.structuredContent !== undefined) {
    return envelope.structuredContent;
  }
  const text = firstText(envelope.content);
  if (text === undefined) {
    throw new Error('Resposta de ferramenta MCP sem conteúdo.');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Conteúdo da ferramenta MCP não é JSON.');
  }
}

function firstText(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined;
  const block = content.find(
    (item): item is { type: 'text'; text: string } =>
      typeof item === 'object' && item !== null && (item as { type?: unknown }).type === 'text' && typeof (item as { text?: unknown }).text === 'string'
  );
  return block?.text;
}

/** Converte um registro bruto em Ticket, validando os campos obrigatórios. */
export function mapRecordToTicket(record: unknown, fields: TicketFieldMapping): Ticket {
  const id = getByPath(record, fields.id);
  const title = getByPath(record, fields.title);
  const description = getByPath(record, fields.description);

  if (typeof id !== 'string' && typeof id !== 'number') {
    throw new Error(`Campo de identificador "${fields.id}" ausente ou inválido.`);
  }
  if (typeof title !== 'string' || title.trim() === '') {
    throw new Error(`Campo de título "${fields.title}" ausente ou vazio.`);
  }
  return {
    id: String(id),
    title,
    description: typeof description === 'string' ? description : title,
  };
}

export class McpTicketSource implements TicketSourcePort {
  constructor(
    private readonly caller: ToolCaller,
    private readonly config: McpTicketSourceConfig
  ) {}

  async fetchTicket(ticketId: string): Promise<Ticket> {
    const raw = await this.caller.callTool(this.config.getTool, {
      [this.config.idArgument ?? 'id']: ticketId,
    });
    return mapRecordToTicket(parseToolResult(raw), this.config.fields);
  }

  /** Lista chamados disponíveis para triagem. Não faz parte da porta: é usada pela CLI e pela fila. */
  async listTickets(limit = 10): Promise<Ticket[]> {
    const raw = parseToolResult(await this.caller.callTool(this.config.listTool, { limite: limit }));
    const list = this.config.listPath ? getByPath(raw, this.config.listPath) : raw;
    if (!Array.isArray(list)) {
      throw new Error('A ferramenta de listagem não devolveu uma lista.');
    }
    return list.map((record) => mapRecordToTicket(record, this.config.fields));
  }
}
