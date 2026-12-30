import test from 'node:test';
import assert from 'node:assert/strict';
import { nivelDaAcao, planejar } from './decisaoAlerta';
import { triarEmailDeAlerta } from './alertaEmail';

const excedido = triarEmailDeAlerta({
  remetente: 'noreply@notify.cloudflare.com',
  assunto: '[Ação necessária] Limite diário de solicitações do Workers excedido',
  corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers.',
  recebidoEm: '2026-12-22T21:21:56-03:00',
})!;

test('medir e reportar são automáticas; contingência pede aprovação', () => {
  const plano = planejar(excedido);
  assert.ok(plano.automaticas.some((a) => a.acao === 'medir-invocacoes-por-api'));
  assert.ok(plano.aguardandoAprovacao.some((a) => a.acao === 'subir-contingencia-fora-da-cota'));
  assert.equal(plano.notificarDona, true);
});

test('ação desconhecida nunca roda sozinha (gate fechado)', () => {
  assert.equal(nivelDaAcao('apagar-tudo').nivel, 'com-aprovacao');
  assert.equal(nivelDaAcao('contratar-plano-pago').nivel, 'com-aprovacao');
});

test('chave herdada do protótipo não vira ação automática', () => {
  for (const acao of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
    assert.equal(nivelDaAcao(acao).nivel, 'com-aprovacao', acao);
  }
});
