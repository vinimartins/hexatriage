import { Buffer } from 'node:buffer';
import { timingSafeEqual, webcrypto } from 'node:crypto';
import path from 'node:path';
import { redactSensitiveData } from '../oss/piiRedactor';

export interface NormalizedIncident {
  schema: 'hexaflow/incident/v1';
  source: 'sentry';
  sourceEventId: string;
  issueId: string;
  title: string;
  level: string;
  occurredAt: string;
  release?: string;
  projectId?: string;
  stackFrames: Array<{
    file?: string;
    function?: string;
    line?: number;
    inApp?: boolean;
  }>;
}

export type SentryWebhookErrorStatus = 400 | 401 | 413 | 415 | 422;

export class SentryWebhookError extends Error {
  constructor(
    message: string,
    readonly statusCode: SentryWebhookErrorStatus
  ) {
    super(message);
    this.name = 'SentryWebhookError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength = 2000): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return redactSensitiveData(trimmed).redactedText.slice(0, maxLength);
}

function parseOccurredAt(event: Record<string, unknown>): string | undefined {
  if (typeof event.datetime === 'string') {
    const parsed = new Date(event.datetime);
    if (!Number.isNaN(parsed.valueOf())) return parsed.toISOString();
  }
  if (typeof event.timestamp === 'number' && Number.isFinite(event.timestamp)) {
    const milliseconds =
      Math.abs(event.timestamp) < 100_000_000_000 ? event.timestamp * 1000 : event.timestamp;
    const parsed = new Date(milliseconds);
    if (!Number.isNaN(parsed.valueOf())) return parsed.toISOString();
  }
  return undefined;
}

function normalizeFrameFilename(value: unknown): string | undefined {
  const cleaned = cleanText(value, 1024);
  if (!cleaned) return undefined;
  let filename = cleaned;
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      filename = new URL(cleaned).pathname;
    } catch {
      return undefined;
    }
  }
  const normalized = filename.replace(/\\/g, '/');
  if (normalized.startsWith('src/') && !normalized.includes('/src/')) return normalized;
  const sourceDirectory = normalized.lastIndexOf('/src/');
  if (sourceDirectory >= 0) return normalized.slice(sourceDirectory + 1);
  return path.posix.basename(normalized);
}

function collectStackFrames(event: Record<string, unknown>): NormalizedIncident['stackFrames'] {
  const exception = isRecord(event.exception) ? event.exception : {};
  const exceptionValues = Array.isArray(exception.values) ? exception.values : [];
  const stackFrames: NormalizedIncident['stackFrames'] = [];

  for (const exceptionValue of exceptionValues) {
    if (!isRecord(exceptionValue)) continue;
    const stacktrace = isRecord(exceptionValue.stacktrace) ? exceptionValue.stacktrace : {};
    const frames = Array.isArray(stacktrace.frames) ? stacktrace.frames : [];
    for (const rawFrame of frames.slice(-100)) {
      if (!isRecord(rawFrame)) continue;
      const frame: NormalizedIncident['stackFrames'][number] = {};
      const file = normalizeFrameFilename(rawFrame.filename);
      const fn = cleanText(rawFrame.function, 256);
      if (file) frame.file = file;
      if (fn) frame.function = fn;
      if (
        typeof rawFrame.lineno === 'number' &&
        Number.isSafeInteger(rawFrame.lineno) &&
        rawFrame.lineno >= 0
      ) {
        frame.line = rawFrame.lineno;
      }
      if (typeof rawFrame.in_app === 'boolean') frame.inApp = rawFrame.in_app;
      if (Object.keys(frame).length > 0) stackFrames.push(frame);
      if (stackFrames.length >= 100) return stackFrames;
    }
  }
  return stackFrames;
}

function stringId(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 128);
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  return undefined;
}

export async function verifySentryWebhookSignature(
  rawBody: Buffer,
  signature: string | undefined,
  clientSecret: string
): Promise<boolean> {
  if (!signature || !/^[a-f\d]{64}$/i.test(signature) || !clientSecret) return false;
  try {
    const key = await webcrypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(clientSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expected = Buffer.from(await webcrypto.subtle.sign('HMAC', key, rawBody));
    const supplied = Buffer.from(signature, 'hex');
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  } catch {
    return false;
  }
}

export async function normalizeSentryIssueAlert(
  rawBody: Buffer,
  signature: string | undefined,
  clientSecret: string,
  resource: string | undefined
): Promise<NormalizedIncident> {
  if (!(await verifySentryWebhookSignature(rawBody, signature, clientSecret))) {
    throw new SentryWebhookError('Assinatura Sentry inválida.', 401);
  }
  if (resource !== 'event_alert') {
    throw new SentryWebhookError('Recurso Sentry não suportado; esperado event_alert.', 422);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new SentryWebhookError('Payload JSON inválido.', 400);
  }
  if (!isRecord(parsed) || parsed.action !== 'triggered' || !isRecord(parsed.data)) {
    throw new SentryWebhookError('Payload Sentry event_alert inválido.', 400);
  }

  const event = parsed.data.event;
  if (!isRecord(event)) {
    throw new SentryWebhookError('Payload não contém data.event.', 400);
  }

  const sourceEventId = stringId(event.event_id);
  const issueId = stringId(event.issue_id);
  const occurredAt = parseOccurredAt(event);
  const metadata = isRecord(event.metadata) ? event.metadata : {};
  const exception = isRecord(event.exception) ? event.exception : {};
  const exceptionValues = Array.isArray(exception.values) ? exception.values : [];
  const lastException = [...exceptionValues].reverse().find(isRecord);
  const fallbackMessage =
    cleanText(metadata.value) ??
    (lastException && cleanText(lastException.value)) ??
    cleanText(event.message);
  const title = cleanText(event.title) ?? fallbackMessage;

  if (
    !sourceEventId ||
    !/^[a-f\d]{32}$/i.test(sourceEventId) ||
    !issueId ||
    !/^\d{1,32}$/.test(issueId) ||
    !occurredAt ||
    !title
  ) {
    throw new SentryWebhookError(
      'Evento Sentry incompleto: event_id, issue_id, título e timestamp são obrigatórios.',
      400
    );
  }

  const incident: NormalizedIncident = {
    schema: 'hexaflow/incident/v1',
    source: 'sentry',
    sourceEventId,
    issueId,
    title,
    level: cleanText(event.level, 32) ?? 'unknown',
    occurredAt,
    stackFrames: collectStackFrames(event),
  };
  const release = cleanText(event.release, 256);
  const projectCandidate = stringId(event.project);
  const projectId =
    projectCandidate && /^\d{1,32}$/.test(projectCandidate) ? projectCandidate : undefined;
  if (release) incident.release = release;
  if (projectId) incident.projectId = projectId;
  return incident;
}
