import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_TELEMETRY_BY_WINDOW,
  formatTelemetryCounter,
  getTelemetrySnapshot,
} from './openCoreDashboardLogic';

test('returns base telemetry metrics accurately for each timeframe window', () => {
  const snap24h = getTelemetrySnapshot('24h', 0);
  assert.equal(snap24h.pullRequestsProcessed, 148);
  assert.equal(snap24h.lintRulesApplied, 1420);
  assert.equal(snap24h.governanceStatus, 'Zero Auto-Merge · Ativo');

  const snap30d = getTelemetrySnapshot('30d', 0);
  assert.equal(snap30d.pullRequestsProcessed, 3840);
  assert.equal(snap30d.lintRulesApplied, 37410);
});

test('advances live telemetry counters and rotates orchestrator events deterministically', () => {
  const base = BASE_TELEMETRY_BY_WINDOW['24h'];
  const tick1 = getTelemetrySnapshot('24h', 1);
  const tick2 = getTelemetrySnapshot('24h', 2);

  assert.equal(tick1.pullRequestsProcessed, base.pullRequestsProcessed + 1);
  assert.equal(tick1.lintRulesApplied, base.lintRulesApplied + 9);
  assert.equal(tick2.pullRequestsProcessed, base.pullRequestsProcessed + 2);
  assert.equal(tick2.dryReuseCount, base.dryReuseCount + 1);
  assert.equal(tick1.events.length, 3);
  assert.notEqual(tick1.events[0].ticket, base.events[0].ticket);
  assert.equal(tick1.hourlyPrBars.length, base.hourlyPrBars.length);
});

test('formats Brazilian thousands separators cleanly', () => {
  assert.equal(formatTelemetryCounter(3840), '3.840');
  assert.equal(formatTelemetryCounter(37410), '37.410');
});
