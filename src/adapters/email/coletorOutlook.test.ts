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

const comData = { message_received_at: { utc: '2026-12-22T21:21:56Z' } };

test('Authentication-Results dos cabeçalhos (formato Graph) vira autenticacao; só o primeiro, do servidor que recebeu', () => {
  const json = JSON.stringify({ messages: [
    msg({ ...comData, internetMessageHeaders: [
      { name: 'Received', value: 'from mx' },
      { name: 'Authentication-Results', value: 'spf=pass smtp.mailfrom=notify.cloudflare.com; dkim=pass header.d=notify.cloudflare.com; dmarc=pass' },
      { name: 'authentication-results', value: 'hop anterior; dkim=fail' },
      { name: 'ARC-Authentication-Results', value: 'i=1; dkim=fail' },
    ] }),
    msg({ ...comData, internet_message_headers: [{ name: 'AUTHENTICATION-RESULTS', value: 'dkim=fail' }] }),
    msg(comData),
  ] });
  const [graph, snake, semCabecalho] = extrairAlertas(json);
  assert.match(graph.autenticacao ?? '', /^spf=pass .*dmarc=pass$/);
  assert.equal(snake.autenticacao, 'dkim=fail');
  assert.equal(semCabecalho.autenticacao, undefined);
  assert.equal('autenticacao' in semCabecalho, false); // linha do spool igual à de antes
});

test('do conector à triagem: DKIM aprovado verifica, reprovado descarta', async () => {
  const { triarCaixa } = await import('../../core/domain/alertaEmail');
  const cabecalho = (value: string) => ({ ...comData, internetMessageHeaders: [{ name: 'Authentication-Results', value }] });
  const aprovado = triarCaixa(extrairAlertas(JSON.stringify({ messages: [msg(cabecalho('dkim=pass header.d=notify.cloudflare.com'))] })));
  assert.equal(aprovado.length, 1);
  assert.equal(aprovado[0].remetenteVerificado, true);
  const forjado = triarCaixa(extrairAlertas(JSON.stringify({ messages: [msg(cabecalho('spf=fail; dkim=fail; dmarc=fail'))] })));
  assert.equal(forjado.length, 0);
});
