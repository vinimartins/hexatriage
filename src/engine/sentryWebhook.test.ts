import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createJsonlIncidentStore, IncidentStore } from './incidentStore';
import {
  createSentryWebhookServer,
  listen,
} from './sentryWebhookServer';
import {
  normalizeSentryIssueAlert,
  SentryWebhookError,
} from './sentryWebhook';

const CLIENT_SECRET = 'sentry-client-secret-for-tests';
const ADMIN_TOKEN = 'a-long-admin-token-for-hexatriage-tests';

function buildPayload() {
  return {
    action: 'triggered',
    actor: { type: 'application', id: 'sentry', name: 'Sentry' },
    data: {
      event: {
        event_id: '0123456789abcdef0123456789abcdef',
        issue_id: '42',
        datetime: '2026-12-02T12:00:00.000Z',
        title: 'Payment failed for person@example.com',
        level: 'error',
        release: 'billing@1.2.3',
        project: 17,
        metadata: { type: 'TypeError', value: 'Cannot read property' },
        user: { email: 'person@example.com', ip_address: '192.0.2.3' },
        request: { url: 'https://example.test/pay?token=private' },
        exception: {
          values: [
            {
              type: 'TypeError',
              value: 'Cannot read property',
              stacktrace: {
                frames: [
                  {
                    filename: '/srv/app/src/handlers/payments.ts',
                    function: 'handlePayment',
                    lineno: 42,
                    in_app: true,
                    abs_path: 'https://internal.example.test/private',
                    vars: { token: 'should-not-be-stored' },
                  },
                ],
              },
            },
          ],
        },
      },
      triggered_rule: 'payment-errors',
    },
    installation: { uuid: 'installation-1' },
  };
}

function sign(rawBody: Buffer): string {
  return createHmac('sha256', CLIENT_SECRET).update(rawBody).digest('hex');
}

async function startTestServer(
  store: IncidentStore,
  maxBodyBytes?: number,
  webRoot?: string
) {
  const server = createSentryWebhookServer({
    clientSecret: CLIENT_SECRET,
    adminToken: ADMIN_TOKEN,
    store,
    ...(maxBodyBytes === undefined ? {} : { maxBodyBytes }),
    ...(webRoot === undefined ? {} : { webRoot }),
  });
  await listen(server, 0, '127.0.0.1');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return {
    server,
    url: `http://127.0.0.1:${address.port}/webhooks/sentry`,
  };
}

test('Sentry issue alerts are verified, minimized, redacted, then persisted', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hexaflow-sentry-test-'));
  const incidentPath = path.join(directory, 'incidents.jsonl');
  const { server, url } = await startTestServer(createJsonlIncidentStore(incidentPath));
  try {
    const rawBody = Buffer.from(JSON.stringify(buildPayload()));
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sentry-hook-resource': 'event_alert',
        'sentry-hook-signature': sign(rawBody),
      },
      body: rawBody,
    });

    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), {
      accepted: true,
      duplicate: false,
      schema: 'hexaflow/incident/v1',
      source: 'sentry',
      sourceEventId: '0123456789abcdef0123456789abcdef',
    });

    const health = await fetch(url.replace('/webhooks/sentry', '/api/healthz'));
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok', service: 'hexatriage' });

    const inboxUrl = `${url.replace('/webhooks/sentry', '/api/incidents')}?q=payments&limit=10`;
    const unauthorizedInbox = await fetch(inboxUrl);
    assert.equal(unauthorizedInbox.status, 401);

    const inbox = await fetch(inboxUrl, {
      headers: { authorization: `Bearer ${ADMIN_TOKEN}` },
    });
    assert.equal(inbox.status, 200);
    const inboxResult = (await inbox.json()) as {
      total: number;
      items: Array<{ sourceEventId: string }>;
    };
    assert.equal(inboxResult.total, 1);
    assert.equal(inboxResult.items[0].sourceEventId, '0123456789abcdef0123456789abcdef');
    const detail = await fetch(
      `${url.replace('/webhooks/sentry', '/api/incidents')}/0123456789abcdef0123456789abcdef`,
      { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }
    );
    assert.equal(detail.status, 200);

    const duplicate = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sentry-hook-resource': 'event_alert',
        'sentry-hook-signature': sign(rawBody),
      },
      body: rawBody,
    });
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).duplicate, true);

    const stored = await fs.readFile(incidentPath, 'utf8');
    assert.equal(stored.trim().split('\n').length, 1);
    const incident = JSON.parse(stored.trim());
    assert.equal(incident.source, 'sentry');
    assert.equal(incident.issueId, '42');
    assert.match(incident.title, /\[REDACTED:EMAIL\]/);
    assert.deepEqual(incident.stackFrames, [
      {
        file: 'src/handlers/payments.ts',
        function: 'handlePayment',
        line: 42,
        inApp: true,
      },
    ]);
    assert.doesNotMatch(stored, /person@example\.com|192\.0\.2\.3|private|should-not-be-stored/);
    assert.equal((await fs.stat(incidentPath)).mode & 0o777, 0o600);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('Sentry receiver rejects invalid signatures and unsupported resources without persisting', async () => {
  let sinkCalls = 0;
  const store: IncidentStore = {
    accept: async () => {
      sinkCalls += 1;
      return { stored: true };
    },
    ready: async () => undefined,
    list: async ({ limit = 50 } = {}) => ({ items: [], total: 0, limit }),
    get: async () => undefined,
  };
  const { server, url } = await startTestServer(store);
  try {
    const rawBody = Buffer.from(JSON.stringify(buildPayload()));
    const invalidSignatureResponse = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sentry-hook-resource': 'event_alert',
        'sentry-hook-signature': '0'.repeat(64),
      },
      body: rawBody,
    });
    assert.equal(invalidSignatureResponse.status, 401);

    const unsupportedResourceResponse = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sentry-hook-resource': 'issue',
        'sentry-hook-signature': sign(rawBody),
      },
      body: rawBody,
    });
    assert.equal(unsupportedResourceResponse.status, 422);
    assert.equal(sinkCalls, 0);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
});

