import test from 'node:test';
import assert from 'node:assert/strict';
import { assertHoldoutDataset, assertHoldoutExecution, HOLDOUT_P1_SHA256, HOLDOUT_P1_MODEL_DIGEST } from './eval-holdout';

test('holdout exige corpus pré-registrado completo, sem seleção posterior', () => {
  assert.doesNotThrow(() => assertHoldoutDataset(HOLDOUT_P1_SHA256,30,30));
  for (const [hash,total,limit] of [['0'.repeat(64),30,30],[HOLDOUT_P1_SHA256,29,29],[HOLDOUT_P1_SHA256,30,29]] as const) {
    assert.throws(() => assertHoldoutDataset(hash,total,limit));
  }
});
test('holdout exige Ollama local, modelo fixado e orçamento pré-registrado', () => {
  const params = {structured:true,provider:'ollama',model:'qwen2.5-coder:7b',baseUrl:'http://127.0.0.1:11434',revision:HOLDOUT_P1_MODEL_DIGEST,maxCalls:30,maxTotalTokens:60000};
  assert.doesNotThrow(() => assertHoldoutExecution(params));
  for (const change of [{structured:false},{provider:'openai'},{baseUrl:'https://example.test'},{baseUrl:'http://127.0.0.1:11434/proxy'},{model:'cloud-model'},{revision:undefined},{maxCalls:29},{maxCalls:31},{maxTotalTokens:60001}]) {
    assert.throws(() => assertHoldoutExecution({...params,...change}));
  }
});
