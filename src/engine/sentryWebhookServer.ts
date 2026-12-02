import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { constants } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import path from 'node:path';
import {
  NormalizedIncident,
  normalizeSentryIssueAlert,
  SentryWebhookError,
} from './sentryWebhook';

export type IncidentSink = (incident: NormalizedIncident) => Promise<void>;

export interface SentryWebhookServerOptions {
  clientSecret: string;
  sink: IncidentSink;
  maxBodyBytes?: number;
}

function respond(
  response: ServerResponse,
  statusCode: number,
  body: Record<string, unknown>
): void {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

function readRawBody(request: IncomingMessage, maxBodyBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;

    request.on('data', (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > maxBodyBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(buffer);
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(new SentryWebhookError('Payload excede o limite permitido.', 413));
      } else {
        resolve(Buffer.concat(chunks, size));
      }
    });
    request.on('error', () => {
      reject(new SentryWebhookError('Não foi possível ler o payload.', 400));
    });
  });
}

function getRequestPath(request: IncomingMessage): string | undefined {
  try {
    return new URL(request.url ?? '/', 'http://localhost').pathname;
  } catch {
    return undefined;
  }
}

export function createSentryWebhookServer({
  clientSecret,
  sink,
  maxBodyBytes = 1_048_576,
}: SentryWebhookServerOptions): Server {
  if (!clientSecret.trim()) throw new Error('SENTRY_CLIENT_SECRET é obrigatório.');
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes < 1) {
    throw new Error('maxBodyBytes precisa ser um inteiro positivo.');
  }

  const server = createServer(async (request, response) => {
    const requestPath = getRequestPath(request);
    if (requestPath !== '/webhooks/sentry') {
      respond(response, 404, { error: 'Rota não encontrada.' });
      return;
    }
    if (request.method !== 'POST') {
      response.setHeader('allow', 'POST');
      respond(response, 405, { error: 'Método não permitido.' });
      return;
    }
    const contentType = request.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      request.resume();
      respond(response, 415, { error: 'Content-Type application/json obrigatório.' });
      return;
    }

    try {
      const rawBody = await readRawBody(request, maxBodyBytes);
      const signatureHeader = request.headers['sentry-hook-signature'];
      const signature = typeof signatureHeader === 'string' ? signatureHeader : undefined;
      const resourceHeader = request.headers['sentry-hook-resource'];
      const resource = typeof resourceHeader === 'string' ? resourceHeader : undefined;
      const incident = await normalizeSentryIssueAlert(
        rawBody,
        signature,
        clientSecret,
        resource
      );
      await sink(incident);
      respond(response, 202, {
        accepted: true,
        schema: incident.schema,
        source: incident.source,
        sourceEventId: incident.sourceEventId,
      });
    } catch (error) {
      if (error instanceof SentryWebhookError) {
        respond(response, error.statusCode, { error: error.message });
        return;
      }
      respond(response, 500, { error: 'Incidente verificado, mas não foi possível persistir.' });
    }
  });

  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  return server;
}

export function createJsonlIncidentSink(filePath: string): IncidentSink {
  const absolutePath = path.resolve(filePath);
  let writeQueue = Promise.resolve();

  return (incident) => {
    const writeOperation = writeQueue.then(async () => {
      await mkdir(path.dirname(absolutePath), { recursive: true, mode: 0o700 });
      const flags = constants.O_CREAT | constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW;
      const file = await open(absolutePath, flags, 0o600);
      try {
        await file.chmod(0o600);
        await file.writeFile(`${JSON.stringify(incident)}\n`, 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
    });
    writeQueue = writeOperation.catch(() => undefined);
    return writeOperation;
  };
}

export function listen(
  server: Server,
  port: number,
  host: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
}