test('Sentry receiver enforces content type and raw-body size limit', async () => {
  let sinkCalls = 0;
  const { server, url } = await startTestServer(
    {
      accept: async () => {
        sinkCalls += 1;
        return { stored: true };
      },
      ready: async () => undefined,
      list: async ({ limit = 50 } = {}) => ({ items: [], total: 0, limit }),
      get: async () => undefined,
    },
    128
  );
  try {
    const wrongContentType = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'ignored',
    });
    assert.equal(wrongContentType.status, 415);

    const oversizedBody = Buffer.from(JSON.stringify(buildPayload()));
    const oversized = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sentry-hook-resource': 'event_alert',
        'sentry-hook-signature': sign(oversizedBody),
      },
      body: oversizedBody,
    });
    assert.equal(oversized.status, 413);
    assert.equal(sinkCalls, 0);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
});

test('JSONL store deduplicates event IDs across restarts and exposes incident details', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hexatriage-store-test-'));
  const incidentPath = path.join(directory, 'incidents.jsonl');
  try {
    const rawBody = Buffer.from(JSON.stringify(buildPayload()));
    const incident = await normalizeSentryIssueAlert(
      rawBody,
      sign(rawBody),
      CLIENT_SECRET,
      'event_alert'
    );

    const firstStore = createJsonlIncidentStore(incidentPath);
    assert.deepEqual(await firstStore.accept(incident), { stored: true });

    const restartedStore = createJsonlIncidentStore(incidentPath);
    assert.deepEqual(await restartedStore.accept(incident), { stored: false });
    assert.equal(
      (await restartedStore.list({ query: 'payments', limit: 10 })).total,
      1
    );
    assert.deepEqual(await restartedStore.get(incident.sourceEventId), incident);
    assert.equal((await fs.readFile(incidentPath, 'utf8')).trim().split('\n').length, 1);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('web server serves the inbox and built assets without allowing path traversal', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hexatriage-web-test-'));
  const webRoot = path.join(directory, 'dist');
  await fs.mkdir(path.join(webRoot, 'assets'), { recursive: true });
  await fs.writeFile(path.join(webRoot, 'index.html'), '<!doctype html><title>HexaTriage</title>');
  await fs.writeFile(path.join(webRoot, 'assets', 'app.js'), 'globalThis.appLoaded = true;');
  const { server, url } = await startTestServer(
    createJsonlIncidentStore(path.join(directory, 'incidents.jsonl')),
    undefined,
    webRoot
  );
  try {
    const app = await fetch(url.replace('/webhooks/sentry', '/app'));
    assert.equal(app.status, 200);
    assert.match(await app.text(), /HexaTriage/);

    const asset = await fetch(url.replace('/webhooks/sentry', '/assets/app.js'));
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') ?? '', /javascript/);
    assert.equal(await asset.text(), 'globalThis.appLoaded = true;');

    const traversal = await fetch(
      url.replace('/webhooks/sentry', '/%2e%2e/incidents.jsonl')
    );
    assert.equal(traversal.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('Sentry normalizer verifies the exact signed bytes and rejects incomplete events', async () => {
  const payload = Buffer.from(JSON.stringify(buildPayload()));
  const incident = await normalizeSentryIssueAlert(
    payload,
    sign(payload),
    CLIENT_SECRET,
    'event_alert'
  );
  assert.equal(incident.occurredAt, '2026-12-02T12:00:00.000Z');

  await assert.rejects(
    () =>
      normalizeSentryIssueAlert(
        Buffer.from(`${payload.toString()} `),
        sign(payload),
        CLIENT_SECRET,
        'event_alert'
      ),
    (error: unknown) => error instanceof SentryWebhookError && error.statusCode === 401
  );

  const incomplete = Buffer.from(
    JSON.stringify({
      action: 'triggered',
      data: { event: { event_id: 'bad', issue_id: 'issue-1' } },
    })
  );
  await assert.rejects(
    () =>
      normalizeSentryIssueAlert(incomplete, sign(incomplete), CLIENT_SECRET, 'event_alert'),
    (error: unknown) => error instanceof SentryWebhookError && error.statusCode === 400
  );
});

test('regressão: caminho relativo src/... mantém a pasta para a triagem achar o arquivo', async () => {
  const comArquivo = async (filename: string) => {
    const payload = buildPayload();
    payload.data.event.exception.values[0].stacktrace.frames[0].filename = filename;
    const corpo = Buffer.from(JSON.stringify(payload));
    return (await normalizeSentryIssueAlert(corpo, sign(corpo), CLIENT_SECRET, 'event_alert')).stackFrames[0]?.file;
  };
  assert.equal(await comArquivo('src/handlers/payments.ts'), 'src/handlers/payments.ts');
  assert.equal(await comArquivo('./src/handlers/payments.ts'), 'src/handlers/payments.ts');
  assert.equal(await comArquivo('/srv/app/src/handlers/payments.ts'), 'src/handlers/payments.ts');
  // Fora de src/ continua só o nome: não expõe diretório interno.
  assert.equal(await comArquivo('/home/pessoa/privado/payments.ts'), 'payments.ts');
});
