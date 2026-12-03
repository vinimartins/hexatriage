import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_TRIAGE_STATE,
  ITIL_STAGES,
  MAX_TRIAGE_FAILURES,
  transitionTriage,
  TriageState,
} from './itilTriage';

test('sucesso em todas as etapas leva de N1 até PR pronto para revisão humana', () => {
  let state: TriageState = INITIAL_TRIAGE_STATE;
  state = transitionTriage(state, 'passed');
  assert.equal(state.tier, 'N2');
  state = transitionTriage(state, 'passed');
  assert.equal(state.tier, 'N3');
  state = transitionTriage(state, 'passed');
  assert.deepEqual(state, { tier: 'PR', failures: 0, status: 'pr_ready' });
});

test('falha volta para LOOP e sucesso no LOOP retoma em N2', () => {
  const failed = transitionTriage(INITIAL_TRIAGE_STATE, 'failed');
  assert.deepEqual(failed, { tier: 'LOOP', failures: 1, status: 'in_progress' });
  const resumed = transitionTriage(failed, 'passed');
  assert.equal(resumed.tier, 'N2');
  assert.equal(resumed.failures, 0);
});

test('após MAX_TRIAGE_FAILURES falhas o fluxo escala para humano', () => {
  let state: TriageState = INITIAL_TRIAGE_STATE;
  for (let i = 0; i < MAX_TRIAGE_FAILURES; i += 1) {
    state = transitionTriage(state, 'failed');
  }
  assert.equal(state.status, 'escalated_to_human');
  assert.equal(state.failures, MAX_TRIAGE_FAILURES);
});

test('fluxo finalizado não aceita novas transições', () => {
  const escalated: TriageState = { tier: 'N2', failures: MAX_TRIAGE_FAILURES, status: 'escalated_to_human' };
  assert.throws(() => transitionTriage(escalated, 'passed'), /já finalizado/);
});

test('ITIL_STAGES cobre N1, N2, N3 e PR na ordem do fluxo', () => {
  assert.deepEqual(
    ITIL_STAGES.filter((stage) => stage.tier !== 'LOOP').map((stage) => stage.tier),
    ['N1', 'N2', 'N3', 'PR']
  );
});
