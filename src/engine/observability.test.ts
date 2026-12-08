import test from 'node:test';
import assert from 'node:assert/strict';
import { WebhookMetrics } from './observability';

test('conta desfechos e latência sem guardar conteúdo', () => {
  const metrics = new WebhookMetrics();
  metrics.recordReceived();
  metrics.recordReceived();
  metrics.recordOutcome('accepted', 12);
  metrics.recordOutcome('duplicate', 8);
  metrics.recordOutcome('rejected', 3);
  metrics.recordOutcome('rate_limited', 1);

  assert.deepEqual(metrics.snapshot(), {
    received: 2,
    accepted: 1,
    duplicate: 1,
    rejected: 1,
    rateLimited: 1,
    errors: 0,
    latency: { count: 4, totalMs: 24, maxMs: 12 },
  });
});

test('erros entram no contador e latências inválidas não quebram a série', () => {
  const metrics = new WebhookMetrics();
  metrics.recordOutcome('error', Number.NaN);
  metrics.recordOutcome('error', -5);

  assert.deepEqual(metrics.snapshot(), {
    received: 0,
    accepted: 0,
    duplicate: 0,
    rejected: 0,
    rateLimited: 0,
    errors: 2,
    latency: { count: 2, totalMs: 0, maxMs: 0 },
  });
});
