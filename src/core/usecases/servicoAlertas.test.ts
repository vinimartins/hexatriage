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

test('regressão: medidor fora não segura o alerta: ele sai, marcado como sem medição', async () => {
  const estado = new Map<string, string>();
  let medicoes = 0;
  const d = deps(estado);
  d.medidor = { medir: async () => { medicoes++; throw new Error('API fora'); } };
  const r = await executarCiclo({ ...d, fonte: { buscarNovos: async () => [emailAviso, email] } });
  assert.match(r.checkpoint ?? '', /CRITICO/);
  assert.match(r.novos[0].medicao ?? '', /indisponível.*API fora/);
  assert.equal(r.novos.length, 2);
  assert.equal(medicoes, 1);
  assert.equal(estado.size, 2);
});

test('regressão: medição e e-mail juntos com a API fora: saem o alerta e o aviso de monitoramento', async () => {
  const fora = async () => { throw new Error('GraphQL fora (HTTP 503)'); };
  const r = await executarCiclo({ ...deps(), medidor: { medir: fora }, fontesTriadas: [{ buscarAlertas: fora }] });
  assert.match(r.checkpoint ?? '', /CRITICO/);
  assert.match(r.checkpoint ?? '', /MONITORAMENTO FALHOU/);
});

test('regressão: busca que falha para um serviço não tira a correlação dos outros', async () => {
  const { triarMedicaoDeCota } = await import('../domain/cotaMedida');
  const cota = triarMedicaoDeCota({ total: 100_200, limite: 100_000, medidoEm: '2026-12-23T14:00:00Z', maiores: [] })!;
  const outro = { ...cota, servico: 'outro-servico', chaveDedupe: 'outro:1' };
  const d = deps();
  const boa = d.buscaMissoes.buscarCandidatas;
  const r = await executarCiclo({
    ...d,
    fonte: { buscarNovos: async () => [] },
    fontesTriadas: [{ buscarAlertas: async () => [outro, cota] }],
    buscaMissoes: { buscarCandidatas: async (termos: string[]) => {
      if (termos.includes('outro-servico')) throw new Error('HTTP 502');
      return boa();
    } },
  });
  const porServico = new Map(r.novos.map((n) => [n.alerta.servico, n]));
  assert.equal(porServico.get('outro-servico')?.smith, undefined);
  assert.equal(porServico.get('cloudflare-workers')?.veredito.rotaSmith, 'reativar-existente');
  assert.ok(porServico.get('cloudflare-workers')?.smith);
  assert.equal((r.checkpoint?.match(/correlação indisponível/g) ?? []).length, 1);
});

const emailAviso = {
  remetente: 'noreply@notify.cloudflare.com',
  assunto: '[Alerta] O uso diário de solicitações do Workers está em 75%',
  corpoTexto: 'Sua conta atingiu 75% do limite diário de 100 mil solicitações para Workers.',
  recebidoEm: '2026-12-22T21:20:57-03:00',
};

test('eficiência: 75%+excedido mesmo serviço = 1 GitHub, 1 medição, 1 BYOK, 1 escrita', async () => {
  const chamadas = { github: 0, medidor: 0, byok: 0, escritas: 0, confirmado: 0 };
  const estado = new Map<string, string>();
  const r = await executarCiclo({
    fonte: {
      buscarNovos: async () => [emailAviso, email],
      confirmar: async () => { chamadas.confirmado++; },
    },
    estado: {
      jaVisto: async (c: string) => estado.has(c),
      registrar: async () => { chamadas.escritas++; },
      registrarVarios: async (cs: string[], em: string) => {
        chamadas.escritas++;
        for (const c of cs) estado.set(c, em);
      },
    },
    buscaMissoes: { buscarCandidatas: async () => { chamadas.github++; return []; } },
    medidor: { medir: async () => { chamadas.medidor++; return '5.138 invocações (API)'; } },
    enriquecedor: { enriquecer: async (a) => { chamadas.byok++; return `nota:${a.severidade}`; } },
    agora: () => '2026-12-23T14:00:00Z',
  });
  assert.equal(r.novos.length, 2);
  assert.deepEqual(chamadas, { github: 1, medidor: 1, byok: 1, escritas: 1, confirmado: 1 });
  assert.deepEqual(r.consumo, { buscasGithub: 1, consultasFontes: 0, medicoes: 1, enriquecimentos: 1, escritasEstado: 1 });
  // BYOK só no mais severo (excedido/crítico), aviso sem enriquecimento.
  const critico = r.novos.find((n) => n.alerta.severidade === 'critico');
  const aviso = r.novos.find((n) => n.alerta.severidade === 'aviso');
  assert.equal(critico?.enriquecimento, 'nota:critico');
  assert.equal(aviso?.enriquecimento, undefined);
  assert.equal(estado.size, 2);
});

