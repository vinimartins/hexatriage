import test from 'node:test';
import assert from 'node:assert/strict';
import { LeitorIncidentesD1 } from './leitorIncidentesD1';

const BANCO = '11111111-2222-3333-4444-555555555555';
const linha = (n: number, extra: Record<string, unknown> = {}) => ({
  cursor: n, source_event_id: n.toString(16).padStart(32, '0'), issue_id: `i${n}`, title: `Erro ${n}`,
  level: 'error', occurred_at: '2026-12-07T10:00:00.000Z', release: null, project_id: null,
  stack_frames: '[{"file":"src/a.ts","line":3}]', ...extra,
});
const resposta = (results: unknown[], status = 200) =>
  new Response(JSON.stringify({ success: true, result: [{ success: true, results }] }), { status });

test('lê por SELECT com cursor, pagina até a página incompleta e devolve o contrato da inbox', async () => {
  const corpos: Array<{ sql: string; params: unknown[] }> = [];
  const leitor = new LeitorIncidentesD1('token-secreto', 'conta', BANCO, async (url, init) => {
    assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/conta/d1/database/${BANCO}/query`);
    const corpo = JSON.parse(String(init.body)); corpos.push(corpo);
    return resposta(corpos.length === 1 ? [linha(1), linha(4)] : [linha(9)]);
  }, 2);
  const itens = await leitor.ler();
  assert.deepEqual(itens.map((i) => i.title), ['Erro 1', 'Erro 4', 'Erro 9']);
  assert.equal(itens[0].schema, 'hexaflow/incident/v1');
  assert.deepEqual(itens[0].stackFrames, [{ file: 'src/a.ts', line: 3 }]);
  assert.deepEqual(corpos.map((c) => c.params), [[0, 2], [4, 2]]);
  for (const c of corpos) {
    assert.match(c.sql, /^SELECT /);
    assert.doesNotMatch(c.sql, /INSERT|UPDATE|DELETE|DROP|;/i);
  }
});

test('recusa da API vira erro sem o token', async () => {
  const leitor = new LeitorIncidentesD1('token-secreto', 'c', BANCO, async () =>
    new Response(JSON.stringify({ success: false, errors: [{ message: 'negado token-secreto' }] }), { status: 403 }));
  await assert.rejects(() => leitor.ler(), (e: Error) => /HTTP 403/.test(e.message) && !e.message.includes('token-secreto'));
});

test('resposta sem linhas legíveis é erro, não fila vazia', async () => {
  const leitor = new LeitorIncidentesD1('t', 'c', BANCO, async () => new Response('{"success":true,"result":[]}'));
  await assert.rejects(() => leitor.ler(), /resposta inesperada/);
});

test('cursor que não avança interrompe em vez de repetir para sempre', async () => {
  const leitor = new LeitorIncidentesD1('t', 'c', BANCO, async () => resposta([linha(1)]), 1);
  await assert.rejects(() => leitor.ler(), /cursor/);
});
