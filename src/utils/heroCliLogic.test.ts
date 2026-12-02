import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_CLI_PRESETS,
  README_MANIFESTO_SNIPPET,
  getHeroCliPreset,
} from './heroCliLogic';

test('hero CLI presets expose copyable npx and docker run commands', () => {
  const npxPreset = getHeroCliPreset('npx');
  assert.equal(npxPreset.mode, 'npx');
  assert.ok(npxPreset.command.startsWith('npx '));

  const dockerPreset = getHeroCliPreset('docker');
  assert.equal(dockerPreset.mode, 'docker');
  assert.ok(dockerPreset.command.startsWith('docker run '));

  assert.equal(Object.keys(HERO_CLI_PRESETS).length, 2);
});

test('README manifesto snippet covers self-healing, Ollama/BYOK, and zero lock-in', () => {
  assert.ok(README_MANIFESTO_SNIPPET.includes('Engenharia que se auto-repara em produção.'));
  assert.ok(README_MANIFESTO_SNIPPET.includes('Ollama'));
  assert.ok(README_MANIFESTO_SNIPPET.includes('BYOK'));
  assert.ok(README_MANIFESTO_SNIPPET.includes('Zero lock-in'));
});
