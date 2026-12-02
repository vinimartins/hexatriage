import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_OPEN_SOURCE_REPO,
  PIPELINE_STATUS_CHANNELS,
  countHealthyChecks,
  getCicdCheckById,
  getPipelineChannel,
} from './pipelineStatusLogic';

test('returns requested pipeline channel and falls back safely', () => {
  const sandbox = getPipelineChannel('sandbox-n3');
  assert.equal(sandbox.branch, 'sandbox/ops-422-verify');
  assert.equal(sandbox.repoHref, 'https://github.com/vinimartins/hexatriage');
  assert.equal(sandbox.repoSlug, CORE_OPEN_SOURCE_REPO.slug);

  const fallback = getPipelineChannel('unknown' as never);
  assert.equal(fallback.id, PIPELINE_STATUS_CHANNELS[0].id);
});

test('counts healthy CI/CD checks accurately for every channel', () => {
  for (const channel of PIPELINE_STATUS_CHANNELS) {
    const counts = countHealthyChecks(channel);
    assert.equal(counts.total, 4);
    assert.equal(counts.healthy, 4);
  }
});

test('selects matching CI/CD check and falls back to first check', () => {
  const mainChannel = getPipelineChannel('core-main');
  const dryCheck = getCicdCheckById(mainChannel, 'dry-contract');
  assert.equal(dryCheck.title, 'Suite Hexagonal & DRY');
  assert.equal(dryCheck.status, 'passed');

  const fallbackCheck = getCicdCheckById(mainChannel, 'missing-id');
  assert.equal(fallbackCheck.id, mainChannel.checks[0].id);
});
