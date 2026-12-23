import test from 'node:test';
import assert from 'node:assert/strict';
import { executarCiclo } from './servicoAlertas';

const email = {
  remetente: 'noreply@notify.cloudflare.com',
  assunto: '[Ação necessária] Limite diário de solicitações do Workers excedido',
  corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers.',
  recebidoEm: '2026-12-22T21:21:56-03:00',
};

function deps(estado = new Map<string, string>()) {
  return {
    fonte: { buscarNovos: async () => [email] },
    estado: {
      jaVisto: async (c: string) => estado.has(c),
      registrar: async (c: string, em: string) => { estado.set(c, em); },
    },
    buscaMissoes: {
      buscarCandidatas: async () => [{
        numero: 1486, titulo: '[P0] API reserva independente da cota do Cloudflare Workers (1027)',
        estado: 'aberta' as const, rotulos: ['P0'], url: 'https://example.test/1486',
      }],
    },
    medidor: { medir: async () => '5.138 invocações desde o reset (API)' },
    smith: {
      prepararMissao: async () => ({ registrado: 'reativar #1486 (aguardando aprovação)', escritaExecutada: false }),
    },
    agora: () => '2026-12-23T14:00:00Z',
  };
}

test('ciclo autônomo: problema, correlação #1486, medição segura, SMITH com gate, checkpoint', async () => {
  const r = await executarCiclo(deps());
  assert.equal(r.novos.length, 1);
  assert.equal(r.novos[0].veredito.rotaSmith, 'reativar-existente');
  assert.match(r.novos[0].medicao ?? '', /5\.138/);
  assert.equal(r.novos[0].smith?.escritaExecutada, false);
  assert.match(r.checkpoint ?? '', /CRITICO/);
});

test('dedupe persistente: segundo ciclo não repete nem notifica', async () => {
  const estado = new Map<string, string>();
  await executarCiclo(deps(estado));
  const r2 = await executarCiclo(deps(estado));
  assert.equal(r2.novos.length, 0);
  assert.equal(r2.duplicadosIgnorados, 1);
  assert.equal(r2.checkpoint, undefined);
});

test('sem enriquecedor BYOK, segue determinístico', async () => {
  const r = await executarCiclo(deps());
  assert.equal(r.novos[0].enriquecimento, undefined);
  assert.equal(r.novos[0].veredito.problema, true);
});

test('regressão: falha ao medir não registra dedupe (alerta não se perde)', async () => {
  const estado = new Map<string, string>();
  const d = deps(estado);
  d.medidor = { medir: async () => { throw new Error('API fora'); } };
  await assert.rejects(() => executarCiclo(d));
  assert.equal(estado.size, 0);
});
