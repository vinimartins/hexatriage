import { DryAuditResult, DryFinding } from './types';

export interface DryPreset {
  id: 'duplicated' | 'canonical';
  label: string;
  code: string;
}

interface CanonicalRule {
  patternId: string;
  regex: RegExp;
  canonicalTarget: string;
  importExample: string;
  message: string;
}

const CANONICAL_RULES: CanonicalRule[] = [
  {
    patternId: 'dry/reuse-webhook-signature-verifier',
    regex: /\bcreateHmac\s*\(/,
    canonicalTarget: 'WebhookSignatureVerifier',
    importExample: "import { verifyHmacSignature } from '../ports/WebhookSignatureVerifier';",
    message: 'Reimplementação inline de assinatura HMAC; reutilize o contrato canônico WebhookSignatureVerifier.',
  },
  {
    patternId: 'dry/reuse-idempotency-port',
    regex: /\bnew\s+Map\s*<[^>]*>\s*\(\)|processedEventIds\s*\.\s*has\s*\(/,
    canonicalTarget: 'IdempotencyPort',
    importExample: "import type { IdempotencyPort } from '../ports/IdempotencyPort';",
    message: 'Controle ad-hoc de idempotência em memória; utilize IdempotencyPort para evitar duplicação entre workers.',
  },
  {
    patternId: 'dry/reuse-retry-policy',
    regex: /for\s*\([^)]*attempt\s*<\s*\d|setTimeout\s*\([^)]*2\s*\*\*\s*attempt/,
    canonicalTarget: 'RetryPolicy',
    importExample: "import { withExponentialBackoff } from '../policies/RetryPolicy';",
    message: 'Loop manual de retry/backoff detectado; centralize na policy canônica RetryPolicy.',
  },
  {
    patternId: 'dry/reuse-tenant-scope-guard',
    regex: /if\s*\(\s*!?\s*req\.headers\[['"]x-tenant-id['"]\]/,
    canonicalTarget: 'TenantScopeGuard',
    importExample: "import { assertTenantScope } from '../policies/TenantScopeGuard';",
    message: 'Validação manual de header de tenant; utilize TenantScopeGuard para consistência multi-tenant.',
  },
];

const CANONICAL_SYMBOLS = [
  'IdempotencyPort',
  'WebhookSignatureVerifier',
  'RetryPolicy',
  'withExponentialBackoff',
  'verifyHmacSignature',
  'TenantScopeGuard',
  'assertTenantScope',
];

const SYMBOL_TO_CANONICAL_PORT: Record<string, string> = {
  IdempotencyPort: 'IdempotencyPort',
  WebhookSignatureVerifier: 'WebhookSignatureVerifier',
  RetryPolicy: 'RetryPolicy',
  withExponentialBackoff: 'RetryPolicy',
  verifyHmacSignature: 'WebhookSignatureVerifier',
  TenantScopeGuard: 'TenantScopeGuard',
  assertTenantScope: 'TenantScopeGuard',
};

export const DEFAULT_CANONICAL_PORTS = [
  'IdempotencyPort',
  'WebhookSignatureVerifier',
  'RetryPolicy',
  'TenantScopeGuard',
];

export function auditDryCompliance(
  code: string,
  configuredCanonicalPorts: string[] = DEFAULT_CANONICAL_PORTS
): DryAuditResult {
  const configuredPorts = new Set(configuredCanonicalPorts);
  const activeRules = CANONICAL_RULES.filter((rule) =>
    configuredPorts.has(rule.canonicalTarget)
  );
  const activeSymbols = CANONICAL_SYMBOLS.filter((symbol) =>
    configuredPorts.has(SYMBOL_TO_CANONICAL_PORT[symbol])
  );
  const lines = code.split(/\r?\n/);
  const findings: DryFinding[] = [];
  const detectedCanonical = new Set<string>();

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;

    for (const symbol of activeSymbols) {
      if (line.includes(symbol)) {
        detectedCanonical.add(symbol);
      }
    }

    for (const rule of activeRules) {
      if (rule.regex.test(line)) {
        findings.push({
          line: index + 1,
          patternId: rule.patternId,
          canonicalTarget: rule.canonicalTarget,
          importExample: rule.importExample,
          message: rule.message,
          snippet: trimmed,
        });
      }
    }
  });

  const passed = findings.length === 0;
  return {
    exitCode: passed ? 0 : 1,
    passed,
    findings,
    canonicalImportsDetected: Array.from(detectedCanonical),
    reuseScoreLabel: passed
      ? `${detectedCanonical.size} contrato(s) canônico(s) reutilizado(s) · 0 duplicações`
      : `${findings.length} padrão(ões) duplicado(s) substituível(is) por contrato canônico`,
  };
}
