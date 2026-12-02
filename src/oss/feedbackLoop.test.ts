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
  assert.equal(
    singlePii.cliCommand,
    'npx --yes tsx .hexaflow-cli/cli/hexaflow.ts redact --verify-clean logs/'
  );
  assert.ok(singlePii.ciWorkflowYaml.includes('HexaFlow PII Redactor Gate'));
  assert.ok(singlePii.ciWorkflowYaml.includes('repository: vinimartins/hexatriage'));
  assert.equal(singlePii.ciWorkflowYaml.includes('HexaFlow Boundary Guard'), false);

  const parsedRules = JSON.parse(singlePii.rulesJson);
  assert.equal(parsedRules.autoMerge, false);
  assert.equal(parsedRules.piiRedactor.enabled, true);
  assert.equal(parsedRules.boundaryGuard.enabled, false);

  const allModules = buildModularQuickstart([
    'boundary-guard',
    'dry-audit',
    'pii-redactor',
    'pr-evidence',
  ]);
  assert.ok(allModules.cliCommand.includes('check --only=boundary-guard,dry-audit'));
  assert.ok(allModules.cliCommand.includes('redact --verify-clean logs/'));
  assert.ok(allModules.cliCommand.includes('evidence --input=.hexaflow/pr-evidence.json'));
  assert.ok(allModules.ciWorkflowYaml.includes('not independently verified'));
});

test('FEEDBACK_LOOP_BUNDLES converts human review outcomes into versioned Git artifacts', () => {
  assert.equal(FEEDBACK_LOOP_BUNDLES.length, 3);
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === 'AGENTS.md'));
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === '.hexaflow/rules.json'));
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === '.hexaflow/exceptions.json'));
});
