import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NormalizedIncident } from '../../engine/sentryWebhook';
import { anexarAoSpool } from './spoolIncidentes';
import { lerIncidentes } from './sentryIncidentTicketSource';

const inc = (c: string): NormalizedIncident => ({
  schema: 'hexaflow/incident/v1', source: 'sentry', sourceEventId: c.repeat(32), issueId: 'i', title: `Erro ${c}`,
  level: 'error', occurredAt: '2026-12-07T10:00:00.000Z', stackFrames: [],
});
const novo = async () => join(await mkdtemp(join(tmpdir(), 'ponte-')), 'spool.jsonl');

test('cria o spool com 600 e a segunda passada não duplica', async () => {
  const spool = await novo();
  assert.equal((await anexarAoSpool(spool, [inc('a'), inc('b'), inc('a')])).length, 2);
  assert.equal((await stat(spool)).mode & 0o777, 0o600);
  const antes = await readFile(spool, 'utf8');
  assert.deepEqual(await anexarAoSpool(spool, [inc('a'), inc('b')]), []);
  assert.equal(await readFile(spool, 'utf8'), antes);
});

test('só anexa: o que já estava no spool continua igual', async () => {
  const spool = await novo();
  await anexarAoSpool(spool, [inc('a')]);
  const antes = await readFile(spool, 'utf8');
  assert.deepEqual((await anexarAoSpool(spool, [inc('a'), inc('c')])).map((i) => i.title), ['Erro c']);
  assert.ok((await readFile(spool, 'utf8')).startsWith(antes));
  assert.equal((await lerIncidentes(spool)).length, 2);
});

test('spool sem quebra de linha final não emenda dois registros', async () => {
  const spool = await novo();
  await writeFile(spool, JSON.stringify(inc('a')));
  await anexarAoSpool(spool, [inc('b')]);
  assert.equal((await lerIncidentes(spool)).length, 2);
});

test('spool corrompido ou incidente fora do contrato para sem gravar', async () => {
  const spool = await novo();
  await writeFile(spool, 'lixo\n');
  await assert.rejects(() => anexarAoSpool(spool, [inc('a')]), /inválido/);
  assert.equal(await readFile(spool, 'utf8'), 'lixo\n');
  const outro = await novo();
  await assert.rejects(() => anexarAoSpool(outro, [inc('a'), { ...inc('b'), sourceEventId: 'curto' }]), /contrato/);
  await assert.rejects(() => stat(outro), /ENOENT/);
});
