import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lerFilaExistente, mesclarFila } from './fila-do-sentry';
import type { IncidenteDaInbox } from '../src/adapters/tickets/sentryIncidentTicketSource';

const ID_A = 'a'.repeat(32);
const ID_B = 'b'.repeat(32);

function incidente(sourceEventId: string, arquivo: string): IncidenteDaInbox {
  return {
    sourceEventId,
    title: 'Erro',
    level: 'error',
    occurredAt: '2026-12-07T10:00:00.000Z',
    stackFrames: [{ file: arquivo }],
  };
}

test('incidentes novos entram na fila com caminhos candidatos', () => {
  const { fila, adicionados } = mesclarFila([], [incidente(ID_A, 'src/a.ts')]);
  assert.equal(adicionados, 1);
  assert.deepEqual(fila.pendentes, [{ ticketId: `sentry:${ID_A}`, candidatePaths: ['src/a.ts'] }]);
});

test('itens existentes são preservados e ids repetidos não duplicam', () => {
  const existente = [{ ticketId: 'manual-1', candidatePaths: ['src/manual.ts'] }];
  const { fila, adicionados } = mesclarFila(existente, [
    incidente(ID_A, 'src/a.ts'),
    incidente(ID_A, 'src/a.ts'),
    incidente(ID_B, 'src/b.ts'),
  ]);
  assert.equal(adicionados, 2);
  assert.deepEqual(
    fila.pendentes.map((item) => item.ticketId),
    ['manual-1', `sentry:${ID_A}`, `sentry:${ID_B}`]
  );
});

test('incidente sem caminho seguro entra com lista vazia para escalar depois', () => {
  const { fila } = mesclarFila([], [incidente(ID_A, 'node:internal/run.ts')]);
  assert.deepEqual(fila.pendentes[0].candidatePaths, []);
});

test('fila existente ausente vira lista vazia', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hexa-fila-'));
  try {
    assert.deepEqual(await lerFilaExistente(join(dir, 'nao-existe.json')), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('fila existente inválida é recusada', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hexa-fila-'));
  const arquivo = join(dir, 'fila.json');
  try {
    await writeFile(arquivo, '{"itens":[]}\n', 'utf8');
    await assert.rejects(lerFilaExistente(arquivo), /inválida/);
    await writeFile(arquivo, '{"pendentes":[{"candidatePaths":[]}]}\n', 'utf8');
    await assert.rejects(lerFilaExistente(arquivo), /inválida/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
