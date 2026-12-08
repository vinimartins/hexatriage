import { timingSafeEqual } from 'node:crypto';
import {
  createServer,
  IncomingHttpHeaders,
  IncomingMessage,
  Server,
  ServerResponse,
} from 'node:http';
import { isIP } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { IncidentStore } from './incidentStore';
import { logEvent, WebhookMetrics } from './observability';
import {
  constantTimeEqual,
  readCookie,
  SESSION_COOKIE,
  sessionCookie,
  SESSION_TTL_SECONDS,
  signSession,
  verifySession,
} from './session';
import {
  normalizeSentryIssueAlert,
  SentryWebhookError,
} from './sentryWebhook';
import { FailureRateLimiter } from './rateLimiter';

export interface SentryWebhookServerOptions {
  clientSecret: string;
  adminToken: string;
  store: IncidentStore;
  maxBodyBytes?: number;
  webRoot?: string;
  /** Limita falhas de autenticação (login) e de assinatura (webhook) por IP de origem. */
  failureLimiter?: FailureRateLimiter;
  /**
   * IPs de proxies reversos confiáveis. Só quando o socket pertence a um deles o
   * cabeçalho `X-Forwarded-For` é aceito como origem real do cliente.
   */
  trustedProxies?: readonly string[];
  /** Contadores de observabilidade; injetável para testes. */
  metrics?: WebhookMetrics;
}

/** Padrão: 10 falhas por IP a cada 15 minutos. */
export function createDefaultFailureLimiter(): FailureRateLimiter {
  return new FailureRateLimiter({ maxFailures: 10, windowMs: 15 * 60_000 });
}

export interface ClientKeyRequest {
  socket: { remoteAddress?: string };
  headers: IncomingHttpHeaders;
}

function normalizarIp(valor: string): string {
  const limpo = valor.trim();
  return limpo.startsWith('::ffff:') && isIP(limpo.slice(7)) === 4 ? limpo.slice(7) : limpo;
}

/**
 * Resolve a chave do limitador. Sem proxy confiável, usa o endereço do socket.
 * Com proxy confiável, usa o primeiro IP válido de `X-Forwarded-For`, que deve
 * ser sobrescrito pelo proxy (nunca confie no cabeçalho vindo do cliente).
 */
export function resolveClientKey(
  request: ClientKeyRequest,
  trustedProxies: readonly string[] = []
): string {
  const socketIp = normalizarIp(request.socket.remoteAddress ?? 'desconhecido');
  const proxies = trustedProxies.map(normalizarIp);
  if (!proxies.includes(socketIp)) return socketIp;

  const cabecalho = request.headers['x-forwarded-for'];
  const bruto = Array.isArray(cabecalho) ? cabecalho[0] : cabecalho;
  if (!bruto) return socketIp;

  const primeiro = bruto.split(',')[0];
  if (!primeiro) return socketIp;
  const candidato = normalizarIp(primeiro);
  return isIP(candidato) === 0 ? socketIp : candidato;
}

export function validarProxiesConfiaveis(trustedProxies: readonly string[]): string[] {
  const normalizados = trustedProxies.map(normalizarIp);
  const invalidos = normalizados.filter((valor) => isIP(valor) === 0);
  if (invalidos.length > 0) {
    throw new Error('trustedProxies contém endereço IP inválido.');
  }
  return normalizados;
}

function respondRateLimited(response: ServerResponse, retryAfterSeconds: number): void {
  response.setHeader('retry-after', String(retryAfterSeconds));
  respond(response, 429, { error: 'Muitas tentativas falhas. Aguarde antes de tentar novamente.' });
}

function respond(
  response: ServerResponse,
  statusCode: number,
  body: object,
  headers: Record<string, string> = {}
): void {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  response.end(JSON.stringify(body));
}

function readJsonBody(request: IncomingMessage, maxBodyBytes: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > maxBodyBytes) {
        chunks.length = 0;
        return;
      }
      chunks.push(buffer);
    });
    request.on('end', () => {
      if (size > maxBodyBytes) {
        reject(new SentryWebhookError('Payload excede o limite permitido.', 413));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks, size).toString('utf8')));
      } catch {
        reject(new SentryWebhookError('Payload JSON inválido.', 400));
      }
    });
    request.on('error', () => reject(new SentryWebhookError('Não foi possível ler o payload.', 400)));
  });
}

