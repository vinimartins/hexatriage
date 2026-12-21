import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FakePullRequests,
  FakeRepository,
  FakeSandbox,
  FakeLanguageModel,
  FakeTicketSource,
  redatorDeDemonstracao,
} from '../../testing/fakesTriagem';
import { runTriage, TriageDependencies } from './runTriage';

const CPF = '111.444.777-35';
const ticket = { id: 'CH-7', title: 'Total duplicado', description: `Cliente ${CPF} viu o dobro` };
const arquivos = {
  'src/totais.ts': 'export const total = 0;',
  'src/outro.ts': 'export const outro = 1;',
};
const diagnostico = { rootCause: 'Soma com itens repetidos', blastRadiusFiles: ['src/totais.ts'] };
const patchValido = [{ path: 'src/totais.ts', content: 'export const total = 1;' }];

function montar(overrides: Partial<TriageDependencies> & { model?: FakeLanguageModel; sandbox?: FakeSandbox } = {}) {
  const repository = new FakeRepository(arquivos);
  const pullRequests = new FakePullRequests();
  const model = overrides.model ?? new FakeLanguageModel(diagnostico, [patchValido]);
  const sandbox = overrides.sandbox ?? new FakeSandbox([{ passed: true, summary: '12 testes passaram' }]);
  const deps: TriageDependencies = {
    tickets: new FakeTicketSource(ticket),
    repository,
    model,
    sandbox,
    pullRequests,
    redact: redatorDeDemonstracao,
    ...overrides,
  };
  return { deps, repository, pullRequests, model, sandbox };
}

test('caminho feliz abre rascunho de PR com RCA, blast radius e sem auto-merge', async () => {
  const { deps, repository, pullRequests } = montar();
  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);

  assert.equal(resultado.status, 'pr_opened');
  assert.equal(pullRequests.abertos.length, 1);
  const pr = pullRequests.abertos[0];
  assert.equal(pr.draft, true);
  assert.equal(pr.branch, 'hexatriage/ch-7');
  assert.match(pr.body, /## Causa raiz \(RCA\)/);
  assert.match(pr.body, /`src\/totais\.ts`/);
  assert.match(pr.body, /## Limitações/);
  assert.match(pr.body, /## Checklist de revisão/);
  assert.match(pr.body, /Auto-merge desativado/);
  assert.equal(repository.commits.length, 1);
  assert.equal(repository.commits[0].branch, 'hexatriage/ch-7');
});

test('CPF do chamado não aparece no corpo do PR', async () => {
  const comCpf = { ...diagnostico, rootCause: `Cliente ${CPF} afetado` };
  const { deps, pullRequests } = montar({ model: new FakeLanguageModel(comCpf, [patchValido]) });
  await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);
  assert.doesNotMatch(pullRequests.abertos[0].body, /111\.444\.777-35/);
  assert.match(pullRequests.abertos[0].body, /\[CPF\]/);
});

test('patch fora do blast radius volta ao LOOP e a segunda tentativa é aceita', async () => {
  const foraDoEscopo = [{ path: 'src/outro.ts', content: 'x' }];
  const model = new FakeLanguageModel(diagnostico, [foraDoEscopo, patchValido]);
  const { deps, pullRequests } = montar({ model });
  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);
  assert.equal(resultado.status, 'pr_opened');
  assert.equal(model.propostas, 2);
  assert.equal(pullRequests.abertos.length, 1);
});

test('três falhas de sandbox escalam para humano e não abrem PR nem branch', async () => {
  const sandbox = new FakeSandbox([{ passed: false, summary: 'teste X quebrou' }]);
  const { deps, pullRequests, repository } = montar({ sandbox });
  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);
  assert.equal(resultado.status, 'escalated');
  assert.equal(sandbox.chamadas, 3);
  assert.equal(pullRequests.abertos.length, 0);
  assert.equal(repository.branches.length, 0);
  assert.equal(repository.commits.length, 0);
});

