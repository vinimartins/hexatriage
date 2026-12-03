import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePullRequestEvidence, PullRequestEvidence } from './pullRequestPolicy';

const VALID: PullRequestEvidence = {
  rootCauseAnalysis: 'Retry manual duplicado em PaymentService.',
  blastRadiusFiles: ['src/core/domain/payment.ts'],
  humanReviewRequired: true,
  autoMerge: false,
};

test('evidência completa é permitida', () => {
  assert.deepEqual(evaluatePullRequestEvidence(VALID), { allowed: true, violations: [] });
});

test('RCA vazio, Blast Radius vazio, revisão desligada e auto-merge são bloqueados', () => {
  const result = evaluatePullRequestEvidence({
    rootCauseAnalysis: '   ',
    blastRadiusFiles: [],
    humanReviewRequired: false,
    autoMerge: true,
  });
  assert.equal(result.allowed, false);
  assert.deepEqual(result.violations, [
    'missing_rca',
    'missing_blast_radius',
    'human_review_disabled',
    'auto_merge_enabled',
  ]);
});
