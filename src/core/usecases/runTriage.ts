// Fluxo de triagem ponta a ponta: chamado → diagnóstico → patch → sandbox → rascunho de PR.
// Depende só de portas e de regras de domínio. Nenhum adapter concreto entra aqui.
//
// Regras:
// - Falha de diagnóstico escala direto: não há diagnóstico confiável para repetir.
// - Patch fora do blast radius ou que falha na sandbox volta ao LOOP, até MAX_TRIAGE_FAILURES.
// - O PR é sempre rascunho. Auto-merge é recusado pela política de evidência.

import {
  INITIAL_TRIAGE_STATE,
  MAX_TRIAGE_FAILURES,
  transitionTriage,
  TriageState,
} from '../domain/itilTriage';
import { evaluatePullRequestEvidence, PullRequestPolicyViolation } from '../domain/pullRequestPolicy';
import { patchIdentity } from '../domain/patchIdentity';
import { evaluateTestIntegrity } from '../domain/testIntegrity';
import type {
  FileChange,
  LanguageModelPort,
  PullRequestDraft,
  PullRequestPort,
  RepositoryPort,
  SandboxPort,
  Ticket,
  TicketSourcePort,
  VerificationEvidence,
} from '../ports/triagePorts';

export interface TriageDependencies {
  tickets: TicketSourcePort;
  repository: RepositoryPort;
  model: LanguageModelPort;
  sandbox: SandboxPort;
  pullRequests: PullRequestPort;
  /** Redação aplicada ao que sai para fora (corpo do PR, título, mensagem de commit). */
  redact: (text: string) => string;
  baseRef?: string;
  /** SHA resolvido pelo runtime antes de qualquer leitura; obrigatório no CLI real. */
  baseSha?: string;
}

export interface TriageInput {
  ticketId: string;
  /** Arquivos candidatos. Só estes podem aparecer no diagnóstico e no patch. */
  candidatePaths: string[];
}

export type TriageOutcome =
  | { status: 'pr_opened'; url: string; draft: PullRequestDraft; state: TriageState }
  | { status: 'escalated'; reason: string; violations?: PullRequestPolicyViolation[]; state: TriageState };

