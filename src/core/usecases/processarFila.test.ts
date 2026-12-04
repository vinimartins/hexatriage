import test from 'node:test';
import assert from 'node:assert/strict';
import { processarFila } from './processarFila';
import type { FilaPort, ItemDaFila, ResultadoDaFila } from '../ports/filaPort';
import { FakeLanguageModel, FakePullRequests, FakeRepository, FakeSandbox, FakeTicketSource } from '../../testing/fakesTriagem';

class FilaEmMemoria implements FilaPort {
  readonly registrados: ResultadoDaFila[] = [];
  constructor(private readonly itens: ItemDaFila[]) {}
  async pendentes(limite: number): Promise<ItemDaFila[]> {
    return this.itens.slice(0, limite);
  }
  async registrar(resultado: ResultadoDaFila): Promise<void> {
    this.registrados.push(resultado);
  }
}

const ticket = { id: 'T-1', title: 'total duplicado', description: 'soma dobrada no relatório' };
const diagnostico = { rootCause: 'laço soma duas vezes', blastRadiusFiles: ['src/total.ts'] };
const patch = [{ path: 'src/total.ts', content: 'export const total = 1;' }];

function dependencias(repositorio: FakeRepository, pullRequests: FakePullRequests) {
  return {
    tickets: new FakeTicketSource(ticket),
    repository: repositorio,
    model: new FakeLanguageModel(diagnostico, [patch]),
    sandbox: new FakeSandbox([{ passed: true, summary: 'testes ok' }]),
    pullRequests,
    redact: (texto: string) => texto,
  };
}

test('sem arquivos candidatos: escala para humano sem tocar em nada', async () => {
  const fila = new FilaEmMemoria([{ ticketId: 'T-1', candidatePaths: [] }]);
  const repo = new FakeRepository({ 'src/total.ts': 'x' });
  const prs = new FakePullRequests();
  const [r] = await processarFila({ fila, limite: 5, modo: 'executar', deps: dependencias(repo, prs) });
  assert.equal(r.status, 'escalado');
  assert.equal(prs.abertos.length, 0);
});

test('modo planejar: registra o que faria, sem branch, commit nem PR', async () => {
  const fila = new FilaEmMemoria([{ ticketId: 'T-1', candidatePaths: ['src/total.ts'] }]);
  const repo = new FakeRepository({ 'src/total.ts': 'export const total = 0;' });
  const prs = new FakePullRequests();
  const [r] = await processarFila({ fila, limite: 5, modo: 'planejar', deps: dependencias(repo, prs) });
  assert.equal(r.status, 'planejado');
  assert.match(r.detalhe, /planejado:\/\//);
  assert.equal(repo.branches.length, 0, 'não cria branch no modo planejar');
  assert.equal(repo.commits.length, 0, 'não grava commit no modo planejar');
  assert.equal(prs.abertos.length, 0, 'não abre PR no modo planejar');
});

test('modo executar: abre PR em rascunho e registra a URL', async () => {
  const fila = new FilaEmMemoria([{ ticketId: 'T-1', candidatePaths: ['src/total.ts'] }]);
  const repo = new FakeRepository({ 'src/total.ts': 'export const total = 0;' });
  const prs = new FakePullRequests();
  const [r] = await processarFila({ fila, limite: 5, modo: 'executar', deps: dependencias(repo, prs) });
  assert.equal(r.status, 'pr_aberto');
  assert.equal(prs.abertos.length, 1);
  assert.equal(prs.abertos[0].draft, true);
});

test('erro em um item não interrompe os outros e cada desfecho é registrado', async () => {
  const fila = new FilaEmMemoria([
    { ticketId: 'ruim', candidatePaths: ['src/inexistente.ts'] },
    { ticketId: 'bom', candidatePaths: ['src/total.ts'] },
  ]);
  const repo = new FakeRepository({ 'src/total.ts': 'export const total = 0;' });
  const resultados = await processarFila({ fila, limite: 5, modo: 'planejar', deps: dependencias(repo, new FakePullRequests()) });
  assert.equal(resultados.length, 2);
  assert.equal(resultados[0].status, 'erro');
  assert.equal(resultados[1].status, 'planejado');
  assert.equal(fila.registrados.length, 2);
});

test('respeita o limite de itens por execução', async () => {
  const fila = new FilaEmMemoria([
    { ticketId: 'a', candidatePaths: [] },
    { ticketId: 'b', candidatePaths: [] },
    { ticketId: 'c', candidatePaths: [] },
  ]);
  const resultados = await processarFila({ fila, limite: 2, modo: 'planejar', deps: dependencias(new FakeRepository({}), new FakePullRequests()) });
  assert.equal(resultados.length, 2);
});
