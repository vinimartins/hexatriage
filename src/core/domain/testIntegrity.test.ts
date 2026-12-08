import test from 'node:test';
import assert from 'node:assert/strict';
import { ehArquivoDeTeste, evaluateTestIntegrity } from './testIntegrity';

test('reconhece caminhos de teste comuns e ignora código de produção', () => {
  assert.equal(ehArquivoDeTeste('src/a.test.ts'), true);
  assert.equal(ehArquivoDeTeste('src/a.spec.jsx'), true);
  assert.equal(ehArquivoDeTeste('src/__tests__/a.ts'), true);
  assert.equal(ehArquivoDeTeste('tests/a.ts'), true);
  assert.equal(ehArquivoDeTeste('src/atestado.ts'), false);
  assert.equal(ehArquivoDeTeste('src/a.ts'), false);
});

test('arquivo de teste novo é aceito', () => {
  const resultado = evaluateTestIntegrity(
    [{ path: 'src/novo.test.ts', content: "test('a', () => {});" }],
    new Map()
  );
  assert.deepEqual(resultado, { allowed: true });
});

test('patch que esvazia arquivo de teste é recusado', () => {
  const resultado = evaluateTestIntegrity(
    [{ path: 'src/a.test.ts', content: ' \n' }],
    new Map([['src/a.test.ts', "test('a', () => {});"]])
  );
  assert.equal(resultado.allowed, false);
  assert.match(String(resultado.reason), /esvaziado/);
});

test('patch que reduz a quantidade de testes é recusado com contagem', () => {
  const original = "test('a', () => {});\ntest('b', () => {});";
  const resultado = evaluateTestIntegrity(
    [{ path: 'src/a.test.ts', content: "test('a', () => {});" }],
    new Map([['src/a.test.ts', original]])
  );
  assert.equal(resultado.allowed, false);
  assert.match(String(resultado.reason), /2 antes, 1 depois/);
});

test('.only é recusado mesmo mantendo a contagem', () => {
  const original = "test('a', () => {});\ntest('b', () => {});";
  const resultado = evaluateTestIntegrity(
    [{ path: 'src/a.test.ts', content: "test.only('a', () => {});\ntest('b', () => {});" }],
    new Map([['src/a.test.ts', original]])
  );
  assert.equal(resultado.allowed, false);
  assert.match(String(resultado.reason), /\.only/);
});

test('manter ou aumentar testes é aceito, inclusive describe e it', () => {
  const original = "describe('x', () => { test('a', () => {}); });";
  const resultado = evaluateTestIntegrity(
    [
      {
        path: 'src/a.test.ts',
        content: "describe('x', () => { it('a', () => {}); it('b', () => {}); });",
      },
    ],
    new Map([['src/a.test.ts', original]])
  );
  assert.deepEqual(resultado, { allowed: true });
});

test('arquivo de produção não entra na checagem', () => {
  const resultado = evaluateTestIntegrity(
    [{ path: 'src/a.ts', content: '' }],
    new Map([['src/a.ts', 'export const a = 1;']])
  );
  assert.deepEqual(resultado, { allowed: true });
});
