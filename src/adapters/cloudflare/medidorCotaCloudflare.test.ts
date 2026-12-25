import test from 'node:test';
import assert from 'node:assert/strict';
import { MedidorCotaCloudflare, resumirConsumo } from './medidorCotaCloudflare';

const AGORA = () => new Date('2026-12-23T14:30:00Z');
const resposta = (w: Array<[string, number]>, p: Array<[string, number]> = []) => new Response(JSON.stringify({
  data: { viewer: { accounts: [{
    w: w.map(([scriptName, requests]) => ({ sum: { requests }, dimensions: { scriptName } })),
    p: p.map(([scriptName, requests]) => ({ sum: { requests }, dimensions: { scriptName } })),
  }] } },
}), { status: 200 });

test('soma Workers + Pages Functions por script, ordenado do maior para o menor', () => {
  const r = resumirConsumo({
    w: [{ sum: { requests: 10 }, dimensions: { scriptName: 'a' } }, { sum: { requests: 5 }, dimensions: { scriptName: 'a' } }],
    p: [{ sum: { requests: 30 }, dimensions: { scriptName: 'site' } }],
  });
  assert.equal(r.total, 45);
  assert.deepEqual(r.maiores, [{ chave: 'pages:site', requisicoes: 30 }, { chave: 'worker:a', requisicoes: 15 }]);
});

test('uma consulta GraphQL por ciclo, do 00:00 UTC até agora, servindo fonte e medidor', async () => {
  const chamadas: Array<{ url: string; corpo: { variables: Record<string, string> }; auth?: string }> = [];
  const medidor = new MedidorCotaCloudflare('tok', 'conta-1', async (url, init) => {
    chamadas.push({ url, corpo: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).Authorization });
    return resposta([['api-gateway', 70_000]], [['site', 12_000]]);
  }, { agora: AGORA });
  const alertas = await medidor.buscarAlertas();
  const texto = await medidor.medir();
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://api.cloudflare.com/client/v4/graphql');
  assert.equal(chamadas[0].auth, 'Bearer tok');
  assert.deepEqual(chamadas[0].corpo.variables, { a: 'conta-1', s: '2026-12-23T00:00:00.000Z', e: '2026-12-23T14:30:00.000Z' });
  assert.equal(alertas.length, 1);
  assert.equal(alertas[0].chaveDedupe, 'cloudflare:workers-cota-diaria:75%:2026-12-23');
  assert.match(texto, /82\.000 de 100\.000 \(82\.0%\)/);
  assert.match(texto, /worker:api-gateway: 70\.000/);
});

test('consumo baixo: nenhum alerta, mas a medição fica disponível', async () => {
  const medidor = new MedidorCotaCloudflare('tok', 'c', async () => resposta([['api', 1_234]]), { agora: AGORA });
  assert.deepEqual(await medidor.buscarAlertas(), []);
  assert.match(await medidor.medir(), /1\.234 de 100\.000/);
});

test('erro da API é parada dura, sem retry e sem vazar o token', async () => {
  let chamadas = 0;
  const medidor = new MedidorCotaCloudflare('segredo-abc', 'c', async () => {
    chamadas++;
    return new Response(JSON.stringify({ errors: [{ message: 'not authorized' }] }), { status: 403 });
  }, { agora: AGORA });
  await assert.rejects(() => medidor.buscarAlertas(), (e: Error) => /HTTP 403/.test(e.message) && /not authorized/.test(e.message) && !e.message.includes('segredo-abc'));
  await assert.rejects(() => medidor.medir());
  assert.equal(chamadas, 1);
});

test('GraphQL com errors e status 200 também falha', async () => {
  const medidor = new MedidorCotaCloudflare('t', 'c', async () => new Response(JSON.stringify({ errors: [{ message: 'quota de analytics' }] }), { status: 200 }), { agora: AGORA });
  await assert.rejects(() => medidor.buscarAlertas(), /quota de analytics/);
});

test('regressão: resposta sem a conta é erro, não consumo zero', async () => {
  const medidor = new MedidorCotaCloudflare('t', 'c', async () => new Response(JSON.stringify({ data: { viewer: { accounts: [] } } }), { status: 200 }), { agora: AGORA });
  await assert.rejects(() => medidor.buscarAlertas(), /conta não encontrada/);
});
