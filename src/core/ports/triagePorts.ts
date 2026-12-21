// Portas (contratos) do fluxo de triagem. O domínio depende apenas destas interfaces.
// Adapters concretos (Jira, GitHub, modelo de linguagem, sandbox) ficam fora de src/core.

export interface Ticket {
  id: string;
  title: string;
  description: string;
}

export interface TicketSourcePort {
  fetchTicket(ticketId: string): Promise<Ticket>;
}

export interface RepositoryPort {
  readFile(path: string): Promise<string>;
  createBranch(name: string, baseRef: string): Promise<void>;
  commitFiles(branch: string, files: Array<{ path: string; content: string }>, message: string): Promise<void>;
}

export interface FileChange {
  path: string;
  content: string;
}

/** O HexaTriage só abre rascunho: `draft` é literal `true`, e não existe caminho para merge. */
export interface SnapshotBinding {
  baseSha: string;
  patchSha256: string;
  candidates: FileChange[];
}

export interface VerificationEvidence {
  baseSha: string;
  patchSha256: string;
  checks: Array<{ name: string; exitCode: number; durationMs: number; outputSha256: string; timedOut: boolean }>;
}

export interface PullRequestDraft {
  branch: string;
  baseRef: string;
  title: string;
  body: string;
  draft: true;
  evidence?: VerificationEvidence;
}

export interface PullRequestPort {
  openPullRequest(draft: PullRequestDraft): Promise<{ url: string }>;
}

/** Aplica o patch em um ambiente isolado e roda os testes do projeto. Nunca toca o repositório real. */
export interface SandboxPort {
  verify(patch: FileChange[], binding?: SnapshotBinding): Promise<{ passed: boolean; summary: string; evidence?: VerificationEvidence }>;
}

export interface LanguageModelPort {
  diagnose(ticket: Ticket, relevantFiles: Array<{ path: string; content: string }>): Promise<{ rootCause: string; blastRadiusFiles: string[] }>;
  proposePatch(rootCause: string, files: Array<{ path: string; content: string }>): Promise<Array<{ path: string; content: string }>>;
}
