import assert from 'node:assert/strict';
import test from 'node:test';
import { agentesFalsos, chamadoFalso, CodigoFalso, RESPOSTAS } from '../../testing/fakesItil';
import { pedidoDeMissao } from './pedidoDeMissao';
import { triarItil } from './triarItil';

const codigo = new CodigoFalso({ 'src/relatorio.ts': 'export function gerarRelatorio() {\n  return new Date().toISOString().slice(0, 10);\n}\n' });
const gatilhos = [{ caminhoContem: 'src/relatorio', motivo: 'Aprovação do financeiro.' }];
const chamado = chamadoFalso();
const dossieCom = (n3: object = {}, revisor: object = {}) =>
  triarItil(chamado, [], {
    agente: agentesFalsos({ n3: [{ ...RESPOSTAS.n3, ...n3 }], revisor: [{ ...RESPOSTAS.revisor, ...revisor }] }).agente, codigo, gatilhos,
  });

test('pedido leva causa, passos, aprovação e critérios, com chave estável', async () => {
  const { pedido, retiradas } = pedidoDeMissao(chamado, await dossieCom(), 'abc123');
  assert.match(pedido.objetivo, /^P1: Calcular a data no fuso local \(issue #10\)/);
  assert.match(pedido.objetivo, /src\/relatorio\.ts:2 /);
  assert.match(pedido.objetivo, /Aprovação do financeiro/);
  assert.deepEqual(pedido.criteriosAceite, RESPOSTAS.n3.criteriosDeAceite);
  assert.match(pedido.chaveSolicitacao, /^[a-zA-Z0-9._:-]{8,128}$/);
  assert.deepEqual(retiradas, []);
});

test('dossiê sem solução pronta não vira missão', async () => {
  const d = await dossieCom({}, { veredito: 'escalar', objecoes: ['Decidir a regra.'] });
  assert.throws(() => pedidoDeMissao(chamado, d, 'abc123'), /solução pronta/);
});

test('texto que proíbe deploy: linha acessória sai com aviso, passo é erro', async () => {
  const acessoria = pedidoDeMissao(chamado, await dossieCom({ testes: ['Validar sem deploy.', 'Relatório às 22h.'] }), 'abc123');
  assert.deepEqual(acessoria.retiradas, ['Validar sem deploy.']);
  assert.doesNotMatch(acessoria.pedido.objetivo, /deploy/);
  const passo = await dossieCom({ passos: [{ arquivo: 'src/relatorio.ts', mudanca: 'Não fazer deploy antes.', novo: false }] });
  assert.throws(() => pedidoDeMissao(chamado, passo, 'abc123'), /proíbe merge ou deploy/);
});

test('critério fora do limite do SMITH é erro, não corte silencioso', async () => {
  const longo = await dossieCom({ criteriosDeAceite: ['x'.repeat(301)] });
  assert.throws(() => pedidoDeMissao(chamado, longo, 'abc123'), /critérios/);
});
