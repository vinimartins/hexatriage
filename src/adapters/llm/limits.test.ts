import test from 'node:test';
import assert from 'node:assert/strict';
import { estimarCustoUsd, limitsFromEnv, LIMITES_PADRAO } from './limits';

test('sem variáveis, usa os limites padrão e nenhum preço', () => {
  const limits = limitsFromEnv({});
  assert.equal(limits.maxCalls, LIMITES_PADRAO.maxCalls);
  assert.equal(limits.maxTotalTokens, LIMITES_PADRAO.maxTotalTokens);
  assert.equal(limits.timeoutMs, undefined);
  assert.equal(limits.maxOutputTokens, undefined);
  assert.equal(limits.priceInputPerMTok, undefined);
});

test('variáveis válidas substituem os padrões', () => {
  const limits = limitsFromEnv({
    HEXATRIAGE_TIMEOUT_MS: '30000',
    HEXATRIAGE_MAX_OUTPUT_TOKENS: '512',
    HEXATRIAGE_MAX_CALLS: '8',
    HEXATRIAGE_MAX_TOKENS: '200000',
    HEXATRIAGE_PRICE_INPUT_PER_MTOK: '3',
    HEXATRIAGE_PRICE_OUTPUT_PER_MTOK: '15',
  });
  assert.deepEqual(limits, {
    timeoutMs: 30_000,
    maxOutputTokens: 512,
    maxCalls: 8,
    maxTotalTokens: 200_000,
    priceInputPerMTok: 3,
    priceOutputPerMTok: 15,
  });
});

test('valor inválido cita a variável e não o conteúdo', () => {
  assert.throws(() => limitsFromEnv({ HEXATRIAGE_MAX_CALLS: 'zero' }), /HEXATRIAGE_MAX_CALLS/);
  assert.throws(() => limitsFromEnv({ HEXATRIAGE_MAX_TOKENS: '-1' }), /HEXATRIAGE_MAX_TOKENS/);
  assert.throws(() => limitsFromEnv({ HEXATRIAGE_TIMEOUT_MS: '1.5' }), /HEXATRIAGE_TIMEOUT_MS/);
  assert.throws(
    () => limitsFromEnv({ HEXATRIAGE_PRICE_INPUT_PER_MTOK: 'grátis' }),
    /HEXATRIAGE_PRICE_INPUT_PER_MTOK/
  );
});

test('custo é calculado por milhão de tokens e undefined sem preço', () => {
  assert.equal(estimarCustoUsd({ inputTokens: 1000, outputTokens: 500 }, {}), undefined);
  const custo = estimarCustoUsd(
    { inputTokens: 1_000_000, outputTokens: 500_000 },
    { priceInputPerMTok: 2, priceOutputPerMTok: 8 }
  );
  assert.equal(custo, 6);
  assert.equal(estimarCustoUsd({ inputTokens: 0, outputTokens: 0 }, { priceInputPerMTok: 2 }), 0);
});
