import { BoundaryPreset } from './boundaryGuard';
import { DryPreset } from './dryAudit';
import { PrEvidenceInput } from './types';

export const BOUNDARY_PRESETS: BoundaryPreset[] = [
  {
    id: 'violation',
    label: 'Violação: ORM & HTTP no Core',
    filePath: 'src/core/domain/SyncAppointment.ts',
    code: `import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import { GoogleCalendarAdapter } from '../../adapters/GoogleCalendarAdapter';

export async function syncAppointment(tenantId: string, eventId: string) {
  const prisma = new PrismaClient();
  const row = await prisma.event.findUnique({ where: { id: eventId } });
  if (!row) return null;
  return axios.post('https://calendar.internal/sync', { tenantId, row });
}`,
  },
  {
    id: 'clean',
    label: 'Limpo: Ports & Adapters',
    filePath: 'src/core/domain/SyncAppointment.ts',
    code: `import type { CalendarPort } from '../ports/CalendarPort';
import type { EventRepositoryPort } from '../ports/EventRepositoryPort';

export async function syncAppointment(
  repo: EventRepositoryPort,
  calendar: CalendarPort,
  tenantId: string,
  eventId: string
) {
  const event = await repo.findByTenantAndId(tenantId, eventId);
  if (!event) return { status: 'not_found' as const };
  return calendar.publishSync(tenantId, event);
}`,
  },
  {
    id: 'waived',
    label: 'Exceção Versionada (Legado)',
    filePath: 'src/core/domain/LegacyBillingShim.ts',
    code: `import axios from 'axios';

// Adapter legado em migração gradual controlada por .hexaflow/exceptions.json
export async function fetchLegacyInvoice(invoiceId: string) {
  return axios.get(\`https://billing.internal/v1/invoices/\${invoiceId}\`);
}`,
  },
];

export const DRY_PRESETS: DryPreset[] = [
  {
    id: 'duplicated',
    label: 'Duplicado: Helpers Paralelos',
    code: `import crypto from 'node:crypto';

const processedEventIds = new Map<string, boolean>();

export async function handleWebhook(req: { headers: Record<string, string> }, rawBody: string) {
  if (!req.headers['x-tenant-id']) throw new Error('missing tenant');
  const sig = crypto.createHmac('sha256', 'secret').update(rawBody).digest('hex');
  for (let attempt = 0; attempt < 3; attempt++) {
    await new Promise((r) => setTimeout(r, 100 * 2 ** attempt));
  }
  return { sig, cacheSize: processedEventIds.size };
}`,
  },
  {
    id: 'canonical',
    label: 'Limpo: Contratos Canônicos',
    code: `import type { IdempotencyPort } from '../ports/IdempotencyPort';
import { verifyHmacSignature } from '../ports/WebhookSignatureVerifier';
import { withExponentialBackoff } from '../policies/RetryPolicy';
import { assertTenantScope } from '../policies/TenantScopeGuard';

export async function handleWebhook(
  idempotency: IdempotencyPort,
  tenantId: string,
  eventId: string,
  signature: string,
  rawBody: string
) {
  assertTenantScope(tenantId);
  verifyHmacSignature(rawBody, signature);
  if (await idempotency.alreadyProcessed(tenantId, eventId)) return { deduplicated: true };
  return withExponentialBackoff(() => idempotency.markProcessed(tenantId, eventId));
}`,
  },
];

export const PII_SAMPLE_PAYLOAD = `[2026-11-26T04:12:09Z] ERROR WebhookSyncWorker: falha ao sincronizar agenda
tenant_cnpj=12.345.678/0001-90
cliente_cpf=384.910.224-09
contato=mariana.silva@cliente-corp.com.br
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfOTAxIn0.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
db_url=postgresql://usuario_exemplo:SENHA_FICTICIA@db.exemplo.local:5432/banco_exemplo
aws_key=AKIAIOSFODNN7EXAMPLE`;

export const DEFAULT_PR_EVIDENCE_INPUT: PrEvidenceInput = {
  ticketId: 'OPS-422',
  title: 'fix(adapter): idempotency key no webhook de sincronismo',
  rootCause:
    'Retry concorrente do worker disparava dois eventos simultâneos sem verificação prévia no IdempotencyPort.',
  changedFiles: [
    'src/core/ports/IdempotencyPort.ts',
    'src/adapters/workers/WebhookSyncAdapter.ts',
    'tests/contracts/webhookIdempotency.test.ts',
  ],
  testsSummary: '28/28 testes unitários e contrato E2E aprovados em sandbox isolado',
  guardrailsPassed: [
    'boundary-guard: 0 violações no Core Domain',
    'dry-audit: reutilização de IdempotencyPort validada',
    'pii-redactor: 0 segredos ou PII no diff',
  ],
  autoMerge: false,
  requiredReviewers: ['@tech-lead', '@platform-security'],
};
