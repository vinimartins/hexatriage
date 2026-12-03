import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapSmithMissionToTicket,
  smithStageToTier,
  SmithMissionRecord,
  SmithMissionSource,
} from './smithMissionSource';

// Registro sintético, com o mesmo formato de `ver_missao`. Sem conteúdo real de nenhum projeto.
const SAMPLE: SmithMissionRecord = {
  id: '00000000-0000-4000-8000-000000000001',
  idCurto: '00000000',
  status: 'waiting_human',
  titulo: 'Exemplo: corrigir validação de formulário',
  objetivo: 'Corrigir a validação de CPF no formulário de exemplo, com teste de regressão.',
  modo: 'executar',
  kind: 'change_request',
  priority: 'P1',
  itilStage: 'n1_triage',
  dueAt: '2026-12-04T13:00:00.000+00:00',
  issue: 1,
  url: 'https://github.com/example/repo/issues/1',
};

test('missão vira chamado com título, objetivo, prioridade, prazo e Issue na descrição', () => {
  const ticket = mapSmithMissionToTicket(SAMPLE);
  assert.equal(ticket.id, SAMPLE.id);
  assert.equal(ticket.title, SAMPLE.titulo);
  assert.match(ticket.description, /validação de CPF/);
  assert.match(ticket.description, /Prioridade: P1/);
  assert.match(ticket.description, /Prazo: 2026-12-04/);
  assert.match(ticket.description, /Issue: https:\/\/github\.com\/example\/repo\/issues\/1/);
});

test('sem objetivo, usa o título como descrição', () => {
  const ticket = mapSmithMissionToTicket({ ...SAMPLE, objetivo: undefined, url: undefined });
  assert.equal(ticket.description.split('\n')[0], SAMPLE.titulo);
  assert.doesNotMatch(ticket.description, /Issue:/);
});

test('missão sem id ou título é rejeitada', () => {
  assert.throws(() => mapSmithMissionToTicket({ ...SAMPLE, titulo: '' }), /id e titulo/);
  assert.throws(() => mapSmithMissionToTicket({ ...SAMPLE, id: '' }), /id e titulo/);
});

test('etapas ITIL do SMITH mapeiam para os níveis da triagem; desconhecidas viram null', () => {
  assert.equal(smithStageToTier('n1_triage'), 'N1');
  assert.equal(smithStageToTier('n3_sandbox'), 'N3');
  assert.equal(smithStageToTier('etapa_nova'), null);
  assert.equal(smithStageToTier(undefined), null);
});

test('SmithMissionSource busca a missão pelo cliente injetado e devolve o chamado', async () => {
  const requested: string[] = [];
  const source = new SmithMissionSource({
    async getMission(id) {
      requested.push(id);
      return SAMPLE;
    },
  });
  const ticket = await source.fetchTicket(SAMPLE.id);
  assert.deepEqual(requested, [SAMPLE.id]);
  assert.equal(ticket.title, SAMPLE.titulo);
});
