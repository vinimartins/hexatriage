import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bucketKey,
  MemoryFailureStore,
  WorkerFailureLimiter,
  type FailureStore,
} from './workerRateLimiter';

function requestWithIp(ip: string): Request {
  return new Request('https://hexatriage.example/api/login', {
    headers: { 'cf-connecting-ip': ip },
  });
}

test('bucketKey não guarda o IP em claro e separa rota e origem', async () => {
  const a = await bucketKey(requestWithIp('203.0.113.7'), 'login');
  const b = await bucketKey(requestWithIp('203.0.113.7'), 'login');
  const outroIp = await bucketKey(requestWithIp('198.51.100.9'), 'login');
  const outraRota = await bucketKey(requestWithIp('203.0.113.7'), 'webhook');

  assert.match(a, /^login:[a-f0-9]{32}$/);
  assert.equal(a, b);
  assert.notEqual(a, outroIp);
  assert.notEqual(a, outraRota);
  assert.ok(!a.includes('203.0.113.7'));
});

test('bucketKey usa "unknown" quando o Cloudflare não envia o IP', async () => {
  const key = await bucketKey(new Request('https://hexatriage.example/api/login'), 'login');
  assert.match(key, /^login:[a-f0-9]{32}$/);
});

test('bloqueia após 10 falhas e libera depois da janela', async () => {
  let now = 1_000_000;
  const limiter = new WorkerFailureLimiter(new MemoryFailureStore(), {
    now: () => now,
    maxFailures: 10,
    windowMs: 15 * 60 * 1000,
  });
  const bucket = await bucketKey(requestWithIp('203.0.113.7'), 'login');

  for (let i = 0; i < 9; i += 1) {
    await limiter.recordFailure(bucket);
  }
  assert.deepEqual(await limiter.status(bucket), { limited: false, retryAfterSeconds: 0 });

  await limiter.recordFailure(bucket);
  const blocked = await limiter.status(bucket);
  assert.equal(blocked.limited, true);
  assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 900);

  now += 15 * 60 * 1000;
  assert.deepEqual(await limiter.status(bucket), { limited: false, retryAfterSeconds: 0 });
});

test('sucesso limpa o contador', async () => {
  const limiter = new WorkerFailureLimiter(new MemoryFailureStore(), {
    maxFailures: 2,
    now: () => 0,
  });
  const bucket = await bucketKey(requestWithIp('203.0.113.7'), 'webhook');
  await limiter.recordFailure(bucket);
  await limiter.recordFailure(bucket);
  assert.equal((await limiter.status(bucket)).limited, true);

  await limiter.clear(bucket);
  assert.equal((await limiter.status(bucket)).limited, false);
});

test('erro no armazenamento falha aberto e não vaza o erro', async () => {
  const errors: unknown[] = [];
  const store: FailureStore = {
    async get() { throw new Error('D1 indisponível'); },
    async increment() { throw new Error('D1 indisponível'); },
    async clear() { throw new Error('D1 indisponível'); },
    async prune() { throw new Error('D1 indisponível'); },
  };
  const limiter = new WorkerFailureLimiter(store, {
    onStoreError: (error) => errors.push(error),
  });
  const bucket = await bucketKey(requestWithIp('203.0.113.7'), 'login');

  assert.deepEqual(await limiter.status(bucket), { limited: false, retryAfterSeconds: 0 });
  await limiter.recordFailure(bucket);
  await limiter.clear(bucket);
  assert.equal(errors.length, 3);
});

test('bucket em formato inválido é recusado sem consultar o store', async () => {
  let calls = 0;
  const store: FailureStore = {
    async get() { calls += 1; return undefined; },
    async increment() { calls += 1; },
    async clear() { calls += 1; },
    async prune() { calls += 1; },
  };
  const limiter = new WorkerFailureLimiter(store, { onStoreError: () => {} });
  assert.equal((await limiter.status('../../etc/passwd')).limited, false);
  await limiter.recordFailure('x');
  assert.equal(calls, 0);
});
