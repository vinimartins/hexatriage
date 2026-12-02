import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeHexagonalBoundaries,
  detectHexagonalLayer,
} from './boundaryGuard';
import { BOUNDARY_PRESETS } from './presets';
import { INITIAL_ARCH_EXCEPTIONS } from './feedbackLoop';

test('detectHexagonalLayer maps core-domain, ports, and adapters correctly', () => {
  assert.equal(detectHexagonalLayer('src/core/domain/Order.ts'), 'core-domain');
  assert.equal(detectHexagonalLayer('src/core/ports/PaymentPort.ts'), 'ports');
  assert.equal(detectHexagonalLayer('src/adapters/http/StripeAdapter.ts'), 'adapters');
});

test('boundary-guard blocks ORM, HTTP clients, and adapter imports inside core-domain', () => {
  const violationPreset = BOUNDARY_PRESETS.find((p) => p.id === 'violation')!;
  const result = analyzeHexagonalBoundaries(violationPreset.filePath, violationPreset.code);

  assert.equal(result.passed, false);
  assert.equal(result.exitCode, 1);
  assert.equal(result.violations.length, 3);
  assert.ok(result.violations.some((v) => v.importSpecifier === '@prisma/client'));
  assert.ok(result.violations.some((v) => v.importSpecifier === 'axios'));
});

test('boundary-guard passes when core-domain depends only on ports', () => {
  const cleanPreset = BOUNDARY_PRESETS.find((p) => p.id === 'clean')!;
  const result = analyzeHexagonalBoundaries(cleanPreset.filePath, cleanPreset.code);

  assert.equal(result.passed, true);
  assert.equal(result.exitCode, 0);
  assert.equal(result.violations.length, 0);
  assert.equal(result.checkedImportsCount, 2);
});

test('boundary-guard honors active time-bound exception and rejects expired exceptions', () => {
  const waivedPreset = BOUNDARY_PRESETS.find((p) => p.id === 'waived')!;

  const activeResult = analyzeHexagonalBoundaries(
    waivedPreset.filePath,
    waivedPreset.code,
    INITIAL_ARCH_EXCEPTIONS,
    '2026-11-26'
  );
  assert.equal(activeResult.passed, true);
  assert.equal(activeResult.exitCode, 0);
  assert.equal(activeResult.waivedViolations.length, 1);
  assert.equal(activeResult.waivedViolations[0].waivedByException?.id, 'EXC-2026-01');

  const expiredResult = analyzeHexagonalBoundaries(
    waivedPreset.filePath,
    waivedPreset.code,
    INITIAL_ARCH_EXCEPTIONS,
    '2027-01-15'
  );
  assert.equal(expiredResult.passed, false);
  assert.equal(expiredResult.exitCode, 1);
  assert.equal(expiredResult.violations.length, 1);
});

test('boundary-guard flags direct fetch() calls inside core-domain', () => {
  const result = analyzeHexagonalBoundaries(
    'src/core/domain/UserSync.ts',
    `export async function sync() { return fetch('https://api.example.com'); }`
  );
  assert.equal(result.passed, false);
  assert.equal(result.violations[0].ruleId, 'hexagonal/no-http-io-in-domain');
});
