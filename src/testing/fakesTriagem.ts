// Adapters falsos (mocks) das portas de triagem. Servem a testes e à simulação de demonstração.
// Nenhum deles toca rede, disco real do projeto, GitHub, modelo ou sandbox de verdade.

import type {
  FileChange,
  LanguageModelPort,
  PullRequestDraft,
  PullRequestPort,
  RepositoryPort,
  SandboxPort,
  Ticket,
  TicketSourcePort,
} from '../core/ports/triagePorts';

export class FakeTicketSource implements TicketSourcePort {
  constructor(private readonly ticket: Ticket) {}
  async fetchTicket(): Promise<Ticket> {
    return this.ticket;
  }
}

export class FakeRepository implements RepositoryPort {
  readonly branches: Array<{ name: string; baseRef: string }> = [];
  readonly commits: Array<{ branch: string; files: FileChange[]; message: string }> = [];

  constructor(private readonly arquivos: Record<string, string>) {}

  async readFile(path: string): Promise<string> {
    if (!(path in this.arquivos)) throw new Error(`arquivo não encontrado: ${path}`);
    return this.arquivos[path];
  }
  async createBranch(name: string, baseRef: string): Promise<void> {
    this.branches.push({ name, baseRef });
  }
  async commitFiles(branch: string, files: FileChange[], message: string): Promise<void> {
    this.commits.push({ branch, files, message });
  }
}

export interface DiagnosticoFalso {
  rootCause: string;
  blastRadiusFiles: string[];
}

export class FakeLanguageModel implements LanguageModelPort {
  propostas = 0;

  /** `patches` são devolvidos em ordem a cada chamada de proposePatch; o último se repete. */
  constructor(
    private readonly diagnostico: DiagnosticoFalso,
    private readonly patches: FileChange[][]
  ) {}

  async diagnose(): Promise<DiagnosticoFalso> {
    return this.diagnostico;
  }
  async proposePatch(): Promise<FileChange[]> {
    const indice = Math.min(this.propostas, this.patches.length - 1);
    this.propostas += 1;
    return this.patches[indice];
  }
}

export class FakeSandbox implements SandboxPort {
  chamadas = 0;

  /** `vereditos` são devolvidos em ordem; o último se repete. */
  constructor(private readonly vereditos: Array<{ passed: boolean; summary: string }>) {}

  async verify(): Promise<{ passed: boolean; summary: string }> {
    const indice = Math.min(this.chamadas, this.vereditos.length - 1);
    this.chamadas += 1;
    return this.vereditos[indice];
  }
}

export class FakePullRequests implements PullRequestPort {
  readonly abertos: PullRequestDraft[] = [];
  async openPullRequest(draft: PullRequestDraft): Promise<{ url: string }> {
    this.abertos.push(draft);
    return { url: `https://exemplo.invalid/pull/${this.abertos.length}` };
  }
}

/** Redator de demonstração: mascara apenas CPF. O redator real fica em src/oss. */
export function redatorDeDemonstracao(texto: string): string {
  return texto.replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, '[CPF]');
}
