import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrEvidenceReport } from './prEvidence';
import { DEFAULT_PR_EVIDENCE_INPUT } from './presets';

test('pr-evidence generates valid Markdown and exit 0 when autoMerge is false and fields are complete', () => {
  const report = buildPrEvidenceReport(DEFAULT_PR_EVIDENCE_INPUT);

  assert.equal(report.valid, true);
  assert.equal(report.exitCode, 0);
  assert.equal(report.blastRadiusTier, 'Moderado (3–5 arquivos)');
  assert.ok(report.markdown.includes('## [OPS-422]'));
  assert.ok(report.markdown.includes('`auto_merge`: `false`'));
});

test('pr-evidence enforces policy/zero-auto-merge and blocks autoMerge=true', () => {
  const report = buildPrEvidenceReport({
    ...DEFAULT_PR_EVIDENCE_INPUT,
    autoMerge: true,
    rootCause: 'curta',
  });

  assert.equal(report.valid, false);
  assert.equal(report.exitCode, 1);
  assert.ok(report.errors.some((e) => e.ruleId === 'policy/zero-auto-merge'));
  assert.ok(report.errors.some((e) => e.ruleId === 'rca/require-root-cause'));
});
