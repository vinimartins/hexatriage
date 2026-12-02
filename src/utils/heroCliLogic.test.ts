import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_CLI_PRESETS,
  README_STATUS_SNIPPET,
  getHeroCliPreset,
} from './heroCliLogic';

test('hero CLI presets expose copyable local CLI and Docker build/run commands', () => {
  const npxPreset = getHeroCliPreset('npx');
  assert.equal(npxPreset.mode, 'npx');
  assert.ok(npxPreset.command.startsWith('npx --yes tsx'));

  const dockerPreset = getHeroCliPreset('docker');
  assert.equal(dockerPreset.mode, 'docker');
  assert.ok(dockerPreset.command.startsWith('docker build -f docker/Dockerfile.app'));
  assert.ok(dockerPreset.command.includes('docker run --rm'));

  assert.equal(Object.keys(HERO_CLI_PRESETS).length, 2);
});

test('README snippet accurately describes the working inbox and unimplemented repair features', () => {
  assert.ok(README_STATUS_SNIPPET.includes('inbox Sentry self-hosted funcional'));
  assert.ok(README_STATUS_SNIPPET.includes('não estão implementados'));
  assert.ok(README_STATUS_SNIPPET.includes('interface local protegida por token'));
});
