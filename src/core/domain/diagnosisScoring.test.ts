import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EvalCase,
  normalizarTexto,
  pontuarCaso,
  resultadoComErro,
  resumirAvaliacao,
  validarCaso,
  validarConjunto,
  parseLimite,
  pontuarRanking,
} from './diagnosisScoring';

const casoBase: EvalCase = {
  id: 'caso-1',
  chamado: { id: 'C-1', title: 't', description: 'd' },
  arquivos: [
    { path: 'a.ts', content: '' },
    { path: 'b.ts', content: '' },
  ],
  arquivoEsperado: 'a.ts',
  palavrasCausa: ['duplic', 'fuso'],
};

test('caso passa só com arquivo certo e causa com palavra-chave', () => {
  const r = pontuarCaso(casoBase, { rootCause: 'Soma duplicada dos itens', blastRadiusFiles: ['a.ts'] });
  assert.equal(r.passou, true);
});

test('acentos e maiúsculas não impedem o reconhecimento da causa', () => {
  assert.equal(normalizarTexto('Léxico ÚNICO'), 'lexico unico');
  const caso = { ...casoBase, palavrasCausa: ['lexico'] };
  assert.equal(pontuarCaso(caso, { rootCause: 'Ordenação LÉXICO', blastRadiusFiles: ['a.ts'] }).passou, true);
});

test('arquivo errado reprova mesmo com causa correta', () => {
  const r = pontuarCaso(casoBase, { rootCause: 'duplicado', blastRadiusFiles: ['b.ts'] });
  assert.equal(r.arquivoOk, false);
  assert.equal(r.passou, false);
});

test('causa vaga reprova mesmo com arquivo certo', () => {
  const r = pontuarCaso(casoBase, { rootCause: 'algo deu errado', blastRadiusFiles: ['a.ts'] });
  assert.equal(r.causaOk, false);
  assert.equal(r.passou, false);
});

test('erro do provedor conta como reprovação com mensagem', () => {
  const r = resultadoComErro(casoBase, 'HTTP 402');
  assert.equal(r.passou, false);
  assert.equal(r.erro, 'HTTP 402');
});

test('resumo calcula taxa de aprovação', () => {
  const resumo = resumirAvaliacao([
    { id: 'a', arquivoOk: true, causaOk: true, passou: true },
    { id: 'b', arquivoOk: false, causaOk: true, passou: false },
    { id: 'c', arquivoOk: true, causaOk: true, passou: true },
    { id: 'd', arquivoOk: true, causaOk: false, passou: false },
  ]);
  assert.deepEqual(resumo, { total: 4, aprovados: 2, taxa: 0.5 });
  assert.deepEqual(resumirAvaliacao([]), { total: 0, aprovados: 0, taxa: 0 });
});

test('validação aponta caso sem arquivo esperado ou sem distração', () => {
  assert.deepEqual(validarCaso(casoBase), []);
  assert.match(validarCaso({ ...casoBase, arquivoEsperado: 'inexistente.ts' }).join(';'), /não está no contexto/);
  assert.match(validarCaso({ ...casoBase, arquivos: [casoBase.arquivos[0]] }).join(';'), /distração/);
});

test('conjunto de avaliação versionado tem 10 casos válidos e ids únicos', () => {
  const dados = JSON.parse(readFileSync('evals/casos-sinteticos.json', 'utf8')) as { casos: EvalCase[] };
  assert.equal(dados.casos.length, 10);
  assert.equal(new Set(dados.casos.map((c) => c.id)).size, 10);
  const problemas = dados.casos.flatMap(validarCaso);
  assert.deepEqual(problemas, []);
});

test('ranking aceita causa e arquivo na terceira hipótese, mas não mistura posições', () => {
  const errado = { rootCause: 'outra causa', blastRadiusFiles: ['a.ts'] };
  const causa = { rootCause: 'duplicado', blastRadiusFiles: ['b.ts'] };
  const certo = { rootCause: 'duplicado', blastRadiusFiles: ['a.ts'] };
  assert.equal(pontuarRanking(casoBase, [errado, causa]).passou, false);
  assert.equal(pontuarRanking(casoBase, [errado, causa, certo]).rank, 3);
  assert.equal(pontuarRanking(casoBase, [errado, causa, errado, certo]).passou, false);
});
test('dataset rejeita vazio, formas inválidas, IDs e caminhos duplicados', () => {
  for (const raw of [null, [], [null], [{...casoBase, chamado:null}], [{...casoBase, palavrasCausa:[' ']}], [{...casoBase, arquivos:[null,null]}], [{...casoBase, arquivos:[casoBase.arquivos[0],casoBase.arquivos[0]]}], [casoBase, casoBase]]) {
    assert.ok(validarConjunto(raw).length > 0);
  }
  assert.deepEqual(validarConjunto([casoBase]), []);
});
test('limite inválido não é truncado nem promove uma amostra a conjunto completo', () => {
  for (const raw of ['0','-1','1.5','2x','NaN','Infinity','11','']) assert.throws(() => parseLimite(raw,10));
  assert.equal(parseLimite(undefined,10),10);
  assert.equal(parseLimite('1',10),1);
});
