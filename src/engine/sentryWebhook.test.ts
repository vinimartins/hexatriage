import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createJsonlIncidentSink,
  createSentryWebhookServer,
  listen,
} from './sentryWebhookServer';
import {
  normalizeSentryIssueAlert,
  SentryWebhookError,
} from './sentryWebhook';

const CLIENT_SECRET = 'sentry-client-secret-for-tests';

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
  sink: Parameters<typeof createSentryWebhookServer>[0]['sink'],
  maxBodyBytes?: number
) {
  const server = createSentryWebhookServer({
    clientSecret: CLIENT_SECRET,
    sink,
    ...(maxBodyBytes === undefined ? {} : { maxBodyBytes }),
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
  const { server, url } = await startTestServer(createJsonlIncidentSink(incidentPath));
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
      schema: 'hexaflow/incident/v1',
      source: 'sentry',
      sourceEventId: '0123456789abcdef0123456789abcdef',
    });

    const stored = await fs.readFile(incidentPath, 'utf8');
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
  const { server, url } = await startTestServer(async () => {
    sinkCalls += 1;
  });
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
    async () => {
      sinkCalls += 1;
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
