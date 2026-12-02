import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GITHUB_REPO,
  buildGitHubApiUrl,
  buildGitHubRepoUrl,
  fetchGitHubRepoStats,
  formatStarCount,
  normalizeGitHubRepoSlug,
  parseGitHubRepoPayload,
} from './githubStarsLogic';

test('normalizes repository slugs and builds valid GitHub URLs', () => {
  assert.equal(normalizeGitHubRepoSlug(' /octocat/hello-world/ '), 'octocat/hello-world');
  assert.equal(normalizeGitHubRepoSlug('invalid-slug'), DEFAULT_GITHUB_REPO);
  assert.equal(
    buildGitHubApiUrl('hexaflow-ops/core-open-source'),
    'https://api.github.com/repos/hexaflow-ops/core-open-source'
  );
  assert.equal(
    buildGitHubRepoUrl('hexaflow-ops/core-open-source'),
    'https://github.com/hexaflow-ops/core-open-source'
  );
});

test('parses valid GitHub API payloads and rejects invalid ones', () => {
  const parsed = parseGitHubRepoPayload(
    { stargazers_count: 1420, forks_count: 118, open_issues_count: 9 },
    'hexaflow-ops/core-open-source',
    '2026-11-26T10:00:00.000Z'
  );
  assert.deepEqual(parsed, {
    repoSlug: 'hexaflow-ops/core-open-source',
    stars: 1420,
    forks: 118,
    openIssues: 9,
    fetchedAtIso: '2026-11-26T10:00:00.000Z',
  });

  assert.equal(parseGitHubRepoPayload({ stargazers_count: 'NaN' }, 'hexaflow-ops/core-open-source'), null);
  assert.equal(parseGitHubRepoPayload(null, 'hexaflow-ops/core-open-source'), null);
  assert.equal(formatStarCount(1420), '1.420');
});

test('fetchGitHubRepoStats handles live 200 OK, 404, 403 rate limit, and network errors cleanly', async () => {
  const okResult = await fetchGitHubRepoStats(
    'hexaflow-ops/core-open-source',
    undefined,
    (async () =>
      new Response(JSON.stringify({ stargazers_count: 842, forks_count: 64, open_issues_count: 5 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
  );
  assert.equal(okResult.ok, true);
  if (okResult.ok) {
    assert.equal(okResult.stats.stars, 842);
    assert.equal(okResult.stats.forks, 64);
  }

  const notFound = await fetchGitHubRepoStats(
    'hexaflow-ops/core-open-source',
    undefined,
    (async () => new Response('Not Found', { status: 404 })) as typeof fetch
  );
  assert.equal(notFound.ok, false);
  if (!notFound.ok) {
    assert.equal(notFound.reason, 'not_found');
  }

  const rateLimited = await fetchGitHubRepoStats(
    'hexaflow-ops/core-open-source',
    undefined,
    (async () => new Response('Forbidden', { status: 403 })) as typeof fetch
  );
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) {
    assert.equal(rateLimited.reason, 'rate_limited');
  }

  const networkFail = await fetchGitHubRepoStats(
    'hexaflow-ops/core-open-source',
    undefined,
    (async () => {
      throw new Error('Network unreachable');
    }) as typeof fetch
  );
  assert.equal(networkFail.ok, false);
  if (!networkFail.ok) {
    assert.equal(networkFail.reason, 'network_error');
  }
});
