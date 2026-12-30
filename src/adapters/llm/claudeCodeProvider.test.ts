import assert from 'node:assert/strict';
import test from 'node:test';
import { ModelBudget } from './budget';
import { ClaudeCodeModel, type ExecutarClaude } from './claudeCodeProvider';
import { selectionFromEnv } from './modelFactory';

function modelo(saida: string, codigo = 0, budget?: ModelBudget) {
  const chamadas: Array<Parameters<ExecutarClaude>> = [];
  const instancia = new ClaudeCodeModel({
    model: 'sonnet',
    env: { HOME: '/h', PATH: '/p', ANTHROPIC_API_KEY: 'chave', GITHUB_TOKEN: 'token' },
    budget,
    executar: async (...args) => {
      chamadas.push(args);
      return { codigo, saida };
    },
  });
  return { instancia, chamadas };
}

test('roda sem ferramentas e sem MCP, com o prompt no stdin e sem segredos no ambiente', async () => {
  const { instancia, chamadas } = modelo('{"result":"ok","usage":{"input_tokens":2,"cache_read_input_tokens":3,"output_tokens":4}}');
  assert.equal(await instancia.complete('papel', 'dados do chamado'), 'ok');
  const [args, entrada, { env }] = chamadas[0];
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.ok(args.includes('--strict-mcp-config'));
  assert.ok(!args.includes('dados do chamado'));
  assert.equal(entrada, 'dados do chamado');
  assert.deepEqual(env, { HOME: '/h', PATH: '/p' });
});

test('conta o cache no orçamento e bloqueia a chamada seguinte', async () => {
  const budget = new ModelBudget({ maxCalls: 1, maxTotalTokens: 100 });
  const { instancia, chamadas } = modelo('{"result":"ok","usage":{"input_tokens":2,"cache_read_input_tokens":3,"output_tokens":4}}', 0, budget);
  await instancia.complete('s', 'u');
  assert.equal(budget.snapshot().tokens, 9);
  await assert.rejects(instancia.complete('s', 'u'), /Orçamento/);
  assert.equal(chamadas.length, 1);
});

test('recusa do Claude Code vira erro sem ecoar o texto recebido', async () => {
  const { instancia } = modelo('{"is_error":true,"api_error_status":429,"result":"trecho sigiloso"}', 1);
  await assert.rejects(instancia.complete('s', 'u'), (e: Error) => /HTTP 429/.test(e.message) && !/sigiloso/.test(e.message));
  await assert.rejects(modelo('trecho sigiloso').instancia.complete('s', 'u'), (e: Error) => !/sigiloso/.test(e.message));
});

test('provedor pode ser escolhido pelo ambiente', () => {
  assert.equal(selectionFromEnv({ HEXATRIAGE_PROVIDER: 'claude-code', HEXATRIAGE_MODEL: 'sonnet' }).provider, 'claude-code');
});
