import test from 'node:test';
import assert from 'node:assert/strict';
import { lerArgumento } from './args';

test('argumento presente devolve o valor; ausente devolve undefined', () => {
  assert.equal(lerArgumento(['--repo', 'a/b'], '--repo'), 'a/b');
  assert.equal(lerArgumento(['--spool', 'x'], '--repo'), undefined);
});

test('argumento sem valor (último ou seguido de outra opção) falha com mensagem clara', () => {
  assert.throws(() => lerArgumento(['--spool', 'x', '--repo'], '--repo'), /--repo precisa de um valor/);
  assert.throws(() => lerArgumento(['--medicao', '--coletar'], '--medicao'), /--medicao precisa de um valor/);
});