function requestIsHttps(request: IncomingMessage): boolean {
  return request.headers['x-forwarded-proto'] === 'https';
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
  adminToken,
  store,
  maxBodyBytes = 1_048_576,
  webRoot,
  failureLimiter = createDefaultFailureLimiter(),
  trustedProxies = [],
  metrics = new WebhookMetrics(),
}: SentryWebhookServerOptions): Server {
  if (!clientSecret.trim()) throw new Error('SENTRY_CLIENT_SECRET é obrigatório.');
  if (adminToken.trim().length < 32) {
    throw new Error('HEXATRIAGE_ADMIN_TOKEN precisa ter pelo menos 32 caracteres.');
  }
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes < 1) {
    throw new Error('maxBodyBytes precisa ser um inteiro positivo.');
  }
  const proxies = validarProxiesConfiaveis(trustedProxies);
  const clientKey = (request: IncomingMessage): string => resolveClientKey(request, proxies);

  const server = createServer(async (request, response) => {
    const requestPath = getRequestPath(request);
    if (requestPath === '/api/healthz' && request.method === 'GET') {
      try {
        await store.ready();
        respond(response, 200, { status: 'ok', service: 'hexatriage' });
      } catch {
        respond(response, 503, { status: 'unavailable', service: 'hexatriage' });
      }
      return;
    }
    if (requestPath === '/api/login' && request.method === 'POST') {
      const contentType = request.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase();
      if (contentType !== 'application/json') {
        request.resume();
        respond(response, 415, { error: 'Content-Type application/json obrigatório.' });
        return;
      }
      const loginLimit = failureLimiter.status(clientKey(request));
      if (loginLimit.limited) {
        request.resume();
        respondRateLimited(response, loginLimit.retryAfterSeconds);
        return;
      }
      try {
        const body = await readJsonBody(request, maxBodyBytes);
        const token =
          body && typeof body === 'object' && !Array.isArray(body) &&
          typeof (body as { token?: unknown }).token === 'string'
            ? (body as { token: string }).token
            : '';
        if (!constantTimeEqual(token, adminToken)) {
          failureLimiter.recordFailure(clientKey(request));
          logEvent('warn', 'login_denied', { route: 'login' });
          respond(response, 401, { error: 'Token de acesso inválido.' });
          return;
        }
        logEvent('info', 'login_succeeded', { route: 'login' });
        const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
        const value = await signSession(adminToken, expiresAt);
        respond(
          response,
          200,
          { authenticated: true, expiresAt },
          {
            'set-cookie': sessionCookie(value, SESSION_TTL_SECONDS, requestIsHttps(request)),
          }
        );
      } catch (error) {
        if (error instanceof SentryWebhookError) {
          respond(response, error.statusCode, { error: error.message });
        } else {
          respond(response, 400, { error: 'Payload JSON inválido.' });
        }
      }
      return;
    }
    if (requestPath === '/api/logout' && request.method === 'POST') {
      respond(
        response,
        200,
        { authenticated: false },
        { 'set-cookie': sessionCookie('', 0, requestIsHttps(request)) }
      );
      return;
    }
    if (requestPath === '/api/session' && request.method === 'GET') {
      const cookie = readCookie(request.headers.cookie, SESSION_COOKIE);
      if (await verifySession(cookie, adminToken)) {
        respond(response, 200, { authenticated: true });
      } else {
        respond(response, 401, { authenticated: false });
      }
      return;
    }
    if (requestPath?.startsWith('/api/incidents') || requestPath === '/api/metrics') {
      const authorization = request.headers.authorization;
      const suppliedToken =
        typeof authorization === 'string' && authorization.startsWith('Bearer ')
          ? Buffer.from(authorization.slice('Bearer '.length))
          : Buffer.alloc(0);
      const expectedToken = Buffer.from(adminToken);
      const bearerValid =
        suppliedToken.length === expectedToken.length &&
        timingSafeEqual(suppliedToken, expectedToken);
      const cookie = readCookie(request.headers.cookie, SESSION_COOKIE);
      if (!bearerValid && !(await verifySession(cookie, adminToken))) {
        response.setHeader('www-authenticate', 'Bearer realm="hexatriage"');
        respond(response, 401, { error: 'Token de acesso inválido ou ausente.' });
        return;
      }
    }
    if (requestPath === '/api/incidents' && request.method === 'GET') {
      const url = new URL(request.url ?? '/', 'http://localhost');
      const query = url.searchParams.get('q') ?? '';
      const rawLimit = url.searchParams.get('limit');
      const limit = rawLimit === null ? 50 : Number(rawLimit);
      if (query.length > 120 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        respond(response, 400, { error: 'Parâmetros inválidos: q até 120 caracteres, limit 1–100.' });
        return;
      }
      try {
        respond(response, 200, await store.list({ query, limit }));
      } catch {
        respond(response, 503, { error: 'Não foi possível ler o índice local de incidentes.' });
      }
      return;
    }
    const incidentMatch = requestPath?.match(/^\/api\/incidents\/([a-f\d]{32})$/i);
    if (incidentMatch && request.method === 'GET') {
      try {
        const incident = await store.get(incidentMatch[1]);
        if (!incident) {
          respond(response, 404, { error: 'Incidente não encontrado.' });
        } else {
          respond(response, 200, { incident });
        }
      } catch {
        respond(response, 503, { error: 'Não foi possível ler o incidente local.' });
      }
      return;
    }
    if (requestPath === '/api/metrics' && request.method === 'GET') {
      respond(response, 200, { metrics: metrics.snapshot() });
      return;
    }
    if (requestPath?.startsWith('/api/')) {
      respond(response, 404, { error: 'Rota de API não encontrada.' });
      return;
    }
    if (requestPath !== '/webhooks/sentry') {
      if (
        request.method === 'GET' &&
        webRoot &&
        (requestPath === '/' || requestPath === '/app' || requestPath === '/app/')
      ) {
        try {
          const html = await readFile(path.join(webRoot, 'index.html'));
          response.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-cache',
            'x-content-type-options': 'nosniff',
            'referrer-policy': 'no-referrer',
          });
          response.end(html);
        } catch {
          respond(response, 503, { error: 'Interface não compilada; execute npm run build.' });
        }
        return;
      }
      if (request.method === 'GET' && webRoot) {
        try {
          const decodedPath = decodeURIComponent(requestPath ?? '/');
          const targetPath = path.resolve(webRoot, `.${decodedPath}`);
          const rootPath = path.resolve(webRoot);
          if (!targetPath.startsWith(`${rootPath}${path.sep}`)) {
            respond(response, 404, { error: 'Recurso não encontrado.' });
            return;
          }
          const fileInfo = await stat(targetPath);
          if (!fileInfo.isFile()) {
            respond(response, 404, { error: 'Recurso não encontrado.' });
            return;
          }
          const contentTypes: Record<string, string> = {
            '.css': 'text/css; charset=utf-8',
            '.gif': 'image/gif',
            '.ico': 'image/x-icon',
            '.jpeg': 'image/jpeg',
            '.jpg': 'image/jpeg',
            '.js': 'text/javascript; charset=utf-8',
            '.json': 'application/json; charset=utf-8',
            '.png': 'image/png',
            '.svg': 'image/svg+xml',
            '.avif': 'image/avif',
            '.webp': 'image/webp',
            '.woff': 'font/woff',
            '.woff2': 'font/woff2',
          };
          const content = await readFile(targetPath);
          response.writeHead(200, {
            'content-type':
              contentTypes[path.extname(targetPath)] ?? 'application/octet-stream',
            'cache-control': 'public, max-age=3600',
            'x-content-type-options': 'nosniff',
            'referrer-policy': 'no-referrer',
          });
          response.end(content);
        } catch {
          respond(response, 404, { error: 'Recurso não encontrado.' });
        }
        return;
      }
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

    const startedAt = Date.now();
    metrics.recordReceived();

    const webhookLimit = failureLimiter.status(clientKey(request));
    if (webhookLimit.limited) {
      request.resume();
      metrics.recordOutcome('rate_limited', Date.now() - startedAt);
      logEvent('warn', 'webhook_rate_limited', { route: 'webhook' });
      respondRateLimited(response, webhookLimit.retryAfterSeconds);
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
      const result = await store.accept(incident);
      const desfecho = result.stored ? 'accepted' : 'duplicate';
      metrics.recordOutcome(desfecho, Date.now() - startedAt);
      logEvent('info', 'webhook_processed', { route: 'webhook', outcome: desfecho });
      respond(response, result.stored ? 202 : 200, {
        accepted: true,
        duplicate: !result.stored,
        schema: incident.schema,
        source: incident.source,
        sourceEventId: incident.sourceEventId,
      });
    } catch (error) {
      if (error instanceof SentryWebhookError) {
        if (error.statusCode === 401) {
          failureLimiter.recordFailure(clientKey(request));
        }
        metrics.recordOutcome(error.statusCode === 401 ? 'rejected' : 'error', Date.now() - startedAt);
        logEvent(error.statusCode === 401 ? 'warn' : 'info', 'webhook_rejected', {
          route: 'webhook',
          status: error.statusCode,
        });
        respond(response, error.statusCode, { error: error.message });
        return;
      }
      metrics.recordOutcome('error', Date.now() - startedAt);
      logEvent('error', 'webhook_failed', { route: 'webhook', status: 500 });
      respond(response, 500, { error: 'Incidente verificado, mas não foi possível persistir.' });
    }
  });

  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  return server;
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
