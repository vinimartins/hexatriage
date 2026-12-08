import test from 'node:test';
import assert from 'node:assert/strict';
import { BudgetExceededError, ModelBudget } from './budget';

test('orçamento bloqueia a chamada seguinte ao atingir o teto de chamadas', () => {
  const budget = new ModelBudget({ maxCalls: 2, maxTotalTokens: 1000 });
  budget.beforeCall();
  budget.record({ inputTokens: 10, outputTokens: 10 });
  budget.beforeCall();
  budget.record({ inputTokens: 10, outputTokens: 10 });
  assert.throws(() => budget.beforeCall(), BudgetExceededError);
  assert.deepEqual(budget.snapshot(), { calls: 2, tokens: 40 });
  assert.deepEqual(budget.restante, { calls: 0, tokens: 960 });
});

test('orçamento bloqueia a chamada seguinte ao estourar tokens', () => {
  const budget = new ModelBudget({ maxCalls: 10, maxTotalTokens: 100 });
  budget.record({ inputTokens: 80, outputTokens: 30 });
  assert.throws(() => budget.beforeCall(), BudgetExceededError);
  assert.match(String(new BudgetExceededError('tokens', 100).message), /tokens/);
});

test('registro negativo não reduz o consumo', () => {
  const budget = new ModelBudget({ maxCalls: 10, maxTotalTokens: 100 });
  budget.record({ inputTokens: -50, outputTokens: -50 });
  assert.equal(budget.snapshot().tokens, 0);
  assert.equal(budget.snapshot().calls, 1);
});

test('teto de tokens exatamente no limite não bloqueia', () => {
  const budget = new ModelBudget({ maxCalls: 10, maxTotalTokens: 100 });
  budget.record({ inputTokens: 60, outputTokens: 40 });
  budget.beforeCall();
  assert.equal(budget.restante.tokens, 0);
});

test('configuração inválida é recusada', () => {
  assert.throws(() => new ModelBudget({ maxCalls: 0, maxTotalTokens: 100 }), /maxCalls/);
  assert.throws(() => new ModelBudget({ maxCalls: 1, maxTotalTokens: 1.5 }), /maxTotalTokens/);
});
