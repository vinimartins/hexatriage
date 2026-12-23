import test from 'node:test';
import assert from 'node:assert/strict';
import { ColetorGraph } from './coletorGraph';

const AGORA = () => new Date('2026-12-23T12:00:00Z');
const mensagem = (extra: Record<string, unknown> = {}) => ({
  from: { emailAddress: { name: 'Cloudflare', address: 'noreply@notify.cloudflare.com' } },
  subject: 'Limite diário de solicitações do Workers excedido',
  bodyPreview: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers. https://dash.cloudflare.com/x',
  receivedDateTime: '2026-12-22T21:21:56Z',
  internetMessageHeaders: [{ name: 'Authentication-Results', value: 'spf=pass; dkim=pass header.d=notify.cloudflare.com; dmarc=pass' }],
  ...extra,
});

test('pede os cabeçalhos no $select, filtra pela janela e manda o token só ao Graph', async () => {
  const chamadas: Array<{ url: string; auth?: string }> = [];
  const coletor = new ColetorGraph(async () => 'tok', async (url, init) => {
    chamadas.push({ url, auth: (init?.headers as Record<string, string>)?.authorization });
    return new Response(JSON.stringify({ value: [mensagem()] }), { status: 200 });
  }, { agora: AGORA });
  const emails = await coletor.coletar(48);
  assert.equal(chamadas.length, 1);
  const url = new URL(chamadas[0].url);
  assert.equal(url.origin + url.pathname, 'https://graph.microsoft.com/v1.0/me/messages');
  assert.match(url.searchParams.get('$select') ?? '', /internetMessageHeaders/);
  assert.equal(url.searchParams.get('$filter'), 'receivedDateTime ge 2026-12-21T12:00:00.000Z');
  assert.equal(chamadas[0].auth, 'Bearer tok');
  assert.equal(emails.length, 1);
  assert.equal(emails[0].remetente, 'noreply@notify.cloudflare.com');
  assert.equal(emails[0].recebidoEm, '2026-12-22T21:21:56Z');
  assert.match(emails[0].autenticacao ?? '', /dkim=pass/);
  assert.match(emails[0].corpoTexto, /\[link removido\]/);
});

test('ignora remetente que não é da Cloudflare e mensagem sem data', async () => {
  const coletor = new ColetorGraph(async () => 'tok', async () => new Response(JSON.stringify({ value: [
    mensagem({ from: { emailAddress: { address: 'alguem@exemplo.com' } } }),
    mensagem({ receivedDateTime: undefined }),
    mensagem(),
  ] }), { status: 200 }), { agora: AGORA });
  assert.equal((await coletor.coletar()).length, 1);
});

test('segue @odata.nextLink do Graph até o teto de páginas; link de outro host não recebe o token', async () => {
  const urls: string[] = [];
  const coletor = new ColetorGraph(async () => 'tok', async (url) => {
    urls.push(url);
    const n = urls.length;
    return new Response(JSON.stringify({
      value: [mensagem({ receivedDateTime: `2026-12-22T2${n}:00:00Z` })],
      '@odata.nextLink': `https://graph.microsoft.com/v1.0/me/messages?$skip=${n}`,
    }), { status: 200 });
  }, { agora: AGORA, maxPaginas: 2 });
  assert.equal((await coletor.coletar()).length, 2);
  assert.equal(urls.length, 2);

  const desvio: string[] = [];
  const malicioso = new ColetorGraph(async () => 'tok', async (url) => {
    desvio.push(url);
    return new Response(JSON.stringify({ value: [mensagem()], '@odata.nextLink': 'https://evil.example/roubar' }), { status: 200 });
  }, { agora: AGORA });
  await assert.rejects(() => malicioso.coletar(), /nextLink fora do Graph/);
  assert.equal(desvio.length, 1);
});

test('429 ou erro do Graph é parada dura, sem retry e sem vazar o token', async () => {
  let chamadas = 0;
  const coletor = new ColetorGraph(async () => 'segredo-xyz', async () => {
    chamadas++;
    return new Response(JSON.stringify({ error: { code: 'TooManyRequests', message: 'calma' } }), { status: 429 });
  }, { agora: AGORA });
  await assert.rejects(() => coletor.coletar(), (erro: Error) => /HTTP 429/.test(erro.message) && /TooManyRequests/.test(erro.message) && !erro.message.includes('segredo-xyz'));
  assert.equal(chamadas, 1);
});
