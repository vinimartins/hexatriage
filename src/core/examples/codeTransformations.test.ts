import test from 'node:test';
import assert from 'node:assert/strict';
import { CODE_TRANSFORMATIONS, getCodeTransformationByTier } from './codeTransformations';

test('exemplos de transformação cobrem os níveis N1, N2 e N3 com código antes e depois', () => {
  assert.deepEqual(
    CODE_TRANSFORMATIONS.map((item) => item.tier),
    ['N1', 'N2', 'N3']
  );
  for (const item of CODE_TRANSFORMATIONS) {
    assert.ok(item.beforeCode.length > 0, `${item.tier} sem código "antes"`);
    assert.ok(item.afterCode.length > 0, `${item.tier} sem código "depois"`);
    assert.equal(getCodeTransformationByTier(item.tier), item);
  }
});
