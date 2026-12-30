import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NormalizedIncident } from '../src/engine/sentryWebhook';
import { avisoDeIncidentes, configPonte, executarPonte } from './ponte-d1';

const inc = (n: number): NormalizedIncident => ({
  schema: 'hexaflow/incident/v1', source: 'sentry', sourceEventId: n.toString(16).padStart(32, '0'), issueId: 'i',
  title: `Erro ${n}`, level: 'error', occurredAt: '2026-12-07T10:00:00.000Z', stackFrames: [{ file: 'src/a.ts' }],
});

test('aviso resume os incidentes novos e limita a lista a cinco', () => {
  assert.equal(avisoDeIncidentes([]), undefined);
  assert.match(avisoDeIncidentes([inc(1)])!, /^1 incidente novo do Sentry\n- \[error\] Erro 1/);
  const muitos = avisoDeIncidentes([1, 2, 3, 4, 5, 6, 7].map(inc))!;
  assert.match(muitos, /^7 incidentes novos/);
  assert.match(muitos, /e mais 2/);
  assert.doesNotMatch(muitos, /Erro 6/);
});

test('ponte grava spool e fila, avisa uma vez e fica quieta na repetição', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ponte-'));
  const enviados: string[] = [];
  const deps = {
    ler: async () => [inc(1), inc(2)], spool: join(dir, 's.jsonl'), fila: join(dir, 'f.json'),
    canais: [{ nome: 'telegram', notificador: { enviar: async (m: string) => { enviados.push(m); } } }],
  };
  assert.deepEqual(await executarPonte(deps), { lidos: 2, novos: 2, falhas: [] });
  assert.deepEqual(await executarPonte(deps), { lidos: 2, novos: 0, falhas: [] });
  assert.equal(enviados.length, 1);
  assert.deepEqual(JSON.parse(await readFile(deps.fila, 'utf8')).pendentes[0].candidatePaths, ['src/a.ts']);
});

test('um canal fora do ar não impede o outro, e o aviso dele sai no ciclo seguinte', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ponte-'));
  let slackNoAr = false; const slack: string[] = []; const telegram: string[] = [];
  const deps = {
    ler: async () => [inc(1)], spool: join(dir, 's.jsonl'), fila: join(dir, 'f.json'),
    canais: [
      { nome: 'slack', notificador: { enviar: async (m: string) => { if (!slackNoAr) throw new Error('fora'); slack.push(m); } } },
      { nome: 'telegram', notificador: { enviar: async (m: string) => { telegram.push(m); } } },
    ],
  };
  assert.deepEqual((await executarPonte(deps)).falhas, ['slack: fora']);
  slackNoAr = true;
  assert.deepEqual((await executarPonte(deps)).falhas, []);
  assert.equal(slack.length, 1); assert.equal(telegram.length, 1);
});

test('configuração exige token próprio, conta e ID do banco', () => {
  const ok = { CLOUDFLARE_D1_READ_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'c', D1_DATABASE_ID: '11111111-2222-3333-4444-555555555555' };
  assert.deepEqual(configPonte(ok), { token: 't', accountId: 'c', databaseId: ok.D1_DATABASE_ID });
  for (const nome of Object.keys(ok)) assert.throws(() => configPonte({ ...ok, [nome]: '' }), new RegExp(nome));
  assert.throws(() => configPonte({ ...ok, D1_DATABASE_ID: '../outro' }), /D1_DATABASE_ID/);
});
