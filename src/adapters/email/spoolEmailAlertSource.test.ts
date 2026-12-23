import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SpoolEmailAlertSource } from './spoolEmailAlertSource';

const linha = (assunto: string) => JSON.stringify({
  remetente: 'noreply@notify.cloudflare.com', assunto,
  corpoTexto: 'Workers limite', recebidoEm: '2026-12-22T21:21:56-03:00',
}) + '\n';

test('cursor: sem confirmar relê; confirmado, ciclo sem novidade retorna vazio', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'spool-'));
  const spool = join(dir, 'spool.jsonl');
  await writeFile(spool, linha('a') + linha('b'));
  const fonte = new SpoolEmailAlertSource(spool);
  assert.equal((await fonte.buscarNovos()).length, 2);
  assert.equal((await fonte.buscarNovos()).length, 2); // falha não perde alerta
  await fonte.confirmar();
  assert.equal((await new SpoolEmailAlertSource(spool).buscarNovos()).length, 0);
  await appendFile(spool, linha('c'));
  const novos = await new SpoolEmailAlertSource(spool).buscarNovos();
  assert.deepEqual(novos.map((e) => e.assunto), ['c']); // só a linha nova
});

test('cursor: linha incompleta espera o restante; spool truncado relê do início', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'spool-'));
  const spool = join(dir, 'spool.jsonl');
  await writeFile(spool, linha('a') + '{"remetente":"x"');
  const fonte = new SpoolEmailAlertSource(spool);
  assert.equal((await fonte.buscarNovos()).length, 1);
  await fonte.confirmar();
  await writeFile(spool, linha('z')); // truncado/rotação: menor que o cursor
  const novos = await new SpoolEmailAlertSource(spool).buscarNovos();
  assert.deepEqual(novos.map((e) => e.assunto), ['z']);
});

test('cursor: acima do máximo por ciclo, o excedente fica para o próximo ciclo (nada se perde)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'spool-'));
  const spool = join(dir, 'spool.jsonl');
  await writeFile(spool, linha('a') + linha('b') + linha('c'));
  const fonte = new SpoolEmailAlertSource(spool, `${spool}.cursor`, 2);
  assert.deepEqual((await fonte.buscarNovos()).map((e) => e.assunto), ['a', 'b']);
  await fonte.confirmar();
  const resto = new SpoolEmailAlertSource(spool, `${spool}.cursor`, 2);
  assert.deepEqual((await resto.buscarNovos()).map((e) => e.assunto), ['c']);
  await resto.confirmar();
  assert.equal((await new SpoolEmailAlertSource(spool, `${spool}.cursor`, 2).buscarNovos()).length, 0);
});

test('cursor: linhas inválidas contam no máximo e o cursor passa por elas', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'spool-'));
  const spool = join(dir, 'spool.jsonl');
  await writeFile(spool, 'lixo\n' + linha('a') + linha('b'));
  const fonte = new SpoolEmailAlertSource(spool, `${spool}.cursor`, 2);
  assert.deepEqual((await fonte.buscarNovos()).map((e) => e.assunto), ['a']);
  await fonte.confirmar();
  assert.deepEqual((await new SpoolEmailAlertSource(spool, `${spool}.cursor`, 2).buscarNovos()).map((e) => e.assunto), ['b']);
});

test('spool repassa o Authentication-Results quando o conector o entrega', async () => {
  const { parseEmailDeAlerta } = await import('./spoolEmailAlertSource');
  const base = { remetente: 'noreply@notify.cloudflare.com', assunto: 'a', corpoTexto: 'b', recebidoEm: '2026-12-22T21:21:56Z' };
  assert.equal(parseEmailDeAlerta(JSON.stringify({ ...base, autenticacao: 'dkim=pass' }))?.autenticacao, 'dkim=pass');
  assert.equal(parseEmailDeAlerta(JSON.stringify(base))?.autenticacao, undefined);
});
