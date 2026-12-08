import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJsonlIncidentStore } from './incidentStore';
import {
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

/** Lista separada por vírgulas. A validação de cada IP fica no servidor. */
function readTrustedProxies(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function startWebhookServer(): Promise<void> {
  const clientSecret = process.env.SENTRY_CLIENT_SECRET;
  if (!clientSecret?.trim()) {
    throw new Error('Defina SENTRY_CLIENT_SECRET com o Client Secret da integração Sentry.');
  }
  const adminToken = process.env.HEXATRIAGE_ADMIN_TOKEN;
  if (!adminToken?.trim()) {
    throw new Error('Defina HEXATRIAGE_ADMIN_TOKEN para proteger a inbox de incidentes.');
  }

  const host =
    process.env.HEXATRIAGE_HOST ?? process.env.HEXAFLOW_HOST ?? '127.0.0.1';
  const port = readPort(process.env.HEXATRIAGE_PORT ?? process.env.HEXAFLOW_PORT);
  const incidentFile = path.resolve(
    process.env.HEXATRIAGE_INCIDENTS_FILE ??
      process.env.HEXAFLOW_INCIDENTS_FILE ??
      '.hexaflow/incidents.jsonl'
  );
  const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const trustedProxies = readTrustedProxies(process.env.TRUSTED_PROXIES);
  const server = createSentryWebhookServer({
    clientSecret,
    adminToken,
    store: createJsonlIncidentStore(incidentFile),
    webRoot: path.join(appRoot, 'dist'),
    trustedProxies,
  });

  await listen(server, port, host);
  console.info(
    `[hexatriage] Inbox em http://${host}:${port}/app; Sentry em /webhooks/sentry`
  );
  if (trustedProxies.length > 0) {
    console.info(
      `[hexatriage] X-Forwarded-For aceito apenas de ${trustedProxies.length} proxy(ies) configurado(s).`
    );
  }
  console.info(`[hexatriage] Incidentes deduplicados serão gravados em ${incidentFile}`);
  console.info('[hexatriage] Exponha o endpoint somente por uma conexão HTTPS autenticada.');

  const shutdown = () => {
    server.close((error) => {
      if (error) {
        console.error('[hexatriage] Falha ao encerrar o receiver.');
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
    console.error(`[hexatriage] ${message}`);
    process.exitCode = 1;
  });
}
