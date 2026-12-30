import type { FilaPort, ResultadoDaFila } from '../ports/filaPort';
import type {
  PullRequestDraft,
  PullRequestPort,
  RepositoryPort,
  FileChange,
} from '../ports/triagePorts';
import { runTriage, type TriageDependencies } from './runTriage';

export type ModoDaCelula = 'planejar' | 'executar';

export interface ProcessarFilaOptions {
  fila: FilaPort;
  limite: number;
  /** `planejar` não escreve no repositório nem abre PR; apenas registra o que faria. */
  modo: ModoDaCelula;
  deps: Omit<TriageDependencies, 'pullRequests' | 'repository'> & {
    pullRequests: PullRequestPort;
    repository: RepositoryPort;
  };
}

/** Repositório que lê de verdade e não escreve: usado no modo planejar. */
class RepositorioSomenteLeitura implements RepositoryPort {
  readonly ignorado: string[] = [];
  constructor(private readonly origem: RepositoryPort) {}
  readFile(path: string): Promise<string> {
    return this.origem.readFile(path);
  }
  async createBranch(name: string): Promise<void> {
    this.ignorado.push(`branch ${name}`);
  }
  async commitFiles(branch: string, files: FileChange[]): Promise<void> {
    this.ignorado.push(`commit ${branch} (${files.length} arquivo(s))`);
  }
}

/** PR de mentira: guarda o rascunho e devolve uma URL marcada como planejada. */
class PullRequestPlanejado implements PullRequestPort {
  readonly rascunhos: PullRequestDraft[] = [];
  async openPullRequest(draft: PullRequestDraft): Promise<{ url: string }> {
    this.rascunhos.push(draft);
    return { url: `planejado://${draft.branch}` };
  }
}

/**
 * Processa até `limite` itens da fila, um por vez. Um erro em um item não
 * interrompe os demais: ele vira `erro` e é registrado.
 */
export async function processarFila(options: ProcessarFilaOptions): Promise<ResultadoDaFila[]> {
  const itens = await options.fila.pendentes(options.limite);
  const resultados: ResultadoDaFila[] = [];

  for (const item of itens) {
    const resultado = await processarItem(item, options);
    await options.fila.registrar(resultado);
    resultados.push(resultado);
  }
  return resultados;
}

async function processarItem(
  item: { ticketId: string; candidatePaths: string[] },
  options: ProcessarFilaOptions
): Promise<ResultadoDaFila> {
  if (item.candidatePaths.length === 0) {
    return { ticketId: item.ticketId, status: 'escalado', detalhe: 'chamado sem arquivos candidatos: precisa de escopo humano' };
  }

  const planejar = options.modo === 'planejar';
  const repositorio = planejar ? new RepositorioSomenteLeitura(options.deps.repository) : options.deps.repository;
  const pullRequests = planejar ? new PullRequestPlanejado() : options.deps.pullRequests;

  try {
    const desfecho = await runTriage(
      { ticketId: item.ticketId, candidatePaths: item.candidatePaths },
      { ...options.deps, repository: repositorio, pullRequests }
    );

    if (desfecho.status === 'escalated') {
      return { ticketId: item.ticketId, status: 'escalado', detalhe: options.deps.redact(desfecho.reason) };
    }
    if (planejar) {
      return { ticketId: item.ticketId, status: 'planejado', detalhe: `PR que seria aberto: ${desfecho.url}`, ...(desfecho.draft.evidence ? {evidence:desfecho.draft.evidence} : {}) };
    }
    return { ticketId: item.ticketId, status: 'pr_aberto', detalhe: desfecho.url, ...(desfecho.draft.evidence ? {evidence:desfecho.draft.evidence} : {}) };
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : 'falha desconhecida';
    return { ticketId: item.ticketId, status: 'erro', detalhe: options.deps.redact(motivo) };
  }
}
