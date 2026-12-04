import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FilaArquivoJson, validarItens } from './filaArquivoJson';

async function arquivos(conteudo: unknown) {
  const dir = await mkdtemp(join(tmpdir(), 'fila-'));
  const entrada = join(dir, 'entrada.json');
  await writeFile(entrada, JSON.stringify(conteudo));
  return { entrada, resultados: join(dir, 'resultados.jsonl') };
}

test('pendentes devolve os itens e pula os já registrados', async () => {
  const { entrada, resultados } = await arquivos({
    pendentes: [
      { ticketId: 'a', candidatePaths: ['src/a.ts'] },
      { ticketId: 'b', candidatePaths: ['src/b.ts'] },
    ],
  });
  const fila = new FilaArquivoJson(entrada, resultados);
  assert.equal((await fila.pendentes(10)).length, 2);
  await fila.registrar({ ticketId: 'a', status: 'planejado', detalhe: 'ok' });
  const restantes = await fila.pendentes(10);
  assert.deepEqual(restantes.map((i) => i.ticketId), ['b']);
});

test('registrar anexa uma linha JSON por resultado', async () => {
  const { entrada, resultados } = await arquivos({ pendentes: [] });
  const fila = new FilaArquivoJson(entrada, resultados);
  await fila.registrar({ ticketId: 'x', status: 'escalado', detalhe: 'motivo' });
  await fila.registrar({ ticketId: 'y', status: 'erro', detalhe: 'falha' });
  const linhas = (await readFile(resultados, 'utf8')).trim().split('\n');
  assert.equal(linhas.length, 2);
  assert.equal(JSON.parse(linhas[1]).ticketId, 'y');
});

test('entrada inválida interrompe a leitura: caminho inseguro e campos faltando', () => {
  assert.throws(() => validarItens({}), /esperado/);
  assert.throws(() => validarItens({ pendentes: [{ candidatePaths: [] }] }), /ticketId/);
  assert.throws(() => validarItens({ pendentes: [{ ticketId: 'a', candidatePaths: ['../fora.ts'] }] }), /inseguro/);
  assert.throws(() => validarItens({ pendentes: [{ ticketId: 'a', candidatePaths: 'src/a.ts' }] }), /lista/);
});
