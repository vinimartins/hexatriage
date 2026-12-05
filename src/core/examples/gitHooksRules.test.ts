import test from 'node:test';
import assert from 'node:assert/strict';
import { getGitHookScenario, summarizeHookOutcomes } from './gitHooksRules';

test('returns clean and violation git hook scenarios with accurate exit codes', () => {
  const clean = getGitHookScenario('clean');
  assert.equal(clean.exitCode, 0);
  assert.deepEqual(summarizeHookOutcomes(clean), { passed: 4, blocked: 0, total: 4 });

  const violation = getGitHookScenario('violation');
  assert.equal(violation.exitCode, 1);
  assert.deepEqual(summarizeHookOutcomes(violation), { passed: 0, blocked: 4, total: 4 });
});

test('falls back safely to clean hook scenario for unknown ids', () => {
  const fallback = getGitHookScenario('invalid' as never);
  assert.equal(fallback.id, 'clean');
  assert.equal(fallback.hooks.length, 4);
});
