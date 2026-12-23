import test from 'node:test';
import assert from 'node:assert/strict';
import { lerArgumento } from './args';

test('argumento presente devolve o valor; ausente devolve undefined', () => {
  assert.equal(lerArgumento(['--repo', 'a/b'], '--repo'), 'a/b');
  assert.equal(lerArgumento(['--spool', 'x'], '--repo'), undefined);
});

test('argumento sem valor (último ou seguido de outra opção) falha com mensagem clara', () => {
  assert.throws(() => lerArgumento(['--spool', 'x', '--repo'], '--repo'), /--repo precisa de um valor/);
  assert.throws(() => lerArgumento(['--medicao', '--coletar'], '--medicao'), /--medicao precisa de um valor/);
});

test('config do Graph: client id obrigatório, tenant e caminho do token com padrão fora do repositório', async () => {
  const { configGraph } = await import('./args');
  assert.throws(() => configGraph([], {}), /GRAPH_CLIENT_ID/);
  const padrao = configGraph([], { GRAPH_CLIENT_ID: 'c', HOME: '/home/u' });
  assert.deepEqual(padrao, { clientId: 'c', tenant: 'common', caminhoToken: '/home/u/.config/hexatriage/graph-token.json' });
  const custom = configGraph(['--graph-token', '/seguro/t.json'], { GRAPH_CLIENT_ID: 'c', GRAPH_TENANT: 'consumers', HOME: '/home/u' });
  assert.deepEqual(custom, { clientId: 'c', tenant: 'consumers', caminhoToken: '/seguro/t.json' });
});
