import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createJsonlIncidentSink,
  createSentryWebhookServer,
  listen,
} from './sentryWebhookServer';

function readPort(value: string | undefined): number {
  const port = Number(value ?? '8787');
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT precisa ser um inteiro entre 1 e 65535.');
  }
  return port;
}

export async function startWebhookServer(): Promise<void> {
  const clientSecret = process.env.SENTRY_CLIENT_SECRET;
  if (!clientSecret?.trim()) {
    throw new Error('Defina SENTRY_CLIENT_SECRET com o Client Secret da integração Sentry.');
  }

  const host = process.env.HEXAFLOW_HOST ?? '127.0.0.1';
  const port = readPort(process.env.HEXAFLOW_PORT);
  const incidentFile = path.resolve(
    process.env.HEXAFLOW_INCIDENTS_FILE ?? '.hexaflow/incidents.jsonl'
  );
  const server = createSentryWebhookServer({
    clientSecret,
    sink: createJsonlIncidentSink(incidentFile),
  });

  await listen(server, port, host);
  console.info(
    `[hexaflow] Sentry event_alert receiver escutando em http://${host}:${port}/webhooks/sentry`
  );
  console.info(`[hexaflow] Incidentes normalizados serão anexados em ${incidentFile}`);
  console.info('[hexaflow] Exponha o endpoint somente por uma conexão HTTPS autenticada.');

  const shutdown = () => {
    server.close((error) => {
      if (error) {
        console.error('[hexaflow] Falha ao encerrar o receiver.');
        process.exitCode = 1;
      }
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  startWebhookServer().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Falha ao iniciar o receiver.';
    console.error(`[hexaflow] ${message}`);
    process.exitCode = 1;
  });
}
