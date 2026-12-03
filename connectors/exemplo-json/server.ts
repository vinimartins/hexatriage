// Conector MCP de referência do HexaTriage.
// Lê chamados de um arquivo JSON local e expõe duas ferramentas somente leitura:
//   - listar_chamados({ limite? })  → lista de chamados
//   - ver_chamado({ id })           → um chamado
//
// Uso: npx tsx connectors/exemplo-json/server.ts caminho/para/chamados.json
// Copie esta pasta como ponto de partida para conectar outro sistema: troque a leitura do arquivo
// pela chamada à API do seu sistema e mantenha os nomes e formatos das ferramentas.

import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const LIMITE_MAXIMO = 50;

interface Chamado {
  id: string;
  titulo: string;
  descricao: string;
}

const caminho = process.argv[2];
if (!caminho) {
  console.error('Uso: server.ts <caminho/para/chamados.json>');
  process.exit(1);
}

const chamados: Chamado[] = JSON.parse(readFileSync(caminho, 'utf8'));

const server = new McpServer({ name: 'hexatriage-exemplo-json', version: '0.1.0' });

server.registerTool(
  'listar_chamados',
  {
    description: 'Lista chamados abertos para triagem.',
    // Limite máximo explícito: entrada vinda do cliente nunca é ilimitada.
    inputSchema: { limite: z.number().int().min(1).max(LIMITE_MAXIMO).optional() },
  },
  async ({ limite }) => {
    const lista = chamados.slice(0, limite ?? 10);
    return { content: [{ type: 'text', text: JSON.stringify({ chamados: lista }) }] };
  }
);

server.registerTool(
  'ver_chamado',
  {
    description: 'Devolve um chamado pelo identificador.',
    inputSchema: { id: z.string().min(1).max(200) },
  },
  async ({ id }) => {
    const chamado = chamados.find((item) => item.id === id);
    if (!chamado) {
      return { isError: true, content: [{ type: 'text', text: `Chamado ${id} não encontrado.` }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(chamado) }] };
  }
);

await server.connect(new StdioServerTransport());
