import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getByPath,
  mapRecordToTicket,
  McpTicketSource,
  McpTicketSourceConfig,
  parseToolResult,
  ToolCaller,
} from './mcpTicketSource';

const CONFIG: McpTicketSourceConfig = {
  listTool: 'listar',
  getTool: 'ver',
  idArgument: 'codigo',
  listPath: 'itens',
  fields: { id: 'codigo', title: 'resumo', description: 'detalhe.texto' },
};

test('getByPath lê caminhos aninhados e devolve undefined quando algum nível falta', () => {
  assert.equal(getByPath({ a: { b: { c: 3 } } }, 'a.b.c'), 3);
  assert.equal(getByPath({ a: null }, 'a.b'), undefined);
  assert.equal(getByPath({}, 'x.y'), undefined);
});

test('parseToolResult prefere structuredContent e aceita JSON em bloco de texto', () => {
  assert.deepEqual(parseToolResult({ structuredContent: { ok: true } }), { ok: true });
  assert.deepEqual(parseToolResult({ content: [{ type: 'text', text: '{"n":1}' }] }), { n: 1 });
});

test('parseToolResult rejeita erro da ferramenta, texto que não é JSON e resposta vazia', () => {
  assert.throws(
    () => parseToolResult({ isError: true, content: [{ type: 'text', text: 'não encontrado' }] }),
    /erro: não encontrado/
  );
  assert.throws(() => parseToolResult({ content: [{ type: 'text', text: 'oi' }] }), /não é JSON/);
  assert.throws(() => parseToolResult({ content: [] }), /sem conteúdo/);
});

test('mapRecordToTicket usa o título como descrição quando o campo falta', () => {
  const ticket = mapRecordToTicket({ codigo: 7, resumo: 'Título' }, CONFIG.fields);
  assert.deepEqual(ticket, { id: '7', title: 'Título', description: 'Título' });
});

test('mapRecordToTicket aponta o campo ausente ao reclamar', () => {
  assert.throws(() => mapRecordToTicket({ resumo: 'x' }, CONFIG.fields), /identificador "codigo"/);
  assert.throws(() => mapRecordToTicket({ codigo: 1, resumo: '  ' }, CONFIG.fields), /título "resumo"/);
});

test('fetchTicket envia o identificador no argumento configurado e mapeia o resultado', async () => {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const caller: ToolCaller = {
    async callTool(name, args) {
      calls.push({ name, args });
      return { structuredContent: { codigo: 'A1', resumo: 'Resumo', detalhe: { texto: 'Detalhe' } } };
    },
  };
  const ticket = await new McpTicketSource(caller, CONFIG).fetchTicket('A1');
  assert.deepEqual(calls, [{ name: 'ver', args: { codigo: 'A1' } }]);
  assert.deepEqual(ticket, { id: 'A1', title: 'Resumo', description: 'Detalhe' });
});

test('listTickets percorre listPath e limita a quantidade pedida', async () => {
  let received: Record<string, unknown> = {};
  const caller: ToolCaller = {
    async callTool(_name, args) {
      received = args;
      return { structuredContent: { itens: [{ codigo: 1, resumo: 'Um' }, { codigo: 2, resumo: 'Dois' }] } };
    },
  };
  const tickets = await new McpTicketSource(caller, CONFIG).listTickets(2);
  assert.deepEqual(received, { limite: 2 });
  assert.deepEqual(
    tickets.map((t) => t.id),
    ['1', '2']
  );
});

test('listTickets falha com mensagem clara quando a resposta não é uma lista', async () => {
  const caller: ToolCaller = {
    async callTool() {
      return { structuredContent: { itens: 'nada' } };
    },
  };
  await assert.rejects(new McpTicketSource(caller, CONFIG).listTickets(), /não devolveu uma lista/);
});
