import test from 'node:test';
import assert from 'node:assert/strict';
import { triarMedicaoDeCota } from './cotaMedida';
import { triarEmailDeAlerta } from './alertaEmail';

const medicao = (total: number, medidoEm = '2026-12-23T14:00:00.000Z') => ({
  total, limite: 100_000, medidoEm, maiores: [{ chave: 'worker:api-gateway', requisicoes: Math.round(total * 0.8) }],
});

test('abaixo de 75% não vira alerta', () => {
  assert.equal(triarMedicaoDeCota(medicao(74_999)), undefined);
});

test('limiares 75%, 90% e excedido com severidade, chave por dia UTC e fonte verificada', () => {
  const aviso = triarMedicaoDeCota(medicao(76_000))!;
  assert.equal(aviso.severidade, 'aviso');
  assert.equal(aviso.chaveDedupe, 'cloudflare:workers-cota-diaria:75%:2026-12-23');
  assert.equal(aviso.remetenteVerificado, true);
  assert.equal(aviso.percentualDoLimite, 76);
  assert.equal(aviso.limiteDiario, 100_000);
  assert.match(aviso.resumo, /76\.000 de 100\.000/);
  assert.match(aviso.resumo, /worker:api-gateway/);
  assert.ok(aviso.acoes.includes('identificar-maior-consumidor'));

  const critico = triarMedicaoDeCota(medicao(93_000))!;
  assert.equal(critico.severidade, 'critico');
  assert.equal(critico.chaveDedupe, 'cloudflare:workers-cota-diaria:90%:2026-12-23');

  const excedido = triarMedicaoDeCota(medicao(100_000, '2026-12-23T23:59:00.000Z'))!;
  assert.equal(excedido.severidade, 'critico');
  assert.equal(excedido.chaveDedupe, 'cloudflare:workers-cota-diaria:excedido:2026-12-23');
  assert.ok(excedido.acoes.includes('subir-contingencia-fora-da-cota'));
});

test('mesmas ações do alerta por e-mail (gates idênticos para as duas fontes)', () => {
  const porEmail = triarEmailDeAlerta({
    remetente: 'noreply@notify.cloudflare.com',
    assunto: 'Limite diário de solicitações do Workers excedido',
    corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers.',
    recebidoEm: '2026-12-23T22:00:00Z',
  })!;
  const medido = triarMedicaoDeCota(medicao(100_500, '2026-12-23T22:00:00.000Z'))!;
  assert.deepEqual(medido.acoes, porEmail.acoes);
  assert.equal(medido.chaveDedupe, porEmail.chaveDedupe); // e-mail + medição = um alerta só
});

test('medição inválida não vira alerta', () => {
  assert.equal(triarMedicaoDeCota({ ...medicao(90_000), limite: 0 }), undefined);
  assert.equal(triarMedicaoDeCota({ ...medicao(Number.NaN) }), undefined);
  assert.equal(triarMedicaoDeCota({ ...medicao(90_000), medidoEm: 'ontem' }), undefined);
});
