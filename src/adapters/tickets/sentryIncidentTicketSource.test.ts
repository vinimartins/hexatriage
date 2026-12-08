import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  caminhoDeFrame,
  candidatosDoIncidente,
  idDoChamado,
  incidenteParaChamado,
  lerIncidentes,
  parseIncidente,
  SentryIncidentTicketSource,
} from './sentryIncidentTicketSource';

const EVENT_ID = 'a'.repeat(32);

function incidente(overrides: Record<string, unknown> = {}) {
  return {
    schema: 'hexaflow/incident/v1',
    source: 'sentry',
    sourceEventId: EVENT_ID,
    issueId: '42',
    title: 'Erro ao salvar',
    level: 'error',
    occurredAt: '2026-12-07T10:00:00.000Z',
    stackFrames: [
      { file: 'src/cadastro.ts', function: 'salvar', line: 12, inApp: true },
      { file: 'src/db/pool.ts', function: 'query', line: 88, inApp: true },
    ],
    ...overrides,
  };
}

test('normaliza paths de webpack, file e absoluto com raiz conhecida', () => {
  assert.equal(caminhoDeFrame('webpack:///./src/a.ts'), 'src/a.ts');
  assert.equal(caminhoDeFrame('webpack:///src/a.ts'), 'src/a.ts');
  assert.equal(caminhoDeFrame('file:///app/src/a.ts'), 'src/a.ts');
  assert.equal(caminhoDeFrame('/home/app/src/a.ts'), 'src/a.ts');
  assert.equal(caminhoDeFrame('src\\a.ts'), 'src/a.ts');
  assert.equal(caminhoDeFrame('https://exemplo.test/src/a.ts?x=1'), 'src/a.ts');
});

test('recusa caminho inseguro, sem extensão de código ou de biblioteca', () => {
  assert.equal(caminhoDeFrame('src/../etc/passwd.ts'), undefined);
  assert.equal(caminhoDeFrame('/etc/passwd.ts'), undefined);
  assert.equal(caminhoDeFrame('node:internal/modules/run_main.ts'), undefined);
  assert.equal(caminhoDeFrame('node_modules/lib/a.ts'), undefined);
  assert.equal(caminhoDeFrame('src/leia-me.txt'), undefined);
  assert.equal(caminhoDeFrame(undefined), undefined);
});

test('candidatos são únicos, seguros e limitados a dez', () => {
  const frames = [
    { file: 'src/a.ts' },
    { file: 'src/a.ts' },
    { file: 'src/b.ts' },
    ...Array.from({ length: 12 }, (_, i) => ({ file: `src/f${i}.ts` })),
  ];
  const resultado = candidatosDoIncidente({ ...incidente(), stackFrames: frames });
  assert.equal(resultado.length, 10);
  assert.deepEqual(resultado.slice(0, 2), ['src/a.ts', 'src/b.ts']);
});

test('incidente vira chamado com id estável e descrição com frames', () => {
  const chamado = incidenteParaChamado(incidente());
  assert.equal(chamado.id, idDoChamado(EVENT_ID));
  assert.equal(chamado.title, 'Erro ao salvar');
  assert.match(chamado.description, /src\/cadastro\.ts:12 salvar/);
});

test('parseIncidente recusa registro fora do contrato', () => {
  assert.equal(parseIncidente('não é json'), undefined);
  assert.equal(parseIncidente(JSON.stringify(incidente({ schema: 'outro' }))), undefined);
  assert.equal(parseIncidente(JSON.stringify(incidente({ sourceEventId: 'curto' }))), undefined);
  assert.equal(parseIncidente(JSON.stringify(incidente({ occurredAt: 'ontem' }))), undefined);
});

test('fonte lê o spool e busca o chamado pelo id', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hexa-sentry-'));
  const spool = join(dir, 'incidents.jsonl');
  await writeFile(spool, `${JSON.stringify(incidente())}\n`, 'utf8');
  try {
    const fonte = new SentryIncidentTicketSource(spool);
    const chamado = await fonte.fetchTicket(`sentry:${EVENT_ID}`);
    assert.equal(chamado.title, 'Erro ao salvar');
    await assert.rejects(fonte.fetchTicket('sentry:inexistente'), /não encontrado/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('spool com registro inválido interrompe a leitura', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hexa-sentry-'));
  const spool = join(dir, 'incidents.jsonl');
  await writeFile(spool, '{"schema":"outro"}\n', 'utf8');
  try {
    await assert.rejects(lerIncidentes(spool), /inválido/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
