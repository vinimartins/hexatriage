import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_LOOP_BUNDLES,
  OSS_MODULES,
  buildModularQuickstart,
} from './feedbackLoop';

test('OSS_MODULES exposes the 4 independent HexaFlow modules', () => {
  assert.equal(OSS_MODULES.length, 4);
  assert.deepEqual(
    OSS_MODULES.map((m) => m.id),
    ['boundary-guard', 'dry-audit', 'pii-redactor', 'pr-evidence']
  );
});

test('buildModularQuickstart emits standalone CLI and CI workflow for single module adoption', () => {
  const singlePii = buildModularQuickstart(['pii-redactor']);
  assert.equal(singlePii.cliCommand, 'npx tsx cli/hexaflow.ts redact logs/incidente.log');
  assert.ok(singlePii.ciWorkflowYaml.includes('HexaFlow PII Redactor Gate'));
  assert.equal(singlePii.ciWorkflowYaml.includes('HexaFlow Boundary Guard'), false);

  const parsedRules = JSON.parse(singlePii.rulesJson);
  assert.equal(parsedRules.autoMerge, false);
  assert.equal(parsedRules.piiRedactor.enabled, true);
  assert.equal(parsedRules.boundaryGuard.enabled, false);
});

test('FEEDBACK_LOOP_BUNDLES converts human review outcomes into versioned Git artifacts', () => {
  assert.equal(FEEDBACK_LOOP_BUNDLES.length, 3);
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === 'AGENTS.md'));
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === '.hexaflow/rules.json'));
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === '.hexaflow/exceptions.json'));
});
