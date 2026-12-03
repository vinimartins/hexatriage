import test from 'node:test';
import assert from 'node:assert/strict';
import { connectStdioToolCaller } from './stdioToolCaller';
import { McpTicketSource } from './mcpTicketSource';

// Integração real: sobe o conector de exemplo como processo filho e fala MCP por stdio.
const EXAMPLE_ARGS = [
  '--import',
  'tsx',
  'connectors/exemplo-json/server.ts',
  'connectors/exemplo-json/chamados.exemplo.json',
];

test('conector de exemplo responde por MCP stdio e o adaptador lê os chamados', async () => {
  const connection = await connectStdioToolCaller({ command: 'node', args: EXAMPLE_ARGS, timeoutMs: 20_000 });
  try {
    const source = new McpTicketSource(connection, {
      listTool: 'listar_chamados',
      getTool: 'ver_chamado',
      idArgument: 'id',
      listPath: 'chamados',
      fields: { id: 'id', title: 'titulo', description: 'descricao' },
    });

    const listed = await source.listTickets(5);
    assert.deepEqual(
      listed.map((t) => t.id),
      ['CH-001', 'CH-002']
    );

    const ticket = await source.fetchTicket('CH-002');
    assert.equal(ticket.title, 'Relatório mensal com totais duplicados');
    assert.match(ticket.description, /contar uma vez/);
  } finally {
    await connection.close();
  }
});

test('ferramenta de conector devolve erro quando o chamado não existe', async () => {
  const connection = await connectStdioToolCaller({ command: 'node', args: EXAMPLE_ARGS, timeoutMs: 20_000 });
  try {
    const source = new McpTicketSource(connection, {
      listTool: 'listar_chamados',
      getTool: 'ver_chamado',
      idArgument: 'id',
      fields: { id: 'id', title: 'titulo', description: 'descricao' },
    });
    await assert.rejects(source.fetchTicket('NAO-EXISTE'), /erro: Chamado NAO-EXISTE não encontrado/);
  } finally {
    await connection.close();
  }
});
