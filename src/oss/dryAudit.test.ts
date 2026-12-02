import test from 'node:test';
import assert from 'node:assert/strict';
import { auditDryCompliance } from './dryAudit';
import { DRY_PRESETS } from './presets';

test('dry-audit detects parallel HMAC, retry loop, and ad-hoc idempotency Map', () => {
  const duplicated = DRY_PRESETS.find((p) => p.id === 'duplicated')!;
  const result = auditDryCompliance(duplicated.code);

  assert.equal(result.passed, false);
  assert.equal(result.exitCode, 1);
  assert.ok(result.findings.length >= 3);
  assert.ok(result.findings.some((f) => f.canonicalTarget === 'WebhookSignatureVerifier'));
  assert.ok(result.findings.some((f) => f.canonicalTarget === 'IdempotencyPort'));
  assert.ok(result.findings.some((f) => f.canonicalTarget === 'RetryPolicy'));
});

test('dry-audit passes when canonical ports and policies are reused', () => {
  const canonical = DRY_PRESETS.find((p) => p.id === 'canonical')!;
  const result = auditDryCompliance(canonical.code);

  assert.equal(result.passed, true);
  assert.equal(result.exitCode, 0);
  assert.equal(result.findings.length, 0);
  assert.ok(result.canonicalImportsDetected.includes('IdempotencyPort'));
  assert.ok(result.canonicalImportsDetected.includes('WebhookSignatureVerifier'));
});