function escalate(state: TriageState, reason: string, violations?: PullRequestPolicyViolation[]): TriageOutcome {
  return { status: 'escalated', reason, violations, state: { ...state, status: 'escalated_to_human' } };
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

async function lerCandidatos(
  caminhos: string[],
  repositorio: RepositoryPort
): Promise<Array<{ path: string; content: string }>> {
  const arquivos: Array<{ path: string; content: string }> = [];
  for (const path of caminhos) {
    arquivos.push({ path, content: await repositorio.readFile(path) });
  }
  return arquivos;
}

function corpoDoPr(args: {
  ticket: Ticket;
  rootCause: string;
  blastRadius: string[];
  sandboxSummary: string;
  redact: (t: string) => string;
  evidence?: VerificationEvidence;
}): string {
  return [
    `Chamado: ${args.redact(args.ticket.id)}`,
    '',
    '## Causa raiz (RCA)',
    args.redact(args.rootCause),
    '',
    '## Blast radius',
    ...args.blastRadius.map((p) => `- \`${args.redact(p)}\``),
    '',
    '## Verificação na sandbox',
    args.redact(args.sandboxSummary),
    ...(args.evidence ? [
      '', '## Identidade da validação',
      `Base SHA: ${args.evidence.baseSha}`,
      `Patch SHA-256: ${args.evidence.patchSha256}`,
      ...args.evidence.checks.map(c => `- ${args.redact(c.name)}: exit=${c.exitCode}; duração=${c.durationMs}ms; saída SHA-256=${c.outputSha256}`),
    ] : []),
    '',
    '## Limitações',
    '- Patch gerado automaticamente a partir de um diagnóstico heurístico; não substitui análise humana.',
    '- A validação cobre apenas o comando de teste da sandbox e os arquivos do Blast Radius.',
    '- Nenhum teste foi executado em produção ou com dados reais de clientes.',
    '',
    '## Checklist de revisão',
    '- [ ] A causa raiz explica o chamado.',
    '- [ ] O patch fica dentro do Blast Radius.',
    '- [ ] Os testes cobrem a regressão descrita.',
    '- [ ] Nenhum segredo ou dado pessoal aparece no diff.',
    '',
    '## Revisão e merge',
    '- Revisão humana obrigatória antes de qualquer merge.',
    '- Auto-merge desativado: o HexaTriage nunca mescla.',
    '',
    '_Rascunho gerado pelo HexaTriage. Revise antes de marcar como pronto._',
  ].join('\n');
}

export async function runTriage(input: TriageInput, deps: TriageDependencies): Promise<TriageOutcome> {
  const ticket = await deps.tickets.fetchTicket(input.ticketId);
  let state: TriageState = INITIAL_TRIAGE_STATE;

  // N1: diagnóstico com os arquivos candidatos.
  const arquivos = await lerCandidatos(input.candidatePaths, deps.repository);
  const diagnostico = await deps.model.diagnose(ticket, arquivos);
  const foraDoEscopo = diagnostico.blastRadiusFiles.filter((p) => !input.candidatePaths.includes(p));
  if (diagnostico.rootCause.trim().length === 0) {
    return escalate(state, 'diagnóstico sem causa raiz');
  }
  if (foraDoEscopo.length > 0) {
    return escalate(state, `diagnóstico cita arquivos fora do escopo: ${foraDoEscopo.join(', ')}`);
  }
  state = transitionTriage(state, 'passed'); // N2

  // N2 → N3 → PR, com LOOP em caso de falha.
  // O limite de tentativas é contado aqui, e não em transitionTriage: a transição zera o contador
  // a cada etapa bem-sucedida, e o LOOP passa por uma etapa dessas antes de tentar de novo.
  let patch: FileChange[] = [];
  let resumoSandbox = '';
  let evidence: VerificationEvidence | undefined;
  let falhas = 0;
  for (;;) {
    if (state.tier === 'LOOP') state = transitionTriage(state, 'passed'); // LOOP volta para N2

    const proposto = await deps.model.proposePatch(diagnostico.rootCause, arquivos);
    const fora = proposto.filter((f) => !diagnostico.blastRadiusFiles.includes(f.path));
    if (proposto.length === 0 || fora.length > 0 || new Set(proposto.map(f=>f.path)).size !== proposto.length) {
      falhas += 1;
      if (falhas >= MAX_TRIAGE_FAILURES) {
        return escalate(state, `patch inválido após ${falhas} tentativas: ${fora.length > 0 ? 'arquivos fora do escopo' : 'patch vazio'}`);
      }
      state = transitionTriage(state, 'failed');
      continue;
    }

    const integridade = evaluateTestIntegrity(
      proposto,
      new Map(arquivos.map((arquivo) => [arquivo.path, arquivo.content]))
    );
    if (!integridade.allowed) {
      falhas += 1;
      if (falhas >= MAX_TRIAGE_FAILURES) {
        return escalate(state, `patch remove ou enfraquece testes após ${falhas} tentativas: ${integridade.reason}`);
      }
      state = transitionTriage(state, 'failed');
      continue;
    }

    state = transitionTriage(state, 'passed'); // N3
    const binding = deps.baseSha ? { baseSha: deps.baseSha, patchSha256: patchIdentity(proposto), candidates: arquivos } : undefined;
    const veredito = await deps.sandbox.verify(proposto, binding);
    if (binding && veredito.passed && (!veredito.evidence ||
        veredito.evidence.baseSha !== binding.baseSha ||
        veredito.evidence.patchSha256 !== binding.patchSha256 ||
        !veredito.evidence.checks.length ||
        veredito.evidence.checks.some(c => c.exitCode !== 0 || c.timedOut))) {
      return escalate(state, 'evidência de snapshot/patch ausente ou divergente');
    }
    if (!veredito.passed) {
      falhas += 1;
      if (falhas >= MAX_TRIAGE_FAILURES) {
        return escalate(state, `testes na sandbox falharam ${falhas} vezes: ${veredito.summary}`);
      }
      state = transitionTriage(state, 'failed');
      continue;
    }

    evidence = veredito.evidence;
    patch = proposto;
    resumoSandbox = veredito.summary;
    state = transitionTriage(state, 'passed'); // PR
    break;
  }

  // PR: evidência obrigatória e política antes de qualquer chamada de escrita.
  const politica = evaluatePullRequestEvidence({
    rootCauseAnalysis: diagnostico.rootCause,
    blastRadiusFiles: diagnostico.blastRadiusFiles,
    humanReviewRequired: true,
    autoMerge: false,
  });
  if (!politica.allowed) {
    return escalate(state, 'evidência de PR incompleta', politica.violations);
  }

  const branch = `hexatriage/${slug(ticket.id) || 'chamado'}${evidence ? '-' + evidence.baseSha.slice(0,12) + '-' + evidence.patchSha256.slice(0,16) : ''}`;
  const baseRef = deps.baseRef ?? 'main';
  const titulo = deps.redact(`fix: ${ticket.title}`);
  const draft: PullRequestDraft = {
    branch,
    baseRef,
    title: titulo,
    body: corpoDoPr({
      ticket,
      rootCause: diagnostico.rootCause,
      blastRadius: diagnostico.blastRadiusFiles,
      sandboxSummary: resumoSandbox,
      redact: deps.redact,
      evidence,
    }),
    draft: true,
    ...(evidence ? { evidence } : {}),
  };

  await deps.repository.createBranch(branch, baseRef);
  await deps.repository.commitFiles(branch, patch, deps.redact(`fix: ${ticket.title}`));
  const { url } = await deps.pullRequests.openPullRequest(draft);
  return { status: 'pr_opened', url, draft, state };
}
