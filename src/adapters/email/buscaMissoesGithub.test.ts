import test from 'node:test';
import assert from 'node:assert/strict';
import { BuscaMissoesGithub } from './buscaMissoesGithub';

test('busca candidatas numa requisição só, mapeando estado/rótulos e fora PR', async () => {
  let chamadas = 0;
  const busca = new BuscaMissoesGithub('dono/repo', undefined, async () => {
    chamadas++;
    return new Response(JSON.stringify({
      items: [
        { number: 1486, title: 'Cota Workers', state: 'open', labels: [{ name: 'P0' }], html_url: 'https://example.test/1486' },
        { number: 7, title: 'PR', state: 'open', labels: [], html_url: 'https://example.test/7', pull_request: {} },
      ],
    }), { status: 200 });
  });
  const candidatas = await busca.buscarCandidatas(['cloudflare', 'workers', 'cota']);
  assert.equal(chamadas, 1);
  assert.deepEqual(candidatas, [
    { numero: 1486, titulo: 'Cota Workers', estado: 'aberta', rotulos: ['P0'], url: 'https://example.test/1486' },
  ]);
});

test('429 é parada dura: erro sobe, sem retry', async () => {
  let chamadas = 0;
  const busca = new BuscaMissoesGithub('dono/repo', undefined, async () => {
    chamadas++;
    return new Response('rate limited', { status: 429 });
  });
  await assert.rejects(() => busca.buscarCandidatas(['cota']), /429/);
  assert.equal(chamadas, 1);
});
