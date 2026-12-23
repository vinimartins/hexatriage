import test from 'node:test';
import assert from 'node:assert/strict';
import { triarCaixa, triarEmailDeAlerta } from './alertaEmail';

// Fixtures sintéticas no formato dos alertas reais de 22/12/2026
// (75% às 21:20 e limite excedido às 21:21 BRT), sem dados pessoais.
const alerta75 = {
  remetente: 'noreply@notify.cloudflare.com',
  assunto: '[Alerta] O uso diário de solicitações do Workers está em 75%',
  corpoTexto: 'Sua conta atingiu 75% do limite diário de solicitações para Workers e/ou Pages Functions.',
  recebidoEm: '2026-12-22T21:20:57-03:00',
};
const alertaExcedido = {
  remetente: 'noreply@notify.cloudflare.com',
  assunto: '[Ação necessária] Limite diário de solicitações do Workers excedido',
  corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers. Seus Workers podem estar falhando até que o limite seja redefinido.',
  recebidoEm: '2026-12-22T21:21:56-03:00',
};

test('75% vira aviso com ação de medir por API, sem sonda em rajada', () => {
  const triado = triarEmailDeAlerta(alerta75);
  assert.equal(triado?.severidade, 'aviso');
  assert.equal(triado?.percentualDoLimite, 75);
  assert.ok(triado?.acoes.includes('medir-invocacoes-por-api'));
  assert.ok(triado?.acoes.includes('nao-sondar-em-rajada'));
});

test('excedido vira crítico com contingência e limite 100 mil', () => {
  const triado = triarEmailDeAlerta(alertaExcedido);
  assert.equal(triado?.severidade, 'critico');
  assert.equal(triado?.limiteDiario, 100_000);
  assert.ok(triado?.acoes.includes('subir-contingencia-fora-da-cota'));
});

test('remetente fora da Cloudflare não tria, mesmo citando Workers', () => {
  assert.equal(triarEmailDeAlerta({ ...alertaExcedido, remetente: 'golpe@exemplo.test' }), undefined);
});

test('e-mail comum da Cloudflare sem cota não tria', () => {
  assert.equal(
    triarEmailDeAlerta({ remetente: 'noreply@notify.cloudflare.com', assunto: 'Novo login', corpoTexto: 'Login detectado.', recebidoEm: alerta75.recebidoEm }),
    undefined,
  );
});

test('dedupe: repetidos do mesmo limiar no dia viram um só', () => {
  const resultado = triarCaixa([alerta75, alerta75, alertaExcedido]);
  assert.equal(resultado.length, 2);
  assert.deepEqual(resultado.map((a) => a.severidade), ['aviso', 'critico']);
});

test('autenticação do remetente: reprovada descarta, aprovada verifica, ausente marca não verificado', () => {
  const triar = triarEmailDeAlerta;
  const base = {
    remetente: 'noreply@notify.cloudflare.com',
    assunto: 'Limite diário de solicitações do Workers excedido',
    corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers.',
    recebidoEm: '2026-12-22T21:21:56-03:00',
  };
  assert.equal(triar({ ...base, autenticacao: 'mx.example; spf=pass; dkim=fail header.d=cloudflare.com; dmarc=fail' }), undefined);
  assert.equal(triar({ ...base, autenticacao: 'mx.example; spf=softfail; dkim=none' }), undefined);
  assert.equal(triar({ ...base, autenticacao: 'mx.example; spf=pass; dkim=pass header.d=notify.cloudflare.com; dmarc=pass' })?.remetenteVerificado, true);
  assert.equal(triar({ ...base, autenticacao: 'mx.example; spf=pass; dkim=none' })?.remetenteVerificado, false);
  const semCabecalho = triar(base)!;
  assert.equal(semCabecalho.remetenteVerificado, false);
  assert.match(semCabecalho.resumo, /remetente não verificado/i);
});
