import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { entregarCheckpoint, NotificadorTelegram } from './notificadorTelegram';

const ok = () => new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });

test('envia ao chat pelo sendMessage, com cabeçalho do HexaTriage e sem prévia de link', async () => {
  const chamadas: Array<{ url: string; corpo: Record<string, unknown> }> = [];
  const n = new NotificadorTelegram('123:abc', '-100', async (url, init) => {
    chamadas.push({ url, corpo: JSON.parse(String(init.body)) });
    return ok();
  });
  await n.enviar('CRITICO: cota excedida');
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://api.telegram.org/bot123:abc/sendMessage');
  assert.equal(chamadas[0].corpo.chat_id, '-100');
  assert.match(String(chamadas[0].corpo.text), /^HexaTriage · alerta\n/);
  assert.match(String(chamadas[0].corpo.text), /CRITICO: cota excedida/);
  assert.equal(chamadas[0].corpo.disable_web_page_preview, true);
});

test('texto longo é cortado no limite do Telegram (4096)', async () => {
  let texto = '';
  const n = new NotificadorTelegram('t', 'c', async (_url, init) => { texto = JSON.parse(String(init.body)).text; return ok(); });
  await n.enviar('x'.repeat(10_000));
  assert.equal(texto.length, 4096);
});

test('recusa do Telegram vira erro sem o token do bot', async () => {
  const n = new NotificadorTelegram('999999:segredo-do-bot', 'c', async () =>
    new Response(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' }), { status: 401 }));
  await assert.rejects(() => n.enviar('m'), (e: Error) => /HTTP 401/.test(e.message) && /Unauthorized/.test(e.message) && !e.message.includes('segredo-do-bot'));
});

test('entrega: sem checkpoint e sem pendente não envia nada', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'tg-'));
  let envios = 0;
  const r = await entregarCheckpoint({ enviar: async () => { envios++; } }, undefined, join(dir, 'pendente.txt'));
  assert.deepEqual(r, { enviado: false, pendente: false });
  assert.equal(envios, 0);
});

test('entrega falha: guarda pendente (600); próximo ciclo reenvia junto e limpa', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'tg-'));
  const pendente = join(dir, 'pendente.txt');
  const falha = await entregarCheckpoint({ enviar: async () => { throw new Error('rede fora'); } }, 'CRITICO: A', pendente);
  assert.equal(falha.enviado, false);
  assert.equal(falha.pendente, true);
  assert.match(falha.erro ?? '', /rede fora/);
  assert.equal(await readFile(pendente, 'utf8'), 'CRITICO: A');
  assert.equal((await stat(pendente)).mode & 0o777, 0o600);

  const enviados: string[] = [];
  const ok2 = await entregarCheckpoint({ enviar: async (m) => { enviados.push(m); } }, 'AVISO: B', pendente);
  assert.deepEqual(ok2, { enviado: true, pendente: false });
  assert.deepEqual(enviados, ['CRITICO: A\nAVISO: B']);
  await assert.rejects(() => stat(pendente));
});

test('entrega: pendente antigo é reenviado mesmo em ciclo sem checkpoint novo', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'tg-'));
  const pendente = join(dir, 'pendente.txt');
  await writeFile(pendente, 'CRITICO: antigo');
  const enviados: string[] = [];
  const r = await entregarCheckpoint({ enviar: async (m) => { enviados.push(m); } }, undefined, pendente);
  assert.equal(r.enviado, true);
  assert.deepEqual(enviados, ['CRITICO: antigo']);
});