test('eficiência: ciclo sem novidade não chama GitHub, medidor nem BYOK', async () => {
  const estado = new Map<string, string>();
  await executarCiclo(deps(estado));
  let chamadas = 0;
  const d = deps(estado);
  d.buscaMissoes = { buscarCandidatas: async () => { chamadas++; return []; } };
  d.medidor = { medir: async () => { chamadas++; return 'x'; } };
  const r = await executarCiclo({ ...d, enriquecedor: { enriquecer: async () => { chamadas++; return 'x'; } } });
  assert.equal(chamadas, 0);
  assert.deepEqual(r.consumo, { buscasGithub: 0, consultasFontes: 0, medicoes: 0, enriquecimentos: 0, escritasEstado: 0 });
});

test('fonte medida pela API entra no ciclo e une com o e-mail do mesmo limiar/dia', async () => {
  const d = {
    ...deps(),
    fontesTriadas: [{
      buscarAlertas: async () => {
        const { triarMedicaoDeCota } = await import('../domain/cotaMedida');
        return [triarMedicaoDeCota({ total: 100_200, limite: 100_000, medidoEm: '2026-12-23T00:30:00Z', maiores: [] })!];
      },
    }],
  };
  const r = await executarCiclo(d);
  // e-mail (recebido 2026-12-22 local) e medição (2026-12-23 UTC) são dias distintos: dois alertas
  assert.equal(r.novos.length, 2);
  assert.ok(r.novos.some((n) => n.alerta.remetenteVerificado));
});

test('falha de uma fonte medida não derruba o ciclo: e-mail segue e a falha é relatada', async () => {
  const r = await executarCiclo({
    ...deps(),
    fontesTriadas: [{ buscarAlertas: async () => { throw new Error('GraphQL fora (HTTP 503)'); } }],
  });
  assert.equal(r.novos.length, 1);
  assert.deepEqual(r.falhasFontes, ['GraphQL fora (HTTP 503)']);
});

test('consumo conta as consultas das fontes triadas, inclusive em ciclo sem novidade', async () => {
  let consultas = 0;
  const fonte = { buscarAlertas: async () => { consultas++; return []; } };
  const r = await executarCiclo({ ...deps(), fonte: { buscarNovos: async () => [] }, fontesTriadas: [fonte] });
  assert.equal(consultas, 1);
  assert.equal(r.consumo.consultasFontes, 1);
});

test('regressão: medição que falha avisa a dona uma vez por dia, não fica cega em silêncio', async () => {
  const estado = new Map<string, string>();
  const cego = (dia: string) => ({
    ...deps(estado),
    fonte: { buscarNovos: async () => [] },
    fontesTriadas: [{ buscarAlertas: async () => { throw new Error('token recusado (HTTP 400)'); } }],
    agora: () => `${dia}T14:00:00Z`,
  });
  const r1 = await executarCiclo(cego('2026-12-23'));
  assert.match(r1.checkpoint ?? '', /MONITORAMENTO FALHOU.*token recusado/);
  assert.equal((await executarCiclo(cego('2026-12-23'))).checkpoint, undefined);
  assert.match((await executarCiclo(cego('2026-12-24'))).checkpoint ?? '', /MONITORAMENTO FALHOU/);
});

test('regressão: busca de missões fora do ar não segura o alerta crítico nem prepara missão duplicada', async () => {
  const estado = new Map<string, string>();
  let preparadas = 0;
  let buscas = 0;
  const r = await executarCiclo({
    ...deps(estado),
    fonte: { buscarNovos: async () => [emailAviso, email] },
    buscaMissoes: { buscarCandidatas: async () => { buscas++; throw new Error('Busca de missões recusada (HTTP 401)'); } },
    smith: { prepararMissao: async () => { preparadas++; return { registrado: 'x', escritaExecutada: false }; } },
  });
  assert.equal(r.novos.length, 2);
  assert.match(r.checkpoint ?? '', /CRITICO/);
  assert.match(r.checkpoint ?? '', /correlação indisponível/);
  assert.equal(r.falhaBusca, 'Busca de missões recusada (HTTP 401)');
  assert.equal(preparadas, 0);
  assert.equal(buscas, 1);
  assert.equal(estado.size, 2);
});
