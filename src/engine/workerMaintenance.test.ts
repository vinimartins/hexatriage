import test from 'node:test';
import assert from 'node:assert/strict';
import { pruneRateLimitBuckets, RATE_LIMIT_PRUNE_AGE_MS } from './workerMaintenance';

function fakeDb(changes: number) {
  const calls: unknown[][] = [];
  const db = {
    prepare(sql: string) {
      calls.push([sql]);
      return {
        bind(...values: unknown[]) {
          calls.push(values);
          return {
            async run() {
              return { results: [], success: true, meta: { changes } };
            },
          };
        },
      };
    },
  };
  return { db: db as unknown as D1Database, calls };
}

test('remove contadores mais antigos que a janela de retenção', async () => {
  const now = 1_700_000_000_000;
  const { db, calls } = fakeDb(3);
  const removed = await pruneRateLimitBuckets(db, now);

  assert.equal(removed, 3);
  assert.match(String(calls[0][0]), /DELETE FROM rate_limit_failures/);
  assert.deepEqual(calls[1], [now - RATE_LIMIT_PRUNE_AGE_MS]);
});

test('aceita janela de retenção customizada', async () => {
  const { db, calls } = fakeDb(0);
  const now = 10_000;
  await pruneRateLimitBuckets(db, now, 1_000);
  assert.deepEqual(calls[1], [9_000]);
});

test('recusa parâmetros inválidos sem consultar o banco', async () => {
  let called = false;
  const db = {
    prepare() {
      called = true;
      throw new Error('não deveria consultar');
    },
  } as unknown as D1Database;

  await assert.rejects(pruneRateLimitBuckets(db, Number.NaN), /Parâmetros inválidos/);
  await assert.rejects(pruneRateLimitBuckets(db, 1, -1), /Parâmetros inválidos/);
  assert.equal(called, false);
});
