import test from 'node:test';
import assert from 'node:assert/strict';
import { FailureRateLimiter } from './rateLimiter';

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => { now += ms; } };
}

test('bloqueia a chave depois de maxFailures falhas e informa o tempo de espera', () => {
  const time = clock();
  const limiter = new FailureRateLimiter({ maxFailures: 3, windowMs: 60_000, now: time.now });
  limiter.recordFailure('10.0.0.1');
  limiter.recordFailure('10.0.0.1');
  assert.equal(limiter.status('10.0.0.1').limited, false);
  limiter.recordFailure('10.0.0.1');
  const status = limiter.status('10.0.0.1');
  assert.equal(status.limited, true);
  assert.equal(status.retryAfterSeconds, 60);
});

test('a janela expira e a chave volta a ser aceita', () => {
  const time = clock();
  const limiter = new FailureRateLimiter({ maxFailures: 1, windowMs: 60_000, now: time.now });
  limiter.recordFailure('a');
  assert.equal(limiter.status('a').limited, true);
  time.advance(60_000);
  assert.equal(limiter.status('a').limited, false);
});

test('chaves são independentes', () => {
  const limiter = new FailureRateLimiter({ maxFailures: 1, windowMs: 60_000, now: clock().now });
  limiter.recordFailure('a');
  assert.equal(limiter.status('a').limited, true);
  assert.equal(limiter.status('b').limited, false);
});

test('memória é limitada: chaves mais antigas são descartadas', () => {
  const limiter = new FailureRateLimiter({ maxFailures: 1, windowMs: 60_000, maxKeys: 2, now: clock().now });
  limiter.recordFailure('a');
  limiter.recordFailure('b');
  limiter.recordFailure('c');
  assert.equal(limiter.status('a').limited, false);
  assert.equal(limiter.status('c').limited, true);
});

test('parâmetros inválidos são recusados', () => {
  assert.throws(() => new FailureRateLimiter({ maxFailures: 0, windowMs: 1000 }), /maxFailures/);
  assert.throws(() => new FailureRateLimiter({ maxFailures: 1, windowMs: 0 }), /windowMs/);
});
