import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EstadoArquivo } from './estadoArquivo';

test('chave herdada do protótipo não conta como já vista', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'estado-'));
  const estado = new EstadoArquivo(join(dir, 'estado.json'));
  for (const chave of ['constructor', 'toString', '__proto__']) assert.equal(await estado.jaVisto(chave), false, chave);
});

test('registro poda chaves mais antigas que a retenção; recentes ficam', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'estado-'));
  const caminho = join(dir, 'estado.json');
  const estado = new EstadoArquivo(caminho, 30);
  await estado.registrar('antiga', '2026-10-01T00:00:00.000Z');
  await estado.registrar('recente', '2026-12-10T00:00:00.000Z');
  await estado.registrar('nova', '2026-12-23T00:00:00.000Z');
  const salvo = JSON.parse(await readFile(caminho, 'utf8')) as Record<string, string>;
  assert.deepEqual(Object.keys(salvo).sort(), ['nova', 'recente']);
  const relido = new EstadoArquivo(caminho, 30);
  assert.equal(await relido.jaVisto('antiga'), false);
  assert.equal(await relido.jaVisto('recente'), true);
});
