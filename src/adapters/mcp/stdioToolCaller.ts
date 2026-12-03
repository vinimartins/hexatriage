// Cliente MCP real: inicia um servidor MCP como processo filho e chama suas ferramentas via stdio.
// Usa o SDK oficial (@modelcontextprotocol/sdk). Só este arquivo conhece o transporte.

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { ToolCaller } from './mcpTicketSource';

export interface StdioConnectorOptions {
  command: string;
  args?: string[];
  /** Variáveis de ambiente extras para o processo do conector. Não são registradas em log. */
  env?: Record<string, string>;
  /** Tempo máximo para cada chamada, em milissegundos. */
  timeoutMs?: number;
}

export interface ConnectedToolCaller extends ToolCaller {
  close(): Promise<void>;
}

export async function connectStdioToolCaller(options: StdioConnectorOptions): Promise<ConnectedToolCaller> {
  const transport = new StdioClientTransport({
    command: options.command,
    args: options.args ?? [],
    env: { ...inheritedEnv(), ...(options.env ?? {}) },
    stderr: 'ignore',
  });
  const client = new Client({ name: 'hexatriage', version: '0.1.0' });
  await client.connect(transport);

  const timeout = options.timeoutMs ?? 15_000;
  return {
    async callTool(name, args) {
      return client.callTool({ name, arguments: args }, undefined, { timeout });
    },
    async close() {
      await client.close();
    },
  };
}

/** Apenas o mínimo do ambiente para o processo do conector rodar (PATH e HOME). Segredos do HexaTriage não são repassados. */
function inheritedEnv(): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const key of ['PATH', 'HOME', 'LANG']) {
    const value = process.env[key];
    if (value !== undefined) picked[key] = value;
  }
  return picked;
}
