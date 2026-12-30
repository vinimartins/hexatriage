import assert from 'node:assert/strict';
import test from 'node:test';
import { chamadoFalso } from '../../testing/fakesItil';
import {
  aprovacoesExigidas,
  chamadoDeOrigem,
  chamadosParecidos,
  objetivoDoChamado,
  prioridadeDaMatriz,
  situacaoDaMeta,
  triarPorRegras,
} from './classificacaoItil';

test('matriz: só impacto alto com urgência alta vira P0', () => {
  assert.equal(prioridadeDaMatriz('alto', 'alto'), 'P0');
  assert.equal(prioridadeDaMatriz('alto', 'baixo'), 'P2');
  assert.equal(prioridadeDaMatriz('medio', 'alto'), 'P1');
  assert.equal(prioridadeDaMatriz('baixo', 'baixo'), 'P3');
});

test('objetivo ignora as instruções de processo que vêm depois', () => {
  const corpo = '## Objetivo\nTrocar o botão.\n\n## Limites\nNão bloqueie. Incidente fora do ar.';
  assert.equal(objetivoDoChamado(corpo), 'Trocar o botão.');
  assert.equal(objetivoDoChamado('Texto livre'), 'Texto livre');
});

test('pedido de funcionalidade não vira emergência por citar falha e pagamento no corpo', () => {
  const t = triarPorRegras(chamadoFalso({ titulo: 'P1: implementar agenda', corpo: 'Pagamento com falha impede e bloqueia a reserva.' }));
  assert.equal(t.pratica, 'mudanca');
  assert.equal(t.prioridade, 'P1');
  assert.equal(t.prioridadeDeclarada, 'P1');
});

test('incidente que derruba serviço essencial é P0 e explica por quê', () => {
  const t = triarPorRegras(chamadoFalso({ titulo: 'Incidente: login fora do ar', corpo: '' }));
  assert.equal(t.pratica, 'incidente');
  assert.equal(t.prioridade, 'P0');
  assert.equal(t.motivos.length, 3);
});

test('meta vencida depende da idade do chamado', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  assert.equal(situacaoDaMeta('2026-12-01T12:00:00Z', { respostaHoras: 1, solucaoHoras: 8 }, agora).vencida, true);
  assert.equal(situacaoDaMeta('2026-12-02T10:00:00Z', { respostaHoras: 1, solucaoHoras: 8 }, agora).vencida, false);
});

test('origem só existe quando o chamado se declara continuação', () => {
  assert.equal(chamadoDeOrigem(chamadoFalso({ titulo: 'Retomar a issue existente #7' })), 7);
  assert.equal(chamadoDeOrigem(chamadoFalso({ corpo: 'Relacionada à issue #7.' })), undefined);
  assert.equal(chamadoDeOrigem(chamadoFalso({ titulo: 'Retomar a issue #10' })), undefined);
});

test('parecidos exigem ao menos duas palavras em comum e nunca incluem o próprio', () => {
  const alvo = chamadoFalso();
  const outro = chamadoFalso({ numero: 11, titulo: 'Relatório com data errada' });
  const longe = chamadoFalso({ numero: 12, titulo: 'Trocar cor do botão' });
  assert.deepEqual(chamadosParecidos(alvo, [alvo, outro, longe]).map((c) => c.numero), [11]);
});

test('aprovação sai dos caminhos e não se repete', () => {
  const gatilhos = [{ caminhoContem: 'migrations/', motivo: 'Banco' }];
  assert.deepEqual(aprovacoesExigidas(['db/Migrations/1.sql', 'db/migrations/2.sql'], gatilhos), ['Banco']);
  assert.deepEqual(aprovacoesExigidas(['src/a.ts'], gatilhos), []);
});
