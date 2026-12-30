import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificadorSlack } from './notificadorSlack';

const URL_OK = 'https://hooks.slack.com/services/T0/B0/segredo';

test('envia ao webhook com texto escapado, sem mencionar ninguém', async () => {
  let corpo: Record<string, unknown> = {};
  await new NotificadorSlack(URL_OK, async (url, init) => {
    assert.equal(url, URL_OK); corpo = JSON.parse(String(init.body)); return new Response('ok');
  }).enviar('Erro <!channel> & fim');
  assert.equal(corpo.text, 'HexaTriage · alerta\nErro &lt;!channel&gt; &amp; fim');
  assert.equal(corpo.unfurl_links, false);
});

test('recusa e falha de rede viram erro sem o endereço do webhook', async () => {
  await assert.rejects(() => new NotificadorSlack(URL_OK, async () => new Response('no_service', { status: 404 })).enviar('m'),
    (e: Error) => /HTTP 404/.test(e.message) && !e.message.includes('segredo'));
  await assert.rejects(() => new NotificadorSlack(URL_OK, async () => { throw new Error(`falhou ${URL_OK}`); }).enviar('m'),
    (e: Error) => /Slack/.test(e.message) && !e.message.includes('segredo'));
});

test('só aceita endereço oficial do Slack', () => {
  for (const url of ['http://hooks.slack.com/services/a', 'https://hooks.slack.com.mal.example/services/a', 'https://exemplo.com', 'x'])
    assert.throws(() => new NotificadorSlack(url), /SLACK_WEBHOOK_URL/);
});
