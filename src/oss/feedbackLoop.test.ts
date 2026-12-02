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

test('buildModularQuickstart emits local CLI setup without GitHub Actions', () => {
  const singlePii = buildModularQuickstart(['pii-redactor']);
  assert.equal(
    singlePii.cliCommand,
    'npx --yes tsx .hexaflow-cli/cli/hexaflow.ts redact --verify-clean logs/'
  );
  assert.ok(singlePii.localSetupScript.includes('git clone --depth 1'));
  assert.ok(singlePii.localSetupScript.includes('redact --verify-clean logs/'));
  assert.doesNotMatch(singlePii.localSetupScript, /actions\/|\.github\/workflows/);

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
  assert.ok(allModules.localSetupScript.includes('check --only=boundary-guard,dry-audit'));
  assert.ok(allModules.localSetupScript.includes('evidence --input=.hexaflow/pr-evidence.json'));
});

test('FEEDBACK_LOOP_BUNDLES converts human review outcomes into versioned Git artifacts', () => {
  assert.equal(FEEDBACK_LOOP_BUNDLES.length, 3);
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === 'AGENTS.md'));
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === '.hexaflow/rules.json'));
  assert.ok(FEEDBACK_LOOP_BUNDLES.some((b) => b.targetFile === '.hexaflow/exceptions.json'));
});
