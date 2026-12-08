import { Buffer } from 'node:buffer';
import { verifyAccessJwt } from './engine/accessJwt';
import { createD1IncidentStore } from './engine/d1IncidentStore';
import {
  constantTimeEqual,
  readCookie,
  SESSION_COOKIE,
  sessionCookie,
  SESSION_TTL_SECONDS,
  signSession,
  verifySession,
} from './engine/session';
import {
  normalizeSentryIssueAlert,
  SentryWebhookError,
} from './engine/sentryWebhook';
import { bucketKey, D1FailureStore, WorkerFailureLimiter } from './engine/workerRateLimiter';
import { pruneRateLimitBuckets } from './engine/workerMaintenance';
import { logEvent, WebhookMetrics } from './engine/observability';

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SENTRY_CLIENT_SECRET: string;
  HEXATRIAGE_ADMIN_TOKEN: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
}

const MAX_BODY_BYTES = 1_048_576;

// Contadores por isolate. Servem para diagnóstico imediato; a série histórica fica nos logs.
const metrics = new WebhookMetrics();

function respond(
  statusCode: number,
  body: object,
  headers: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  });
}

function rateLimited(status: { retryAfterSeconds: number }): Response {
  return respond(
    429,
    { error: 'Muitas falhas de autenticação. Tente novamente mais tarde.' },
    { 'retry-after': String(status.retryAfterSeconds) }
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

type AuthMethod = 'access' | 'bearer' | 'session';

interface AuthResult {
  ok: boolean;
  method?: AuthMethod;
  email?: string;
}

async function authenticate(request: Request, env: Env): Promise<AuthResult> {
  if (env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD) {
    const jwt = request.headers.get('cf-access-jwt-assertion');
    if (jwt) {
      const audiences = env.ACCESS_AUD.split(',').map((value) => value.trim()).filter(Boolean);
      const identity = await verifyAccessJwt(jwt, env.ACCESS_TEAM_DOMAIN, audiences);
      if (identity) return { ok: true, method: 'access', email: identity.email };
    }
  }

  if (!env.HEXATRIAGE_ADMIN_TOKEN) return { ok: false };

  const authorization = request.headers.get('authorization');
  if (authorization?.startsWith('Bearer ')) {
    return constantTimeEqual(authorization.slice('Bearer '.length), env.HEXATRIAGE_ADMIN_TOKEN)
      ? { ok: true, method: 'bearer' }
      : { ok: false };
  }

  const cookie = readCookie(request.headers.get('cookie'), SESSION_COOKIE);
  const validSession = await verifySession(cookie, env.HEXATRIAGE_ADMIN_TOKEN);
  return validSession ? { ok: true, method: 'session' } : { ok: false };
}

async function readRawBody(request: Request): Promise<Buffer> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null && Number(contentLength) > MAX_BODY_BYTES) {
    throw new SentryWebhookError('Payload excede o limite permitido.', 413);
  }
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_BODY_BYTES) {
    throw new SentryWebhookError('Payload excede o limite permitido.', 413);
  }
  return Buffer.from(buffer);
}

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const requestPath = url.pathname;
  const store = createD1IncidentStore(env.DB);
  const limiter = new WorkerFailureLimiter(new D1FailureStore(env.DB), {
    onStoreError: () => {
      // Falha aberta: indisponibilidade do D1 não pode bloquear tráfego legítimo.
      console.error('[hexatriage] limitador de falhas indisponível; seguindo sem bloqueio.');
    },
  });

  if (requestPath === '/api/healthz' && request.method === 'GET') {
    try {
      await store.ready();
      return respond(200, { status: 'ok', service: 'hexatriage' });
    } catch {
      return respond(503, { status: 'unavailable', service: 'hexatriage' });
    }
  }

  if (requestPath === '/api/login' && request.method === 'POST') {
    const loginBucket = await bucketKey(request, 'login');
    const loginLimit = await limiter.status(loginBucket);
    if (loginLimit.limited) return rateLimited(loginLimit);

    const contentType = request.headers
      .get('content-type')
      ?.split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    if (contentType !== 'application/json') {
      return respond(415, { error: 'Content-Type application/json obrigatório.' });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return respond(400, { error: 'Payload JSON inválido.' });
    }
    const token = isRecord(body) && typeof body.token === 'string' ? body.token : '';
    if (!env.HEXATRIAGE_ADMIN_TOKEN || !constantTimeEqual(token, env.HEXATRIAGE_ADMIN_TOKEN)) {
      await limiter.recordFailure(loginBucket);
      logEvent('warn', 'login_denied', { route: 'login' });
      return respond(401, { error: 'Token de acesso inválido.' });
    }
    await limiter.clear(loginBucket);
    logEvent('info', 'login_succeeded', { route: 'login' });
    const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
    const value = await signSession(env.HEXATRIAGE_ADMIN_TOKEN, expiresAt);
    return respond(
      200,
      { authenticated: true, expiresAt },
      { 'set-cookie': sessionCookie(value, SESSION_TTL_SECONDS, url.protocol === 'https:') }
    );
  }

  if (requestPath === '/api/logout' && request.method === 'POST') {
    return respond(
      200,
      { authenticated: false },
      { 'set-cookie': sessionCookie('', 0, url.protocol === 'https:') }
    );
  }

  if (requestPath === '/api/session' && request.method === 'GET') {
    const auth = await authenticate(request, env);
    if (auth.ok) {
      return respond(200, {
        authenticated: true,
        method: auth.method,
        ...(auth.email ? { email: auth.email } : {}),
        ...(env.ACCESS_TEAM_DOMAIN
          ? { logoutUrl: `https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/logout` }
          : {}),
      });
    }
    return respond(401, { authenticated: false });
  }

  if (requestPath.startsWith('/api/incidents') || requestPath === '/api/metrics') {
    if (!(await authenticate(request, env)).ok) {
      return respond(
        401,
        { error: 'Token de acesso inválido ou ausente.' },
        { 'www-authenticate': 'Bearer realm="hexatriage"' }
      );
    }
  }

  if (requestPath === '/api/incidents' && request.method === 'GET') {
    const query = url.searchParams.get('q') ?? '';
    const rawLimit = url.searchParams.get('limit');
    const limit = rawLimit === null ? 50 : Number(rawLimit);
    if (query.length > 120 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return respond(400, {
        error: 'Parâmetros inválidos: q até 120 caracteres, limit 1–100.',
      });
    }
    try {
      return respond(200, await store.list({ query, limit }));
    } catch {
      return respond(503, { error: 'Não foi possível ler o índice de incidentes.' });
    }
  }

  const incidentMatch = requestPath.match(/^\/api\/incidents\/([a-f\d]{32})$/i);
  if (incidentMatch && request.method === 'GET') {
    try {
      const incident = await store.get(incidentMatch[1]);
      if (!incident) {
        return respond(404, { error: 'Incidente não encontrado.' });
      }
      return respond(200, { incident });
    } catch {
      return respond(503, { error: 'Não foi possível ler o incidente.' });
    }
  }

  if (requestPath === '/api/metrics' && request.method === 'GET') {
    return respond(200, { metrics: metrics.snapshot() });
  }

  if (requestPath.startsWith('/api/')) {
    return respond(404, { error: 'Rota de API não encontrada.' });
  }

  if (requestPath === '/webhooks/sentry') {
    if (request.method !== 'POST') {
      return respond(405, { error: 'Método não permitido.' }, { allow: 'POST' });
    }
    const contentType = request.headers
      .get('content-type')
      ?.split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    if (contentType !== 'application/json') {
      return respond(415, { error: 'Content-Type application/json obrigatório.' });
    }

    const startedAt = Date.now();
    metrics.recordReceived();

    const webhookBucket = await bucketKey(request, 'webhook');
    const webhookLimit = await limiter.status(webhookBucket);
    if (webhookLimit.limited) {
      metrics.recordOutcome('rate_limited', Date.now() - startedAt);
      logEvent('warn', 'webhook_rate_limited', { route: 'webhook' });
      return rateLimited(webhookLimit);
    }

    try {
      const rawBody = await readRawBody(request);
      const incident = await normalizeSentryIssueAlert(
        rawBody,
        request.headers.get('sentry-hook-signature') ?? undefined,
        env.SENTRY_CLIENT_SECRET,
        request.headers.get('sentry-hook-resource') ?? undefined
      );
      const result = await store.accept(incident);
      await limiter.clear(webhookBucket);
      const desfecho = result.stored ? 'accepted' : 'duplicate';
      metrics.recordOutcome(desfecho, Date.now() - startedAt);
      logEvent('info', 'webhook_processed', { route: 'webhook', outcome: desfecho });
      return respond(result.stored ? 202 : 200, {
        accepted: true,
        duplicate: !result.stored,
        schema: incident.schema,
        source: incident.source,
        sourceEventId: incident.sourceEventId,
      });
    } catch (error) {
      if (error instanceof SentryWebhookError) {
        if (error.statusCode === 401) {
          await limiter.recordFailure(webhookBucket);
        }
        metrics.recordOutcome(error.statusCode === 401 ? 'rejected' : 'error', Date.now() - startedAt);
        logEvent(error.statusCode === 401 ? 'warn' : 'info', 'webhook_rejected', {
          route: 'webhook',
          status: error.statusCode,
        });
        return respond(error.statusCode, { error: error.message });
      }
      metrics.recordOutcome('error', Date.now() - startedAt);
      logEvent('error', 'webhook_failed', { route: 'webhook', status: 500 });
      return respond(500, {
        error: 'Incidente verificado, mas não foi possível persistir.',
      });
    }
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return respond(404, { error: 'Rota não encontrada.' });
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // A conta está no limite de cron triggers do plano gratuito. A limpeza roda
    // no healthcheck (chamado por monitores) em vez de depender de um cron.
    if (new URL(request.url).pathname === '/api/healthz') {
      ctx.waitUntil(
        pruneRateLimitBuckets(env.DB).catch(() => {
          console.error('[hexatriage] falha ao limpar contadores de falhas antigos.');
        })
      );
    }
    return handleRequest(request, env);
  },
};
