import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSplitDiffRows, PrDiffLine } from './diffView';

test('blocos de remoção e adição viram pares, com células vazias quando desbalanceados', () => {
  const lines: PrDiffLine[] = [
    { type: 'context', oldLine: 1, newLine: 1, code: 'import x;' },
    { type: 'remove', oldLine: 2, code: 'a();' },
    { type: 'remove', oldLine: 3, code: 'b();' },
    { type: 'add', newLine: 2, code: 'c();' },
  ];
  const rows = buildSplitDiffRows(lines);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].left, lines[0]);
  assert.equal(rows[0].right, lines[0]);
  assert.equal(rows[1].left, lines[1]);
  assert.equal(rows[1].right, lines[3]);
  assert.equal(rows[2].left, lines[2]);
  assert.equal(rows[2].right, null);
});

test('diff vazio gera nenhuma linha', () => {
  assert.deepEqual(buildSplitDiffRows([]), []);
});
