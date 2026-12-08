import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Server } from 'node:http';
import { createJsonlIncidentStore } from './incidentStore';
import { createSentryWebhookServer } from './sentryWebhookServer';
import { FailureRateLimiter } from './rateLimiter';

const CLIENT_SECRET = 'test-client-secret';
const ADMIN_TOKEN = 'teste-'.repeat(6);

async function startServer(maxFailures: number) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hexatriage-ratelimit-'));
  const server: Server = createSentryWebhookServer({
    clientSecret: CLIENT_SECRET,
    adminToken: ADMIN_TOKEN,
    store: createJsonlIncidentStore(path.join(directory, 'incidents.jsonl')),
    failureLimiter: new FailureRateLimiter({ maxFailures, windowMs: 60_000 }),
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return { server, base: `http://127.0.0.1:${address.port}`, directory };
}

async function stop(server: Server, directory: string) {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await fs.rm(directory, { recursive: true, force: true });
}

function login(base: string, token: string): Promise<Response> {
  return fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token }),
  });
}

test('login bloqueia após falhas repetidas, mesmo com o token correto', async () => {
  const { server, base, directory } = await startServer(2);
  try {
    assert.equal((await login(base, 'errado')).status, 401);
    assert.equal((await login(base, 'errado')).status, 401);

    const blocked = await login(base, ADMIN_TOKEN);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  } finally {
    await stop(server, directory);
  }
});

test('login válido não consome a cota de falhas', async () => {
  const { server, base, directory } = await startServer(2);
  try {
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await login(base, ADMIN_TOKEN)).status, 200);
    }
  } finally {
    await stop(server, directory);
  }
});

test('webhook com assinatura inválida é bloqueado depois de falhas repetidas', async () => {
  const { server, base, directory } = await startServer(2);
  const hook = `${base}/webhooks/sentry`;
  const badHeaders = {
    'content-type': 'application/json',
    'sentry-hook-resource': 'event_alert',
    'sentry-hook-signature': 'deadbeef',
  };
  try {
    assert.equal((await fetch(hook, { method: 'POST', headers: badHeaders, body: '{}' })).status, 401);
    assert.equal((await fetch(hook, { method: 'POST', headers: badHeaders, body: '{}' })).status, 401);
    const blocked = await fetch(hook, { method: 'POST', headers: badHeaders, body: '{}' });
    assert.equal(blocked.status, 429);
  } finally {
    await stop(server, directory);
  }
});

test('métricas exigem autenticação e contam os desfechos do webhook', async () => {
  const { server, base, directory } = await startServer(5);
  const hook = `${base}/webhooks/sentry`;
  try {
    assert.equal((await fetch(`${base}/api/metrics`)).status, 401);

    const rejeitado = await fetch(hook, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sentry-hook-resource': 'event_alert',
        'sentry-hook-signature': 'deadbeef',
      },
      body: '{}',
    });
    assert.equal(rejeitado.status, 401);

    const resposta = await fetch(`${base}/api/metrics`, {
      headers: { authorization: `Bearer ${ADMIN_TOKEN}` },
    });
    assert.equal(resposta.status, 200);
    const corpo = (await resposta.json()) as {
      metrics: { received: number; rejected: number; accepted: number };
    };
    assert.equal(corpo.metrics.received, 1);
    assert.equal(corpo.metrics.rejected, 1);
    assert.equal(corpo.metrics.accepted, 0);
  } finally {
    await stop(server, directory);
  }
});
