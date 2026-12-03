// Fluxo de triagem ITIL: etapas, estados e transições.
// Domínio puro: sem I/O, sem frameworks. Adapters implementam as portas em src/core/ports.

export type ItilTier = 'N1' | 'N2' | 'N3' | 'PR' | 'LOOP';

export interface ItilStageSpec {
  number: string;
  tier: ItilTier;
  tierLabel: string;
  title: string;
  subtitle: string;
  description: string;
  inputArtifact: string;
  guardrail: string;
  outputArtifact: string;
}

/** Quantas falhas consecutivas o fluxo tolera antes de escalar para um humano. */
export const MAX_TRIAGE_FAILURES = 3;

export type TriageStatus = 'in_progress' | 'pr_ready' | 'escalated_to_human';

export interface TriageState {
  tier: ItilTier;
  failures: number;
  status: TriageStatus;
}

export type StageOutcome = 'passed' | 'failed';

export const INITIAL_TRIAGE_STATE: TriageState = {
  tier: 'N1',
  failures: 0,
  status: 'in_progress',
};

const FORWARD_TRANSITIONS: Partial<Record<ItilTier, ItilTier>> = {
  N1: 'N2',
  N2: 'N3',
  LOOP: 'N2',
};

/**
 * Avança o fluxo de triagem.
 * - Sucesso em N1 → N2, em N2 → N3, e em N3 → PR (PR pronto para revisão humana).
 * - Falha em qualquer etapa volta para LOOP (realimentação para RCA em N2).
 * - Após MAX_TRIAGE_FAILURES falhas, o fluxo escala para um humano e para de avançar.
 */
export function transitionTriage(state: TriageState, outcome: StageOutcome): TriageState {
  if (state.status !== 'in_progress') {
    throw new Error(`Fluxo já finalizado com status "${state.status}".`);
  }

  if (outcome === 'failed') {
    const failures = state.failures + 1;
    if (failures >= MAX_TRIAGE_FAILURES) {
      return { tier: state.tier, failures, status: 'escalated_to_human' };
    }
    return { tier: 'LOOP', failures, status: 'in_progress' };
  }

  if (state.tier === 'N3') {
    return { tier: 'PR', failures: 0, status: 'pr_ready' };
  }

  const next = FORWARD_TRANSITIONS[state.tier];
  if (!next) {
    throw new Error(`Não há transição de sucesso a partir de ${state.tier}.`);
  }
  return { tier: next, failures: 0, status: 'in_progress' };
}

// Dados das etapas (descrição do fluxo ITIL).
export const ITIL_STAGES: readonly ItilStageSpec[] = [
  {
    number: '01',
    tier: 'N1',
    tierLabel: 'N1 · Triagem',
    title: 'Triagem Técnica & SLA',
    subtitle: 'Ingestão corporativa da fila de chamados e priorização determinística',
    description:
      'Recebe chamados de sustentação, bugs e incidentes operacionais diretamente da fila da empresa, classifica severidade e SLA sob critérios ITIL, remove ruído e sanitiza PII antes de qualquer análise.',
    inputArtifact: 'Fila de tickets (Jira/Linear/Zendesk) + Logs & Traces',
    guardrail: 'Controle de SLA por severidade e sanitização estrita de dados sensíveis',
    outputArtifact: 'Ticket N1 normalizado com contexto reproduzível',
  },
  {
    number: '02',
    tier: 'N2',
    tierLabel: 'N2 · RCA & DRY',
    title: 'Causa Raiz (RCA), Blast Radius & DRY',
    subtitle: 'Diagnóstico arquitetural antes de alterar qualquer linha',
    description:
      'Mapeia o grafo de dependências do sistema, delimita o Blast Radius máximo permitido, comprova a causa raiz (RCA) e executa auditoria DRY para reutilizar Ports, Policies e Value Objects já existentes.',
    inputArtifact: 'Dossiê N1 + Grafo AST e mapa de Ports & Adapters',
    guardrail: 'Auditoria DRY obrigatória e contenção de Blast Radius por camada',
    outputArtifact: 'Laudo técnico de RCA + Plano cirúrgico de intervenção',
  },
  {
    number: '03',
    tier: 'N3',
    tierLabel: 'N3 · Sandbox',
    title: 'Implementação & Guardrails em Sandbox',
    subtitle: 'Arquitetura Hexagonal, Clean Code e suíte de testes verde',
    description:
      'Executa em container sandboxed efêmero, escreve o teste que reproduz a falha, implementa a correção respeitando rigorosamente Arquitetura Hexagonal e Clean Code e valida testes unitários, contrato e E2E.',
    inputArtifact: 'Plano N2 + Ambiente efêmero sandboxed isolado',
    guardrail: 'Isolamento de segredos, linters arquiteturais e 100% dos testes passando',
    outputArtifact: 'Patch validado com evidência completa de testes em sandbox',
  },
  {
    number: '04',
    tier: 'PR',
    tierLabel: 'Solução · PR',
    title: 'Pull Request Pronto para Aprovação',
    subtitle: 'Human-in-the-Loop rigoroso — zero merge automático',
    description:
      'Abre um Pull Request enxuto e auditável com laudo de RCA, mapa de arquivos afetados e logs dos testes. O HexaTriage nunca realiza merge automático: a decisão final pertence sempre ao Tech Lead ou Arquiteto.',
    inputArtifact: 'Patch validado N3 + Relatório de conformidade',
    guardrail: 'Human-in-the-Loop obrigatório (auto-merge bloqueado por arquitetura)',
    outputArtifact: 'PR rastreável pronto para code review em minutos',
  },
  {
    number: '05',
    tier: 'LOOP',
    tierLabel: 'Feedback Loop',
    title: 'Memória Arquitetural Proprietária',
    subtitle: 'Aprendizado contínuo com os feedbacks do seu time',
    description:
      'Cada comentário de revisão humana e decisão arquitetural aprovada alimenta a memória proprietária da empresa no HexaTriage, tornando os próximos PRs ainda mais aderentes às convenções do seu time.',
    inputArtifact: 'Revisões de PR + Decisões de arquitetura (ADRs)',
    guardrail: 'Memória isolada por tenant corporativo (sem treinamento cruzado)',
    outputArtifact: 'Base viva de padrões que reduz retrabalho a cada sprint',
  },
];

