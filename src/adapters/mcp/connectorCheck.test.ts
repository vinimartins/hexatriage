import test from 'node:test';
import assert from 'node:assert/strict';
import { runConnectorCheck, validateConnectorConfig } from './connectorCheck';
import { McpTicketSourceConfig, ToolCaller } from './mcpTicketSource';

const MCP: McpTicketSourceConfig = {
  listTool: 'listar',
  getTool: 'ver',
  listPath: 'itens',
  fields: { id: 'id', title: 'titulo', description: 'descricao' },
};

test('validateConnectorConfig aceita configuração completa e aponta o que falta', () => {
  assert.deepEqual(validateConnectorConfig({ connector: { command: 'node' }, mcp: MCP }), []);
  const problems = validateConnectorConfig({ connector: {}, mcp: { fields: {} } });
  assert.ok(problems.some((p) => p.includes('connector.command')));
  assert.ok(problems.some((p) => p.includes('listTool')));
  assert.ok(problems.some((p) => p.includes('mcp.fields')));
  assert.deepEqual(validateConnectorConfig(null), ['A configuração deve ser um objeto JSON.']);
});

test('runConnectorCheck passa quando lista e busca funcionam', async () => {
  const caller: ToolCaller = {
    async callTool(name) {
      if (name === 'listar') {
        return { structuredContent: { itens: [{ id: 'X', titulo: 'Título X', descricao: 'Desc' }] } };
      }
      return { structuredContent: { id: 'X', titulo: 'Título X', descricao: 'Desc' } };
    },
  };
  const report = await runConnectorCheck(caller, MCP);
  assert.equal(report.ok, true);
  assert.equal(report.sample?.id, 'X');
  assert.deepEqual(
    report.steps.map((s) => s.name),
    ['listar', 'buscar']
  );
});

test('runConnectorCheck reporta falha de mapeamento no passo de listagem', async () => {
  const caller: ToolCaller = {
    async callTool() {
      return { structuredContent: { itens: [{ outro: 1 }] } };
    },
  };
  const report = await runConnectorCheck(caller, MCP);
  assert.equal(report.ok, false);
  assert.equal(report.steps[0].name, 'listar');
  assert.match(report.steps[0].detail, /identificador "id"/);
});

test('runConnectorCheck considera lista vazia um sucesso sem amostra', async () => {
  const caller: ToolCaller = {
    async callTool() {
      return { structuredContent: { itens: [] } };
    },
  };
  const report = await runConnectorCheck(caller, MCP);
  assert.equal(report.ok, true);
  assert.equal(report.sample, undefined);
});
