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

test('config da medição de cota: token e conta obrigatórios, limite padrão do plano Free', async () => {
  const { configCota } = await import('./args');
  assert.throws(() => configCota({}), /CLOUDFLARE_WORKERS_API_TOKEN/);
  assert.throws(() => configCota({ CLOUDFLARE_WORKERS_API_TOKEN: 't' }), /CLOUDFLARE_ACCOUNT_ID/);
  assert.deepEqual(configCota({ CLOUDFLARE_WORKERS_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'c' }), { token: 't', accountId: 'c', limite: 100_000 });
  assert.equal(configCota({ CLOUDFLARE_WORKERS_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'c', CLOUDFLARE_LIMITE_DIARIO: '10000000' }).limite, 10_000_000);
});

test('config do Telegram: opcional; meia configuração é erro', async () => {
  const { configTelegram } = await import('./args');
  assert.equal(configTelegram({}), undefined);
  assert.deepEqual(configTelegram({ TELEGRAM_BOT_TOKEN: 'b', TELEGRAM_CHAT_ID: 'c' }), { token: 'b', chatId: 'c' });
  assert.throws(() => configTelegram({ TELEGRAM_BOT_TOKEN: 'b' }), /TELEGRAM_CHAT_ID/);
  assert.throws(() => configTelegram({ TELEGRAM_CHAT_ID: 'c' }), /TELEGRAM_BOT_TOKEN/);
});
