import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar, correlacionar } from './correlacaoMissao';
import { triarEmailDeAlerta } from './alertaEmail';

const excedido = triarEmailDeAlerta({
  remetente: 'noreply@notify.cloudflare.com',
  assunto: '[Ação necessária] Limite diário de solicitações do Workers excedido',
  corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers.',
  recebidoEm: '2026-12-22T21:21:56-03:00',
})!;

const candidatas = [
  { numero: 1486, titulo: '[P0] Hotel: API reserva independente da cota do Cloudflare Workers (429/1027)', estado: 'aberta' as const, rotulos: ['P0'], url: 'https://github.com/vinimanara/sistema-aeepet/issues/1486' },
  { numero: 1480, titulo: 'Isolar staging da cota de produção do Cloudflare', estado: 'aberta' as const, rotulos: [], url: 'https://github.com/vinimanara/sistema-aeepet/issues/1480' },
  { numero: 999, titulo: 'Ajustar cor do botão do cadastro', estado: 'aberta' as const, rotulos: [], url: 'https://github.com/vinimanara/sistema-aeepet/issues/999' },
];

test('alerta de cota correlaciona com #1486 e reativa, sem duplicar', () => {
  const veredito = avaliar(excedido, candidatas);
  assert.equal(veredito.problema, true);
  assert.equal(veredito.conectarSmith, true);
  assert.equal(veredito.rotaSmith, 'reativar-existente');
  assert.equal(veredito.missaoExistente?.missao.numero, 1486);
  assert.equal(correlacionar(excedido, candidatas).some((c) => c.missao.numero === 999), false);
});

test('sem missão aberta pertinente, rota é abrir nova', () => {
  const veredito = avaliar(excedido, candidatas.map((c) => ({ ...c, estado: 'fechada' as const })));
  assert.equal(veredito.rotaSmith, 'abrir-nova');
});