test('diagnóstico que cita arquivo fora do contexto escala sem gerar patch', async () => {
  const model = new FakeLanguageModel({ rootCause: 'causa', blastRadiusFiles: ['src/inventado.ts'] }, [patchValido]);
  const { deps } = montar({ model });
  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);
  assert.equal(resultado.status, 'escalated');
  assert.equal(model.propostas, 0);
});

test('diagnóstico sem causa raiz escala', async () => {
  const model = new FakeLanguageModel({ rootCause: '   ', blastRadiusFiles: ['src/totais.ts'] }, [patchValido]);
  const { deps } = montar({ model });
  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);
  assert.equal(resultado.status, 'escalated');
  if (resultado.status === 'escalated') assert.match(resultado.reason, /sem causa raiz/);
});

test('patch vazio conta como falha e escala após o limite', async () => {
  const model = new FakeLanguageModel(diagnostico, [[]]);
  const { deps, pullRequests } = montar({ model });
  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(arquivos) }, deps);
  assert.equal(resultado.status, 'escalated');
  assert.equal(model.propostas, 3);
  assert.equal(pullRequests.abertos.length, 0);
});

test('chamado inexistente propaga erro do adapter de chamados', async () => {
  const { deps } = montar({ tickets: { fetchTicket: async () => { throw new Error('chamado não encontrado'); } } });
  await assert.rejects(runTriage({ ticketId: 'X', candidatePaths: [] }, deps), /não encontrado/);
});

test('patch que remove testes escala sem chamar a sandbox', async () => {
  const comTeste = {
    'src/totais.ts': 'export const total = 0;',
    'src/totais.test.ts': "test('soma', () => {});\ntest('zero', () => {});",
  };
  const diag = { rootCause: 'Soma errada', blastRadiusFiles: ['src/totais.ts', 'src/totais.test.ts'] };
  const patchQueRemove = [
    { path: 'src/totais.ts', content: 'export const total = 1;' },
    { path: 'src/totais.test.ts', content: "test('soma', () => {});" },
  ];
  const model = new FakeLanguageModel(diag, [patchQueRemove]);
  const repository = new FakeRepository(comTeste);
  const sandbox = new FakeSandbox([{ passed: true, summary: 'nunca deveria rodar' }]);
  const { deps, pullRequests } = montar({ model, repository, sandbox });

  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(comTeste) }, deps);

  assert.equal(resultado.status, 'escalated');
  if (resultado.status === 'escalated') assert.match(resultado.reason, /remove ou enfraquece testes/);
  assert.equal(sandbox.chamadas, 0, 'a sandbox não valida patch que apaga teste');
  assert.equal(pullRequests.abertos.length, 0);
  assert.equal(model.propostas, 3);
});

test('patch que adiciona teste continua até o PR', async () => {
  const comTeste = {
    'src/totais.ts': 'export const total = 0;',
    'src/totais.test.ts': "test('soma', () => {});",
  };
  const diag = { rootCause: 'Soma errada', blastRadiusFiles: ['src/totais.ts', 'src/totais.test.ts'] };
  const patchQueSoma = [
    { path: 'src/totais.ts', content: 'export const total = 1;' },
    { path: 'src/totais.test.ts', content: "test('soma', () => {});\ntest('zero', () => {});" },
  ];
  const model = new FakeLanguageModel(diag, [patchQueSoma]);
  const repository = new FakeRepository(comTeste);
  const { deps, pullRequests } = montar({ model, repository });

  const resultado = await runTriage({ ticketId: 'CH-7', candidatePaths: Object.keys(comTeste) }, deps);
  assert.equal(resultado.status, 'pr_opened');
  assert.equal(pullRequests.abertos.length, 1);
});

test('snapshot exige evidência correspondente antes de escrever', async () => {
  const { deps, repository } = montar({baseSha:'a'.repeat(40)});
  const r = await runTriage({ticketId:'CH-7',candidatePaths:Object.keys(arquivos)},deps);
  assert.equal(r.status,'escalated');
  assert.equal(repository.branches.length,0);
});
