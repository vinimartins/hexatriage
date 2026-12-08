import test from 'node:test';
import assert from 'node:assert/strict';
import { SandboxOps, SandboxRunner } from './sandboxRunner';

function operacoes(overrides: Partial<SandboxOps> = {}) {
  const log: string[] = [];
  const ops: SandboxOps = {
    prepareWorkspace: async () => {
      log.push('prepare');
      return '/tmp/ws-teste';
    },
    writeFile: async (_dir, path) => {
      log.push(`write:${path}`);
    },
    runTests: async () => {
      log.push('tests');
      return { exitCode: 0, output: 'ok' };
    },
    removeWorkspace: async () => {
      log.push('remove');
    },
    ...overrides,
  };
  return { ops, log };
}

const patch = [{ path: 'src/a.ts', content: 'export const a = 2;' }];

test('aplica patch na cópia, roda testes e remove o workspace', async () => {
  const { ops, log } = operacoes();
  const r = await new SandboxRunner(ops, { testCommand: ['npm', 'test'] }).verify(patch);
  assert.equal(r.passed, true);
  assert.deepEqual(log, ['prepare', 'write:src/a.ts', 'tests', 'remove']);
});

test('falha de teste devolve passed false com código de saída', async () => {
  const { ops } = operacoes({ runTests: async () => ({ exitCode: 1, output: 'AssertionError: x' }) });
  const r = await new SandboxRunner(ops, { testCommand: ['npm', 'test'] }).verify(patch);
  assert.equal(r.passed, false);
  assert.match(r.summary, /código 1/);
  assert.match(r.summary, /AssertionError/);
});

test('timeout conta como falha', async () => {
  const { ops } = operacoes({ runTests: async () => ({ exitCode: 1, output: '', timedOut: true }) });
  const r = await new SandboxRunner(ops, { testCommand: ['npm', 'test'] }).verify(patch);
  assert.equal(r.passed, false);
  assert.match(r.summary, /tempo limite/);
});

test('workspace é removido mesmo quando a escrita falha', async () => {
  const { ops, log } = operacoes({
    writeFile: async () => {
      throw new Error('disco cheio');
    },
  });
  await assert.rejects(new SandboxRunner(ops, { testCommand: ['npm', 'test'] }).verify(patch), /disco cheio/);
  assert.equal(log.at(-1), 'remove');
});

test('caminho inseguro é recusado antes de preparar qualquer workspace', async () => {
  const { ops, log } = operacoes();
  await assert.rejects(
    new SandboxRunner(ops, { testCommand: ['npm', 'test'] }).verify([{ path: '../../etc/x', content: 'x' }]),
    /inseguro/
  );
  assert.deepEqual(log, []);
});

test('saída enviada de volta é limitada ao final do texto', async () => {
  const longa = 'a'.repeat(5000) + 'FIM';
  const { ops } = operacoes({ runTests: async () => ({ exitCode: 1, output: longa }) });
  const r = await new SandboxRunner(ops, { testCommand: ['npm', 'test'], maxOutputChars: 100 }).verify(patch);
  assert.ok(r.summary.endsWith('FIM'));
  assert.ok(r.summary.length < 300);
});

test('comando de teste vazio é recusado na construção', () => {
  const { ops } = operacoes();
  assert.throws(() => new SandboxRunner(ops, { testCommand: [] }), /ausente/);
});

test('várias verificações rodam na ordem e o resumo lista todas', async () => {
  const vistos: string[][] = [];
  const { ops } = operacoes({
    runTests: async (_dir, command) => {
      vistos.push(command);
      return { exitCode: 0, output: 'ok' };
    },
  });
  const r = await new SandboxRunner(ops, {
    commands: [
      { name: 'lint', command: ['npm', 'run', 'lint'] },
      { name: 'testes', command: ['npm', 'test'] },
    ],
  }).verify(patch);
  assert.equal(r.passed, true);
  assert.deepEqual(vistos, [['npm', 'run', 'lint'], ['npm', 'test']]);
  assert.match(r.summary, /lint, testes/);
});

test('primeira verificação que falha interrompe as seguintes', async () => {
  const vistos: string[] = [];
  const { ops } = operacoes({
    runTests: async (_dir, command) => {
      vistos.push(command[0]);
      return command[0] === 'lint'
        ? { exitCode: 2, output: 'erro de lint' }
        : { exitCode: 0, output: 'ok' };
    },
  });
  const r = await new SandboxRunner(ops, {
    commands: [
      { name: 'lint', command: ['lint'] },
      { name: 'testes', command: ['testes'] },
    ],
  }).verify(patch);
  assert.equal(r.passed, false);
  assert.deepEqual(vistos, ['lint']);
  assert.match(r.summary, /Verificação lint falhou \(código 2\)/);
  assert.match(r.summary, /erro de lint/);
});

test('timeout de uma verificação nomeia qual estourou', async () => {
  const { ops } = operacoes({ runTests: async () => ({ exitCode: 1, output: '', timedOut: true }) });
  const r = await new SandboxRunner(ops, {
    commands: [{ name: 'typecheck', command: ['tsc'] }],
  }).verify(patch);
  assert.equal(r.passed, false);
  assert.match(r.summary, /typecheck excedeu o tempo limite/);
});

test('tempo limite por verificação tem precedência sobre o geral', async () => {
  const tempos: number[] = [];
  const { ops } = operacoes({
    runTests: async (_dir, _command, timeoutMs) => {
      tempos.push(timeoutMs);
      return { exitCode: 0, output: '' };
    },
  });
  await new SandboxRunner(ops, {
    timeoutMs: 111,
    commands: [
      { name: 'rápida', command: ['a'], timeoutMs: 5 },
      { name: 'padrão', command: ['b'] },
    ],
  }).verify(patch);
  assert.deepEqual(tempos, [5, 111]);
});

test('configurações inválidas de verificação são recusadas', () => {
  const { ops } = operacoes();
  assert.throws(() => new SandboxRunner(ops, { commands: [{ name: ' ', command: ['a'] }] }), /sem nome/);
  assert.throws(() => new SandboxRunner(ops, { commands: [{ name: 'a', command: [] }] }), /sem comando válido/);
  assert.throws(
    () => new SandboxRunner(ops, { commands: [{ name: 'a', command: ['x'], timeoutMs: 0 }] }),
    /Tempo limite inválido/
  );
  const repetidas = Array.from({ length: 11 }, (_, i) => ({ name: `c${i}`, command: ['x'] }));
  assert.throws(() => new SandboxRunner(ops, { commands: repetidas }), /no máximo 10/);
  assert.throws(
    () => new SandboxRunner(ops, { commands: [{ name: 'a', command: ['x'] }, { name: 'a', command: ['y'] }] }),
    /repetida/
  );
});
