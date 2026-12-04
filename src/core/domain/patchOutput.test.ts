import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CHARS_PER_FILE, MAX_FILES_PER_PATCH, parsePatchOutput } from './patchOutput';

const permitidos = ['src/a.ts', 'src/b.ts'];

test('aceita patch válido, inclusive dentro de bloco Markdown', () => {
  const raw = '```json\n{"files":[{"path":"src/a.ts","content":"export const a = 2;"}]}\n```';
  assert.deepEqual(parsePatchOutput(raw, permitidos), [{ path: 'src/a.ts', content: 'export const a = 2;' }]);
});

test('recusa arquivo fora do contexto enviado', () => {
  const raw = '{"files":[{"path":"src/outro.ts","content":"x"}]}';
  assert.throws(() => parsePatchOutput(raw, permitidos), /fora do contexto/);
});

test('recusa caminho absoluto, traversal e caminho de unidade Windows', () => {
  for (const path of ['/etc/passwd', '../src/a.ts', 'src/../../x', 'C:/x']) {
    const raw = JSON.stringify({ files: [{ path, content: 'x' }] });
    assert.throws(() => parsePatchOutput(raw, [path]), /inválido/, path);
  }
});

test('recusa resposta que não é JSON sem ecoar o conteúdo', () => {
  const segredo = 'conteudo-sensivel-do-modelo';
  assert.throws(
    () => parsePatchOutput(segredo, permitidos),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, new RegExp(segredo));
      return /não é JSON/.test(error.message);
    }
  );
});

test('recusa lista vazia, arquivo repetido e excesso de arquivos', () => {
  assert.throws(() => parsePatchOutput('{"files":[]}', permitidos), /sem arquivos/);
  const repetido = '{"files":[{"path":"src/a.ts","content":"1"},{"path":"src/a.ts","content":"2"}]}';
  assert.throws(() => parsePatchOutput(repetido, permitidos), /repetido/);
  const muitos = JSON.stringify({
    files: Array.from({ length: MAX_FILES_PER_PATCH + 1 }, (_, i) => ({ path: 'src/a.ts', content: String(i) })),
  });
  assert.throws(() => parsePatchOutput(muitos, permitidos), /mais de/);
});

test('recusa conteúdo acima do limite por arquivo', () => {
  const raw = JSON.stringify({ files: [{ path: 'src/a.ts', content: 'x'.repeat(MAX_CHARS_PER_FILE + 1) }] });
  assert.throws(() => parsePatchOutput(raw, permitidos), /excede/);
});
