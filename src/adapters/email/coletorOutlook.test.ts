import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairAlertas } from './coletorOutlook';

const msg = (extra: Record<string, unknown>) => ({
  from: 'Cloudflare <noreply@notify.cloudflare.com>',
  subject: 'Limite diário do Workers excedido', preview: 'excedeu o limite https://x.y/z', ...extra,
});

test('mensagem sem data válida é descartada, sem inventar a data da coleta', () => {
  const json = JSON.stringify({ messages: [
    msg({ message_received_at: { utc: '2026-12-22T21:21:56Z' } }),
    msg({}),
    msg({ message_received_at: { utc: 'ontem' } }),
  ] });
  const alertas = extrairAlertas(json);
  assert.equal(alertas.length, 1);
  assert.equal(alertas[0].recebidoEm, '2026-12-22T21:21:56Z');
  assert.match(alertas[0].corpoTexto, /\[link removido\]/);
});

test('coletas repetidas da mesma mensagem sem data não geram linhas novas', () => {
  const json = JSON.stringify({ messages: [msg({})] });
  assert.deepEqual(extrairAlertas(json), extrairAlertas(json));
  assert.equal(extrairAlertas(json).length, 0);
});
