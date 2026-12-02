export type ItilTier = 'N1' | 'N2' | 'N3' | 'PR' | 'LOOP';

export interface PipelineLogEntry {
  id: string;
  timestamp: string;
  tier: 'N1' | 'N2' | 'N3';
  stageNumber: number;
  phase: string;
  message: string;
  detail: string;
  slaLabel: string;
  status: 'ok' | 'guardrail' | 'awaiting_human';
}

export interface PipelineScenario {
  id: string;
  ticketCode: string;
  shortLabel: string;
  title: string;
  repository: string;
  branchName: string;
  slaSummary: string;
  blastRadius: string;
  hexagonalLayer: string;
  dryCheck: string;
  testsPassed: string;
  humanApprovalRequired: true;
  prNumber: string;
  diffLines: { type: 'context' | 'remove' | 'add'; code: string }[];
  logs: PipelineLogEntry[];
}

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

export interface PlanOption {
  id: 'poc' | 'core' | 'governance';
  name: string;
  audience: string;
  cadence: string;
  summary: string;
  deliverables: string[];
  ctaLabel: string;
  highlighted?: boolean;
}

export interface DiagnosticFormValues {
  name: string;
  email: string;
  companyAndRole: string;
  teamAndStack: string;
  planId: 'poc' | 'core' | 'governance';
  bottleneck: string;
}

export type DiagnosticFormErrors = Partial<Record<keyof DiagnosticFormValues, string>>;

export type FaqCategory = 'Arquitetura Hexagonal' | 'Governança ITIL' | 'Segurança & Sandbox';

export interface FaqItem {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
  guardrailNote: string;
}

export type CodeTransformationTier = 'N1' | 'N2' | 'N3';

export interface CodeTransformationStage {
  tier: CodeTransformationTier;
  tabLabel: string;
  stageTitle: string;
  summary: string;
  beforeFile: string;
  beforeIssue: string;
  beforeCode: string[];
  afterFile: string;
  afterPattern: string;
  afterCode: string[];
  principles: string[];
}

export const PIPELINE_SCENARIOS: PipelineScenario[] = [
  {
    id: 'piloto-calendar-sync',
    ticketCode: 'OPS-422',
    shortLabel: 'OPS-422 · piloto',
    title: 'Falha intermitente de sincronismo WhatsApp + Google Calendar',
    repository: 'piloto/ops-management-saas',
    branchName: 'fix/n3-ops422-calendar-idempotency-port',
    slaSummary: 'SLA P2 · 14m decorridos',
    blastRadius: '1 Port · 1 Worker Adapter (2 arquivos)',
    hexagonalLayer: 'Application Port + Cloudflare Worker Adapter',
    dryCheck: 'Auditoria DRY: 0 duplicações · Reuso de IdempotencyPolicy',
    testsPassed: '22/22 unitários + E2E em sandbox',
    humanApprovalRequired: true,
    prNumber: 'PR #1084',
    diffLines: [
      { type: 'context', code: '  async dispatchSlot(cmd: SyncCalendarCommand): Promise<void> {' },
      { type: 'remove', code: '-   await this.calendarPort.upsertEvent(cmd.sessionId, cmd.slot);' },
      { type: 'add', code: '+   await this.idempotencyPort.runOnce(cmd.webhookEventId, async () => {' },
      { type: 'add', code: '+     await this.calendarPort.upsertEvent(cmd.sessionId, cmd.slot);' },
      { type: 'add', code: '+   });' },
      { type: 'context', code: '  }' },
    ],
    logs: [
      {
        id: 'a-1',
        timestamp: '09:14:02',
        tier: 'N1',
        stageNumber: 1,
        phase: 'Triagem Técnica & SLA',
        message: 'Chamado OPS-422 classificado com SLA P2 e correlacionado ao Worker + Supabase.',
        detail: 'Contexto sanitizado sem PII · Fila corporativa priorizada automaticamente.',
        slaLabel: 'SLA N1: 18s',
        status: 'ok',
      },
      {
        id: 'a-2',
        timestamp: '09:14:38',
        tier: 'N2',
        stageNumber: 2,
        phase: 'RCA, Blast Radius & Auditoria DRY',
        message: 'Causa raiz isolada no webhook de agenda; 0 código duplicado necessário.',
        detail: 'Blast radius contido a CalendarSyncUseCase e CloudflareWebhookAdapter.',
        slaLabel: 'RCA N2: 36s',
        status: 'guardrail',
      },
      {
        id: 'a-3',
        timestamp: '09:15:19',
        tier: 'N2',
        stageNumber: 3,
        phase: 'Reprodução Determinística em Sandbox',
        message: 'Retentativa dupla WhatsApp→Calendar reproduzida em sandbox isolado.',
        detail: 'Teste de contrato falhou antes do patch, comprovando a race condition.',
        slaLabel: 'Sandbox OK',
        status: 'ok',
      },
      {
        id: 'a-4',
        timestamp: '09:16:04',
        tier: 'N3',
        stageNumber: 4,
        phase: 'Implementação Hexagonal & Testes E2E',
        message: 'Reutilizado IdempotencyPort canônico; 22/22 testes unitários e E2E verdes.',
        detail: 'Clean Code verificado · Zero acoplamento de infraestrutura no Core Domain.',
        slaLabel: '22/22 Passou',
        status: 'guardrail',
      },
      {
        id: 'a-5',
        timestamp: '09:16:28',
        tier: 'N3',
        stageNumber: 5,
        phase: 'PR Pronto · Human-in-the-Loop',
        message: 'PR #1084 aberto com laudo de RCA e memória arquitetural atualizada.',
        detail: 'Auto-merge bloqueado por política B2B. Aguardando aprovação do Tech Lead.',
        slaLabel: 'Revisão Humana',
        status: 'awaiting_human',
      },
    ],
  },
  {
    id: 'supabase-rls-timeout',
    ticketCode: 'OPS-418',
    shortLabel: 'OPS-418 · Supabase',
    title: 'Timeout na conciliação de repasses em lote via Edge Adapter',
    repository: 'finops/ledger-core-api',
    branchName: 'fix/n3-ops418-batch-cursor-adapter',
    slaSummary: 'SLA P1 · 11m decorridos',
    blastRadius: '1 Outbound Adapter (1 arquivo + 2 specs)',
    hexagonalLayer: 'Supabase Persistence Adapter',
    dryCheck: 'Auditoria DRY: Reuso de PaginatedCursorPolicy',
    testsPassed: '28/28 testes + E2E em sandbox',
    humanApprovalRequired: true,
    prNumber: 'PR #892',
    diffLines: [
      { type: 'context', code: '  export class LedgerBatchAdapter implements SettlementPort {' },
      { type: 'remove', code: '-   return this.db.from("entries").select("*").eq("cycle", cycleId);' },
      { type: 'add', code: '+   return this.cursorPolicy.streamByKeyset(' },
      { type: 'add', code: '+     (cursor) => this.db.fetchCyclePage(cycleId, cursor, 250)' },
      { type: 'add', code: '+   );' },
      { type: 'context', code: '  }' },
    ],
    logs: [
      {
        id: 'p-1',
        timestamp: '11:02:10',
        tier: 'N1',
        stageNumber: 1,
        phase: 'Triagem Técnica & SLA',
        message: '14 alertas HTTP 504 consolidados no chamado corporativo OPS-418.',
        detail: 'SLA P1 acionado · Fila financeira isolada para atendimento prioritário.',
        slaLabel: 'SLA N1: 12s',
        status: 'ok',
      },
      {
        id: 'p-2',
        timestamp: '11:02:44',
        tier: 'N2',
        stageNumber: 2,
        phase: 'RCA, Blast Radius & Auditoria DRY',
        message: 'Full-scan detectado no adaptador Supabase; PaginatedCursorPolicy localizada.',
        detail: 'Regras de cálculo financeiro no Core Domain permanecem intocadas.',
        slaLabel: 'RCA N2: 34s',
        status: 'guardrail',
      },
      {
        id: 'p-3',
        timestamp: '11:03:20',
        tier: 'N2',
        stageNumber: 3,
        phase: 'Reprodução Determinística em Sandbox',
        message: 'Massa sintética de 18 mil registros reproduziu timeout em 5.1s no sandbox.',
        detail: 'Baseline de latência e memória registrado no dossiê N2.',
        slaLabel: 'Sandbox OK',
        status: 'ok',
      },
      {
        id: 'p-4',
        timestamp: '11:03:58',
        tier: 'N3',
        stageNumber: 4,
        phase: 'Implementação Hexagonal & Testes E2E',
        message: 'Keyset pagination aplicada via policy compartilhada; latência caiu para 180ms.',
        detail: '28/28 testes aprovados · Lint arquitetural sem violações.',
        slaLabel: '28/28 Passou',
        status: 'guardrail',
      },
      {
        id: 'p-5',
        timestamp: '11:04:19',
        tier: 'N3',
        stageNumber: 5,
        phase: 'PR Pronto · Human-in-the-Loop',
        message: 'PR #892 pronto para code review com comparativo de performance anexo.',
        detail: 'Merge automático proibido. Aguardando sign-off da liderança técnica.',
        slaLabel: 'Revisão Humana',
        status: 'awaiting_human',
      },
    ],
  },
  {
    id: 'worker-auth-regression',
    ticketCode: 'OPS-431',
    shortLabel: 'OPS-431 · Workers',
    title: 'Expiração prematura de assinatura HMAC em Cloudflare Worker',
    repository: 'platform/edge-gateway',
    branchName: 'fix/n3-ops431-hmac-clock-skew-vo',
    slaSummary: 'SLA P2 · 9m decorridos',
    blastRadius: '1 Value Object · 1 Guard Spec',
    hexagonalLayer: 'Domain Security Value Object',
    dryCheck: 'Auditoria DRY: Unificado em SignedTimestampVO',
    testsPassed: '31/31 testes de contrato',
    humanApprovalRequired: true,
    prNumber: 'PR #647',
    diffLines: [
      { type: 'context', code: '  isWithinTolerance(receivedAtEpoch: number, nowEpoch: number): boolean {' },
      { type: 'remove', code: '-   return nowEpoch - receivedAtEpoch <= this.windowSeconds;' },
      { type: 'add', code: '+   return Math.abs(nowEpoch - receivedAtEpoch) <= this.windowSeconds;' },
      { type: 'context', code: '  }' },
    ],
    logs: [
      {
        id: 'f-1',
        timestamp: '14:40:05',
        tier: 'N1',
        stageNumber: 1,
        phase: 'Triagem Técnica & SLA',
        message: 'Ticket OPS-431 triado com assinatura de clock-skew entre regiões edge.',
        detail: 'SLA P2 dentro da meta · Segredos HMAC mantidos fora do contexto.',
        slaLabel: 'SLA N1: 15s',
        status: 'ok',
      },
      {
        id: 'f-2',
        timestamp: '14:40:31',
        tier: 'N2',
        stageNumber: 2,
        phase: 'RCA, Blast Radius & Auditoria DRY',
        message: 'Blast radius restrito ao Value Object SignedTimestampVO no domínio.',
        detail: 'Validação DRY evitou criar helper paralelo no adapter do Worker.',
        slaLabel: 'RCA N2: 26s',
        status: 'guardrail',
      },
      {
        id: 'f-3',
        timestamp: '14:41:05',
        tier: 'N2',
        stageNumber: 3,
        phase: 'Reprodução Determinística em Sandbox',
        message: 'Drift negativo de -2s simulado em sandbox reproduziu HTTP 401 indevido.',
        detail: 'Causa raiz confirmada com prova determinística.',
        slaLabel: 'Sandbox OK',
        status: 'ok',
      },
      {
        id: 'f-4',
        timestamp: '14:41:37',
        tier: 'N3',
        stageNumber: 4,
        phase: 'Implementação Hexagonal & Testes E2E',
        message: 'Patch mínimo aplicado com cobertura completa de borda temporal.',
        detail: '31/31 testes aprovados em ambiente isolado.',
        slaLabel: '31/31 Passou',
        status: 'guardrail',
      },
      {
        id: 'f-5',
        timestamp: '14:41:59',
        tier: 'N3',
        stageNumber: 5,
        phase: 'PR Pronto · Human-in-the-Loop',
        message: 'PR #647 vinculado ao ticket ITIL OPS-431 e pronto para revisão.',
        detail: 'Zero auto-merge. Padrão gravado na memória arquitetural do repositório.',
        slaLabel: 'Revisão Humana',
        status: 'awaiting_human',
      },
    ],
  },
];

export const ITIL_STAGES: ItilStageSpec[] = [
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
      'Abre um Pull Request enxuto e auditável com laudo de RCA, mapa de arquivos afetados e logs dos testes. O HexaFlow nunca realiza merge automático: a decisão final pertence sempre ao Tech Lead ou Arquiteto.',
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
      'Cada comentário de revisão humana e decisão arquitetural aprovada alimenta a memória proprietária da empresa no HexaFlow, tornando os próximos PRs ainda mais aderentes às convenções do seu time.',
    inputArtifact: 'Revisões de PR + Decisões de arquitetura (ADRs)',
    guardrail: 'Memória isolada por tenant corporativo (sem treinamento cruzado)',
    outputArtifact: 'Base viva de padrões que reduz retrabalho a cada sprint',
  },
];

export const COMPARISON_ROWS = [
  {
    criterion: 'Escopo de Atuação',
    generic: 'Licença individual no editor do dev; não gerencia fila corporativa, SLA ou backlog operacional.',
    hexaflow: 'Infraestrutura B2B de Autonomous Engineering Ops conectada à fila de tickets e processo da empresa.',
  },
  {
    criterion: 'Arquitetura',
    generic: 'Edita arquivos oportunisticamente; vaza regra de negócio para controllers, workers ou adapters.',
    hexaflow: 'Respeita Arquitetura Hexagonal (Ports & Adapters) rigorosamente, mantendo o Core Domain blindado.',
  },
  {
    criterion: 'Dívida Técnica (DRY)',
    generic: 'Gera código duplicado e helpers descartáveis a cada prompt, elevando o custo de manutenção.',
    hexaflow: 'Auditoria DRY nativa que localiza e reutiliza abstrações, policies e contratos canônicos do projeto.',
  },
  {
    criterion: 'Governança ITIL',
    generic: 'Sem vínculo entre triagem N1, causa raiz N2 e entrega N3; difícil auditar em compliance.',
    hexaflow: 'Rastreabilidade completa N1 → N2 → N3 → Pull Request → Feedback Loop com trilha auditável.',
  },
  {
    criterion: 'Segurança em Produção',
    generic: 'Sem contenção de Blast Radius ou sandbox determinístico; risco elevado de regressões silenciosas.',
    hexaflow: 'Execução sandboxed, validação de testes E2E/contrato e Human-in-the-Loop obrigatório (zero auto-merge).',
  },
];

export const PLAN_OPTIONS: PlanOption[] = [
  {
    id: 'poc',
    name: 'Descoberta · Open-Source',
    audience: 'Dev Sênior · Self-Hosted em 1 projeto',
    cadence: 'Grátis · Apache-2.0',
    summary:
      'Instale o motor via Docker ou CLI em um projeto específico para testar triagem automática, diagnóstico via AST e geração de PRs usando sua própria chave de API (BYOK) ou Ollama.',
    deliverables: [
      'Execução 100% na sua infra via Docker ou CLI (npx)',
      'Modelos locais (Ollama) ou BYOK sem lock-in',
      '4 módulos auditáveis: boundary-guard, dry-audit, pii-redactor, pr-evidence',
      'Regras versionadas em AGENTS.md e .hexaflow/rules.json',
    ],
    ctaLabel: 'Testar Self-Hosted (Grátis)',
  },
  {
    id: 'core',
    name: 'Expansão · Pro Cloud',
    audience: 'Tech Lead · Múltiplos repositórios sem infra',
    cadence: '$49 a $199/mês',
    summary:
      'Para quem já validou o motor, mas não quer manter filas, workers ou configurar sandboxes de teste. Conecte múltiplos repositórios e rode testes automatizados antes da abertura do PR.',
    deliverables: [
      'Conectores gerenciados (Sentry, Datadog, CloudWatch, Zoho/Zendesk)',
      'Sandboxes efêmeros e workers N1 → N2 → N3 gerenciados',
      'Testes unitários e E2E automatizados antes de abrir o PR',
      'Multi-repositório com explicação técnica e plano de rollback',
    ],
    ctaLabel: 'Começar na Cloud (Grátis)',
    highlighted: true,
  },
  {
    id: 'governance',
    name: 'Escala · Enterprise',
    audience: 'CTO · Padrão de resiliência corporativa',
    cadence: 'Contratos Anuais',
    summary:
      'Adote o HexaFlow como padrão de resiliência da empresa inteira com VPC Peering, Zero-Data Retention, controle granular de aprovação e Memória Histórica de Incidentes.',
    deliverables: [
      'VPC Peering e isolamento dedicado de rede corporativa',
      'Zero-Data Retention com sanitização estrita de PII na entrada',
      'Controle de permissões (quem pode aprovar PRs gerados por máquina)',
      'Memória Histórica de Incidentes compartilhada entre squads',
    ],
    ctaLabel: 'Falar com Arquitetura Enterprise',
  },
];

export function getScenarioById(id: string): PipelineScenario {
  return PIPELINE_SCENARIOS.find((s) => s.id === id) ?? PIPELINE_SCENARIOS[0];
}

export function getVisibleLogs(scenario: PipelineScenario, stepCount: number): PipelineLogEntry[] {
  const clamped = Math.max(1, Math.min(stepCount, scenario.logs.length));
  return scenario.logs.slice(0, clamped);
}

export function getStageProgressPercent(stepCount: number, totalSteps: number): number {
  if (totalSteps <= 0) return 0;
  const clamped = Math.max(0, Math.min(stepCount, totalSteps));
  return Math.round((clamped / totalSteps) * 100);
}

export function validateDiagnosticForm(values: DiagnosticFormValues): {
  valid: boolean;
  errors: DiagnosticFormErrors;
  sanitized: DiagnosticFormValues;
} {
  const sanitized: DiagnosticFormValues = {
    name: values.name.trim(),
    email: values.email.trim(),
    companyAndRole: values.companyAndRole.trim(),
    teamAndStack: values.teamAndStack.trim(),
    planId: values.planId,
    bottleneck: values.bottleneck.trim(),
  };

  const errors: DiagnosticFormErrors = {};

  if (sanitized.name.length < 2) {
    errors.name = 'Informe seu nome completo.';
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(sanitized.email)) {
    errors.email = 'Informe um e-mail corporativo válido.';
  }

  if (sanitized.companyAndRole.length < 3) {
    errors.companyAndRole = 'Informe empresa e cargo (ex.: CTO na Acme).';
  }

  if (sanitized.teamAndStack.length < 3) {
    errors.teamAndStack = 'Informe o tamanho do time e a stack principal.';
  }

  if (sanitized.bottleneck.length < 10) {
    errors.bottleneck = 'Descreva brevemente o principal gargalo operacional (mín. 10 caracteres).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'hexagonal-boundaries',
    category: 'Arquitetura Hexagonal',
    question: 'Como o HexaFlow impede que a IA viole as fronteiras entre Domain, Ports e Adapters?',
    answer:
      'Na fase N2, a esteira constrói o grafo AST e mapeia os contratos explícitos de entrada e saída (Inbound/Outbound Ports). Durante o estágio N3, validadores arquiteturais automatizados bloqueiam qualquer importação direta de SDKs externos, banco de dados (ex.: Supabase) ou camadas HTTP/Workers dentro do Core Domain antes da abertura do Pull Request.',
    guardrailNote: 'Guardrail ativo: Dependency Fitness Check + Isolamento estrito de Ports & Adapters',
  },
  {
    id: 'zero-auto-merge',
    category: 'Governança ITIL',
    question: 'Por que o HexaFlow opera com zero auto-merge e como funciona o Human-in-the-Loop?',
    answer:
      'Sob governança ITIL de Change Control, alterações autônomas nunca são aplicadas diretamente na branch principal. A esteira entrega o Pull Request enxuto acompanhado do laudo de RCA (N2), mapa de Blast Radius, auditoria DRY e evidência dos testes em sandbox, cabendo exclusivamente ao Tech Lead ou Arquiteto aprovar o merge.',
    guardrailNote: 'Guardrail ativo: Auto-merge bloqueado por política corporativa em todos os repositórios',
  },
  {
    id: 'sandbox-pii-isolation',
    category: 'Segurança & Sandbox',
    question: 'Como segredos, credenciais de produção e dados sensíveis (PII) são protegidos na esteira?',
    answer:
      'Na triagem N1, payloads de chamados e logs passam por sanitização automática de PII e tokens antes de qualquer inferência. A reprodução da falha (N2) e a validação de patch (N3) executam em containers sandboxed efêmeros e isolados da rede de produção, usando dados sintéticos e sem exposição de variáveis sensíveis ou treinamento cruzado de modelos.',
    guardrailNote: 'Guardrail ativo: Sanitização N1 de PII + Runners sandboxed efêmeros sem segredos reais',
  },
  {
    id: 'dry-audit-prevention',
    category: 'Arquitetura Hexagonal',
    question: 'Como a auditoria DRY evita a proliferação de código duplicado e helpers descartáveis?',
    answer:
      'Antes de escrever qualquer linha de código no N3, o estágio N2 executa uma varredura semântica e estrutural no repositório para localizar Policies, Value Objects, Ports e utilitários canônicos já existentes. O plano de correção exige reuso explícito desses componentes e reprova patches que introduzam lógica redundante.',
    guardrailNote: 'Guardrail ativo: Auditoria DRY obrigatória no estágio N2 antes da geração de patch N3',
  },
  {
    id: 'blast-radius-p1-p2',
    category: 'Governança ITIL',
    question: 'O que acontece quando um incidente P1/P2 exige alteração ampla ou ultrapassa o Blast Radius?',
    answer:
      'Cada ticket recebe um limite explícito de Blast Radius calculado na análise N2. Se o diagnóstico identificar que a correção exige refatoração estrutural fora da camada segura ou não houver cobertura de testes de contrato/E2E suficiente, o HexaFlow interrompe a geração automática e entrega o dossiê completo de RCA para decisão imediata do time sênior.',
    guardrailNote: 'Guardrail ativo: Contenção de Blast Radius + Escalonamento determinístico para liderança',
  },
  {
    id: 'itil-stack-integration',
    category: 'Segurança & Sandbox',
    question: 'Precisamos migrar de ferramentas de tickets ou refatorar o legado para implantar o HexaFlow?',
    answer:
      'Não. O HexaFlow conecta-se em paralelo à operação existente via conectores com escopo mínimo (Jira, Linear, Zendesk, GitHub/GitLab, logs/traces e runners CI). Em sistemas legados ou híbridos, as regras hexagonais podem ser aplicadas incrementalmente por módulo crítico — começando por integrações externas como WhatsApp, Google Calendar, Supabase e Workers.',
    guardrailNote: 'Guardrail ativo: Conectores least-privilege + Adoção incremental sem reescrita de legado',
  },
];

export function toggleFaqId(openIds: string[], targetId: string): string[] {
  if (openIds.includes(targetId)) {
    return openIds.filter((id) => id !== targetId);
  }
  return [...openIds, targetId];
}

export const CODE_TRANSFORMATIONS: CodeTransformationStage[] = [
  {
    tier: 'N1',
    tabLabel: 'N1 · Triagem',
    stageTitle: 'Sanitização de Entrada & Separação de Inbound Adapter',
    summary:
      'Na etapa N1, o HexaFlow isola o payload externo (webhook WhatsApp) em um Inbound Adapter tipado, removendo PII e impedindo que o handler HTTP acesse o Supabase ou regras de domínio diretamente.',
    beforeFile: 'workers/whatsapp-webhook.ts',
    beforeIssue: 'Acoplamento HTTP + Banco + PII exposta',
    beforeCode: [
      'export async function handleWebhook(req: Request) {',
      '  const body: any = await req.json();',
      '  console.log("Payload:", body); // vaza telefone e token',
      '  const { data } = await supabase',
      '    .from("schedules")',
      '    .insert({ phone: body.from, slot: body.date });',
      '  return new Response(JSON.stringify(data));',
      '}',
    ],
    afterFile: 'adapters/inbound/WhatsAppWebhookAdapter.ts',
    afterPattern: 'Inbound Adapter -> Input Port DTO',
    afterCode: [
      'export class WhatsAppWebhookAdapter {',
      '  constructor(private readonly port: ScheduleSlotPort) {}',
      '',
      '  async handle(req: Request): Promise<Response> {',
      '    const cmd = ScheduleCommand.fromSanitizedWebhook(',
      '      await req.json()',
      '    );',
      '    await this.port.execute(cmd);',
      '    return Response.json({ accepted: true }, { status: 202 });',
      '  }',
      '}',
    ],
    principles: [
      'Sanitização de PII na fronteira N1',
      'Inbound Adapter sem regra de negócio',
      'Contrato explícito via Input Port',
    ],
  },
  {
    tier: 'N2',
    tabLabel: 'N2 · RCA & DRY',
    stageTitle: 'Auditoria DRY & Inversão de Dependência por Port',
    summary:
      'Na etapa N2, o diagnóstico de causa raiz (RCA) identifica lógica duplicada de retentativa e substitui chamadas ad-hoc pelo Port canônico de idempotência já existente no projeto.',
    beforeFile: 'services/calendar-sync-helper.ts',
    beforeIssue: 'Lógica duplicada + Race condition',
    beforeCode: [
      'export async function syncCalendar(id: string, slot: string) {',
      '  try {',
      '    await fetch("https://www.googleapis.com/calendar/v3/...", {',
      '      method: "POST",',
      '      body: JSON.stringify({ id, slot }),',
      '    });',
      '  } catch (err) {',
      '    // retry manual duplicado em 3 arquivos diferentes',
      '    await new Promise((r) => setTimeout(r, 400));',
      '    await fetch("https://www.googleapis.com/calendar/v3/...");',
      '  }',
      '}',
    ],
    afterFile: 'application/use-cases/SyncCalendarUseCase.ts',
    afterPattern: 'Auditoria DRY · Reuso de IdempotencyPort',
    afterCode: [
      'export class SyncCalendarUseCase implements ScheduleSlotPort {',
      '  constructor(',
      '    private readonly calendar: CalendarGatewayPort,',
      '    private readonly idempotency: IdempotencyPort',
      '  ) {}',
      '',
      '  async execute(cmd: ScheduleCommand): Promise<void> {',
      '    await this.idempotency.runOnce(cmd.eventKey, () =>',
      '      this.calendar.upsertAppointment(cmd.slot)',
      '    );',
      '  }',
      '}',
    ],
    principles: [
      'Zero código duplicado (DRY)',
      'Blast Radius contido em 1 Use Case',
      'Inversão de dependência via Outbound Ports',
    ],
  },
  {
    tier: 'N3',
    tabLabel: 'N3 · Sandbox',
    stageTitle: 'Clean Code, Pure Core Domain & Testes Determinísticos',
    summary:
      'Na etapa N3 em sandbox efêmero, o domínio aplica early returns legíveis, injeta relógio/repositório via Ports e valida toda a suíte unitária e E2E antes de abrir o PR para revisão humana.',
    beforeFile: 'legacy/confirm-appointment.ts',
    beforeIssue: 'Estado implícito + Não testável',
    beforeCode: [
      'export async function confirm(slot: any) {',
      '  if (slot) {',
      '    if (slot.status !== "CANCELLED") {',
      '      if (new Date(slot.startsAt) > new Date()) {',
      '        await db.query("UPDATE slots SET ok=1", [slot.id]);',
      '        return true;',
      '      }',
      '    }',
      '  }',
      '  return false;',
      '}',
    ],
    afterFile: 'domain/entities/AppointmentSlot.ts',
    afterPattern: 'Pure Domain + Early Return + ClockPort',
    afterCode: [
      'export class AppointmentSlot {',
      '  confirm(nowUtc: Instant): DomainResult<SlotConfirmed> {',
      '    if (this.status === "CANCELLED") {',
      '      return DomainResult.fail("SLOT_CANCELLED");',
      '    }',
      '    if (!this.startsAt.isAfter(nowUtc)) {',
      '      return DomainResult.fail("SLOT_EXPIRED");',
      '    }',
      '    this.status = "CONFIRMED";',
      '    return DomainResult.ok(new SlotConfirmed(this.id));',
      '  }',
      '}',
    ],
    principles: [
      'Clean Code com Early Returns',
      'Core Domain 100% isolado de SQL/SDKs',
      'Testes determinísticos + E2E em sandbox',
    ],
  },
];

export function getCodeTransformationByTier(tier: CodeTransformationTier): CodeTransformationStage {
  return CODE_TRANSFORMATIONS.find((item) => item.tier === tier) ?? CODE_TRANSFORMATIONS[0];
}

export type GlossaryTermKey =
  | 'itil'
  | 'hexagonal'
  | 'ports_adapters'
  | 'dry'
  | 'clean_code'
  | 'rca'
  | 'blast_radius'
  | 'human_in_the_loop'
  | 'sandbox'
  | 'sla'
  | 'e2e'
  | 'ast'
  | 'pii'
  | 'core_domain'
  | 'value_object'
  | 'inbound_adapter'
  | 'outbound_ports'
  | 'early_return'
  | 'supabase'
  | 'workers'
  | 'open_core'
  | 'self_hosted'
  | 'pull_request'
  | 'webhook'
  | 'byok'
  | 'ollama'
  | 'auto_merge'
  | 'zero_data_retention'
  | 'stack_trace'
  | 'hmac'
  | 'backoff'
  | 'vendor_lock_in'
  | 'vpc_peering'
  | 'sso_rbac'
  | 'monorepo'
  | 'docker'
  | 'apache_2'
  | 'observabilidade'
  | 'rollback'
  | 'deterministic'
  | 'dto'
  | 'strangler_fig'
  | 'greenfield'
  | 'orm'
  | 'fakes_stubs'
  | 'controller'
  | 'adapter_layer';

export interface GlossaryEntry {
  key: GlossaryTermKey;
  term: string;
  category: string;
  summary: string;
  impact: string;
}

export const TECHNICAL_GLOSSARY: Record<GlossaryTermKey, GlossaryEntry> = {
  itil: {
    key: 'itil',
    term: 'Governança ITIL (N1 → N2 → N3)',
    category: 'Gestão Operacional',
    summary:
      'Framework corporativo que organiza chamados em níveis progressivos: N1 (triagem e SLA), N2 (investigação de causa raiz) e N3 (engenharia de correção e testes).',
    impact: 'Garante rastreabilidade ponta a ponta entre o incidente aberto e o Pull Request entregue.',
  },
  hexagonal: {
    key: 'hexagonal',
    term: 'Arquitetura Hexagonal',
    category: 'Arquitetura de Software',
    summary:
      'Modelo estrutural que isola as regras de negócio (Core Domain) no centro da aplicação, comunicando-se com o mundo externo apenas por contratos bem definidos.',
    impact: 'Impede que mudanças em APIs, bancos ou filas quebrem a lógica principal da empresa.',
  },
  ports_adapters: {
    key: 'ports_adapters',
    term: 'Ports & Adapters',
    category: 'Arquitetura Hexagonal',
    summary:
      'Ports são interfaces abstratas de entrada/saída; Adapters são as implementações concretas que conectam o domínio a serviços externos como bancos, webhooks ou Git.',
    impact: 'Bloqueia importações diretas de SDKs ou infraestrutura dentro do núcleo de negócio.',
  },
  dry: {
    key: 'dry',
    term: "DRY (Don't Repeat Yourself)",
    category: 'Qualidade & Dívida Técnica',
    summary:
      'Princípio que exige que cada regra ou política exista em uma única fonte canônica de verdade, evitando trechos duplicados espalhados pelo repositório.',
    impact: 'Auditoria automática reaproveita políticas e contratos existentes antes de gerar um patch.',
  },
  clean_code: {
    key: 'clean_code',
    term: 'Clean Code',
    category: 'Engenharia de Código',
    summary:
      'Conjunto de práticas para escrever código claro, modular e previsível — com funções coesas, nomes explícitos e baixa complexidade.',
    impact: 'Reduz o tempo de code review humano e facilita manutenção futura pelo time interno.',
  },
  rca: {
    key: 'rca',
    term: 'RCA (Root Cause Analysis)',
    category: 'Diagnóstico Técnico',
    summary:
      'Análise técnica que comprova a origem exata de um bug ou incidente antes de propor qualquer alteração de código.',
    impact: 'Todo PR gerado nasce acompanhado do laudo de causa raiz reproduzido em sandbox.',
  },
  blast_radius: {
    key: 'blast_radius',
    term: 'Blast Radius (Raio de Impacto)',
    category: 'Segurança de Mudança',
    summary:
      'Escopo máximo de arquivos, módulos ou serviços que uma alteração pode afetar caso algo dê errado.',
    impact: 'Contido na etapa de diagnóstico para impedir que um bug simples vire uma refatoração arriscada.',
  },
  human_in_the_loop: {
    key: 'human_in_the_loop',
    term: 'Human-in-the-Loop',
    category: 'Governança Corporativa',
    summary:
      'Modelo em que a automação prepara diagnóstico, patch e testes, mas a decisão final de aprovar e publicar em produção é sempre humana.',
    impact: 'Zero merge automático: apenas engenheiros ou Tech Leads aprovam o Pull Request.',
  },
  sandbox: {
    key: 'sandbox',
    term: 'Sandbox Isolado',
    category: 'Segurança & Isolamento',
    summary:
      'Ambiente efêmero isolado da rede e do banco de produção onde o erro é reproduzido e a suíte de testes valida a correção com segurança.',
    impact: 'Protege dados reais e garante que nenhum comando experimental afete clientes.',
  },
  sla: {
    key: 'sla',
    term: 'SLA (Service Level Agreement)',
    category: 'Operação & Confiabilidade',
    summary:
      'Acordo de nível de serviço que define prazos máximos de resposta, triagem e disponibilidade para incidentes corporativos.',
    impact: 'Prioriza automaticamente incidentes críticos mantendo auditoria e governança.',
  },
  e2e: {
    key: 'e2e',
    term: 'Testes E2E (End-to-End)',
    category: 'Validação Contínua',
    summary:
      'Testes que validam o fluxo completo de ponta a ponta — da entrada do evento até a persistência e integração externa.',
    impact: 'Nenhum Pull Request é aberto sem comprovar que o fluxo crítico passa integralmente.',
  },
  ast: {
    key: 'ast',
    term: 'AST (Abstract Syntax Tree)',
    category: 'Análise Estática de Código',
    summary:
      'Árvore sintática abstrata que representa a estrutura exata do código-fonte (funções, tipos, imports e chamadas) sem depender de "chutes" por texto.',
    impact: 'Permite mapear dependências reais, isolar a causa raiz e validar fronteiras hexagonais.',
  },
  pii: {
    key: 'pii',
    term: 'PII (Dados Pessoais Sensíveis)',
    category: 'Privacidade & Compliance',
    summary:
      'Informações que identificam pessoas ou expõem segredos (CPF, telefone, e-mail, tokens, URIs de banco) presentes em logs e payloads.',
    impact: 'Mascaradas automaticamente na entrada antes de qualquer análise ou inferência.',
  },
  core_domain: {
    key: 'core_domain',
    term: 'Core Domain (Núcleo de Domínio)',
    category: 'Arquitetura Hexagonal',
    summary:
      'Núcleo central que concentra as regras de negócio exclusivas da aplicação, sem importar bibliotecas HTTP, bancos de dados ou SDKs externos.',
    impact: 'Permanece 100% blindado contra acoplamento com infraestrutura (Zero Infra Imports).',
  },
  value_object: {
    key: 'value_object',
    term: 'Value Object',
    category: 'Domain-Driven Design',
    summary:
      'Objeto imutável definido pelo seu valor (como janela de tempo ou assinatura HMAC) que garante regras de validação em um único lugar.',
    impact: 'Evita validações repetidas e inconsistentes espalhadas por controllers e helpers.',
  },
  inbound_adapter: {
    key: 'inbound_adapter',
    term: 'Inbound Ports & Adapters',
    category: 'Arquitetura Hexagonal',
    summary:
      'Camada de entrada que recebe eventos externos (webhooks de Sentry, Datadog, CloudWatch ou filas) e os traduz em comandos tipados para o núcleo.',
    impact: 'Mantém detalhes de protocolo HTTP e payloads brutos fora do Core Domain.',
  },
  outbound_ports: {
    key: 'outbound_ports',
    term: 'Outbound Ports & Adapters',
    category: 'Arquitetura Hexagonal',
    summary:
      'Contratos de saída declarados pelo núcleo para interagir com o mundo externo (abrir Pull Request no GitHub/GitLab ou notificar o Slack).',
    impact: 'Permite testar o motor inteiro em sandbox com substitutos determinísticos.',
  },
  early_return: {
    key: 'early_return',
    term: 'Early Return',
    category: 'Clean Code',
    summary:
      'Padrão de fluxo que valida e retorna casos de erro no início da função, eliminando múltiplos níveis de `if` aninhados.',
    impact: 'Torna regras críticas fáceis de ler e auditar durante a revisão do Pull Request.',
  },
  supabase: {
    key: 'supabase',
    term: 'Supabase',
    category: 'Infraestrutura de Dados',
    summary:
      'Plataforma Postgres gerenciada com autenticação, RLS e APIs — encapsulada estritamente como um Outbound Adapter de persistência.',
    impact: 'Queries e políticas ficam isoladas fora do núcleo de regras da empresa.',
  },
  workers: {
    key: 'workers',
    term: 'Workers & Edge Runtime',
    category: 'Processamento Assíncrono',
    summary:
      'Processos ou funções distribuídas que escutam filas e webhooks em segundo plano para processar eventos sem travar a API principal.',
    impact: 'Eventos são sanitizados na fronteira antes de acionar a análise AST.',
  },
  open_core: {
    key: 'open_core',
    term: 'Open-Core',
    category: 'Modelo Open-Source',
    summary:
      'Modelo em que o motor principal é 100% código aberto (auditoria livre no GitHub), enquanto recursos gerenciados em nuvem e governança corporativa são opcionais.',
    impact: 'Você valida e roda o mesmo motor localmente sem depender de caixa-preta.',
  },
  self_hosted: {
    key: 'self_hosted',
    term: 'Self-Hosted',
    category: 'Implantação & Soberania',
    summary:
      'Execução integral da plataforma dentro dos seus próprios servidores ou máquina local via Docker, sem trafegar código para infraestrutura externa.',
    impact: 'Controle total sobre rede, chaves de IA e dados sensíveis no plano Community.',
  },
  pull_request: {
    key: 'pull_request',
    term: 'Pull Request (PR)',
    category: 'Fluxo Git & Code Review',
    summary:
      'Solicitação formal no GitHub ou GitLab que agrupa uma correção em branch separada para revisão técnica antes de entrar no código principal.',
    impact: 'O Hexatriage entrega o PR já testado, com diagnóstico de causa raiz e plano de rollback.',
  },
  webhook: {
    key: 'webhook',
    term: 'Webhook',
    category: 'Integração em Tempo Real',
    summary:
      'Chamada HTTP automática disparada por serviços como Sentry, Stripe ou Datadog no instante exato em que ocorre um erro ou evento.',
    impact: 'Dispara a triagem autônoma em milissegundos sem precisar consultar logs manualmente.',
  },
  byok: {
    key: 'byok',
    term: 'BYOK (Bring Your Own Key)',
    category: 'Soberania de IA',
    summary:
      'Sigla para "Traga Sua Própria Chave": você conecta diretamente suas credenciais da OpenAI, Anthropic ou Gemini sem intermediários.',
    impact: 'Zero markup sobre tokens e controle direto de faturamento e privacidade no seu provedor.',
  },
  ollama: {
    key: 'ollama',
    term: 'Ollama (Modelos Locais)',
    category: 'IA On-Premise',
    summary:
      'Ferramenta open-source para executar modelos de linguagem (LLMs) localmente na sua própria máquina ou servidor privado, sem acesso à internet.',
    impact: 'Permite análise de incidentes com 100% dos dados permanecendo dentro da sua rede.',
  },
  auto_merge: {
    key: 'auto_merge',
    term: 'Auto-Merge (Bloqueado)',
    category: 'Segurança em Produção',
    summary:
      'Prática arriscada em que uma automação aplica código diretamente na branch principal (`main`) sem revisão de um engenheiro.',
    impact: 'No Hexatriage, `autoMerge: false` é uma trava arquitetural obrigatória em todos os planos.',
  },
  zero_data_retention: {
    key: 'zero_data_retention',
    term: 'Zero-Data Retention',
    category: 'Privacidade & Compliance',
    summary:
      'Política técnica e contratual que proíbe armazenar logs, trechos de código ou diffs após o processamento — e impede uso para treinar modelos externos.',
    impact: 'Seu código proprietário nunca alimenta bases de treinamento de terceiros.',
  },
  stack_trace: {
    key: 'stack_trace',
    term: 'Stack Trace',
    category: 'Diagnóstico de Erros',
    summary:
      'Rastro completo da sequência de chamadas de funções no momento em que ocorreu uma exceção, indicando arquivo e linha exata da falha.',
    impact: 'Cruzado diretamente com a AST e o histórico de commits para isolar a causa raiz.',
  },
  hmac: {
    key: 'hmac',
    term: 'Verificação HMAC',
    category: 'Segurança de Webhooks',
    summary:
      'Assinatura criptográfica gerada com chave secreta compartilhada para autenticar que o webhook realmente veio de uma origem confiável.',
    impact: 'Bloqueia payloads forjados ou adulterados antes mesmo de entrarem na fila de triagem.',
  },
  backoff: {
    key: 'backoff',
    term: 'Retry Exponencial (Backoff)',
    category: 'Resiliência de Sistemas',
    summary:
      'Política que repete operações após falhas temporárias aumentando progressivamente o intervalo de espera para não derrubar o banco ou API.',
    impact: 'Evita cascata de timeouts quando conexões atingem pico transiente em produção.',
  },
  vendor_lock_in: {
    key: 'vendor_lock_in',
    term: 'Vendor Lock-In',
    category: 'Liberdade Arquitetural',
    summary:
      'Dependência rígida de um único fornecedor ou plataforma proprietária que torna difícil ou caro migrar seu código e fluxo depois.',
    impact: 'Núcleo Apache 2.0, BYOK e Ollama garantem liberdade para rodar local ou na Cloud.',
  },
  vpc_peering: {
    key: 'vpc_peering',
    term: 'VPC Peering & Runners Dedicados',
    category: 'Infraestrutura Enterprise',
    summary:
      'Interconexão privada direta entre redes na nuvem com executores isolados, evitando que código e logs trafeguem pela internet pública.',
    impact: 'Atende requisitos rígidos de segurança bancária, LGPD e compliance corporativo.',
  },
  sso_rbac: {
    key: 'sso_rbac',
    term: 'SSO SAML & RBAC',
    category: 'Controle de Acesso',
    summary:
      'Login único corporativo (Single Sign-On via SAML) combinado com permissões baseadas em função (Role-Based Access Control) para auditoria.',
    impact: 'Define com precisão quem na organização pode aprovar e revisar alterações críticas.',
  },
  monorepo: {
    key: 'monorepo',
    term: 'Monorepos & Microsserviços',
    category: 'Topologia de Código',
    summary:
      'Monorepos reúnem vários pacotes/serviços em um único repositório Git; microsserviços dividem o sistema em serviços independentes conectados por rede.',
    impact: 'A análise AST e cross-repo rastreia impactos entre serviços sem perder contexto.',
  },
  docker: {
    key: 'docker',
    term: 'Docker (Container)',
    category: 'Empacotamento & Execução',
    summary:
      'Plataforma de containers que empacota o motor com todas as dependências em uma imagem portátil e isolada, pronta para rodar em um comando.',
    impact: 'Permite subir o Hexatriage localmente em segundos com isolamento garantido.',
  },
  apache_2: {
    key: 'apache_2',
    term: 'Licença Apache 2.0',
    category: 'Licenciamento Open-Source',
    summary:
      'Licença open-source permissiva amplamente adotada em infraestrutura corporativa, permitindo uso comercial, inspeção e modificação com proteção de patentes.',
    impact: 'Garante uso seguro e auditável em empresas sem restrições virais de código.',
  },
  observabilidade: {
    key: 'observabilidade',
    term: 'Observabilidade (Logs, Traces & Métricas)',
    category: 'Monitoramento em Produção',
    summary:
      'Conjunto de sinais emitidos pelo sistema em produção (erros no Sentry, latência p99 no Datadog, alarmes no CloudWatch e breadcrumbs) para entender falhas.',
    impact: 'Alimenta o Hexatriage com contexto real no segundo em que um incidente acontece.',
  },
  rollback: {
    key: 'rollback',
    term: 'Plano de Rollback',
    category: 'Segurança de Deploy',
    summary:
      'Procedimento seguro e documentado para desfazer imediatamente uma alteração caso surjam anomalias após o deploy.',
    impact: 'Todo Pull Request validado já inclui instruções claras de reversão segura.',
  },
  deterministic: {
    key: 'deterministic',
    term: 'Análise Determinística',
    category: 'Confiabilidade Técnica',
    summary:
      'Processo baseado em regras verificáveis (AST, contratos e testes reais) que produz resultados consistentes e auditáveis, em vez de "adivinhações".',
    impact: 'Reduz alucinações e ruído antes mesmo de abrir um Pull Request para o time.',
  },
  dto: {
    key: 'dto',
    term: 'DTO (Data Transfer Object)',
    category: 'Arquitetura de Software',
    summary:
      'Objeto simples e fortemente tipado usado para transportar dados entre camadas (como do Adapter de entrada para o caso de uso) sem expor entidades internas.',
    impact: 'Garante validação de fronteira e desacoplamento limpo entre camadas.',
  },
  strangler_fig: {
    key: 'strangler_fig',
    term: 'Strangler Fig (Migração Incremental)',
    category: 'Sustentação & Legado',
    summary:
      'Estratégia que encapsula trechos legados atrás de Adapters e migra fluxos críticos gradualmente para um núcleo limpo, sem precisar reescrever o sistema inteiro de uma vez.',
    impact: 'Permite modernizar sistemas em produção com risco controlado e entregas contínuas.',
  },
  greenfield: {
    key: 'greenfield',
    term: 'Projeto Greenfield (Projeto Novo)',
    category: 'Arquitetura de Software',
    summary:
      'Sistema construído do zero, sem código legado prévio — onde decisões de infraestrutura como banco, fila ou framework podem ser adiadas por trás de contratos.',
    impact: 'Evita acoplamento precoce e previne dívida técnica enquanto o produto cresce.',
  },
  orm: {
    key: 'orm',
    term: 'ORM (Mapeamento Objeto-Relacional)',
    category: 'Persistência de Dados',
    summary:
      'Biblioteca (como Prisma, Drizzle ou TypeORM) que traduz objetos da aplicação em tabelas e queries SQL do banco de dados.',
    impact: 'Na Arquitetura Hexagonal, o ORM fica restrito aos Outbound Adapters, nunca no Core Domain.',
  },
  fakes_stubs: {
    key: 'fakes_stubs',
    term: 'Fakes & Stubs (Dublês de Teste)',
    category: 'Qualidade & Testes',
    summary:
      'Implementações leves em memória que simulam bancos de dados ou APIs externas seguindo exatamente o contrato de um Port.',
    impact: 'Permite rodar testes de regra de negócio em milissegundos, sem subir Docker ou rede.',
  },
  controller: {
    key: 'controller',
    term: 'Controller (Camada HTTP)',
    category: 'Arquitetura Web',
    summary:
      'Ponto de entrada que recebe requisições HTTP, valida parâmetros de transporte e aciona um caso de uso sem conter regras de negócio.',
    impact: 'Mantém rotas finas e impede que regras fiquem presas a um framework web.',
  },
  adapter_layer: {
    key: 'adapter_layer',
    term: 'Adapter (Camada Adaptadora)',
    category: 'Arquitetura Hexagonal',
    summary:
      'Implementação concreta que traduz o mundo externo (banco SQL, API REST, fila, provedor de IA) para a interface definida por um Port do domínio.',
    impact: 'Permite trocar fornecedores ou corrigir falhas de integração sem alterar o Core Domain.',
  },
};

const GLOSSARY_PATTERNS: Array<{ regex: RegExp; key: GlossaryTermKey }> = [
  { regex: /\bZero-Data Retention\b/i, key: 'zero_data_retention' },
  { regex: /\bPorts\s*&\s*Adapters\b/i, key: 'ports_adapters' },
  { regex: /\bArquitetura Hexagonal\b/i, key: 'hexagonal' },
  { regex: /\bHuman-in-the-Loop\b/i, key: 'human_in_the_loop' },
  { regex: /\bHuman Review\b/i, key: 'human_in_the_loop' },
  { regex: /\bBlast Radius\b/i, key: 'blast_radius' },
  { regex: /\bClean Code\b/i, key: 'clean_code' },
  { regex: /\bCore Domain\b/i, key: 'core_domain' },
  { regex: /\bHexatriage Core\b/i, key: 'core_domain' },
  { regex: /\bValue Objects?\b/i, key: 'value_object' },
  { regex: /\bInbound (?:Ports?|Adapters?)\b/i, key: 'inbound_adapter' },
  { regex: /\bOutbound (?:Ports?|Adapters?)\b/i, key: 'outbound_ports' },
  { regex: /\bEarly Returns?\b/i, key: 'early_return' },
  { regex: /\bPull Requests?\b/i, key: 'pull_request' },
  { regex: /\bOpen-Source Core\b/i, key: 'open_core' },
  { regex: /\bOpen-Core\b/i, key: 'open_core' },
  { regex: /\bSelf-Hosted\b/i, key: 'self_hosted' },
  { regex: /\bStack\s*traces?\b/i, key: 'stack_trace' },
  { regex: /\bvendor lock-in\b/i, key: 'vendor_lock_in' },
  { regex: /\block-in\b/i, key: 'vendor_lock_in' },
  { regex: /\bVPC Peering\b/i, key: 'vpc_peering' },
  { regex: /\bSSO SAML\b/i, key: 'sso_rbac' },
  { regex: /\bRBAC\b/, key: 'sso_rbac' },
  { regex: /\bauto[-]?merge(?:\s*:\s*false)?\b/i, key: 'auto_merge' },
  { regex: /\bApache[- ]2\.0\b/i, key: 'apache_2' },
  { regex: /\bretry exponencial\b/i, key: 'backoff' },
  { regex: /\bRetryPolicy\b/, key: 'backoff' },
  { regex: /\bbackoff\b/i, key: 'backoff' },
  { regex: /\bCloudflare Workers\b/i, key: 'workers' },
  { regex: /\bworkers?\b/i, key: 'workers' },
  { regex: /\bSupabase\b/i, key: 'supabase' },
  { regex: /\b(?:testes\s+)?E2E\b/i, key: 'e2e' },
  { regex: /\bsandbox(?:es|ed)?\b/i, key: 'sandbox' },
  { regex: /\bwebhooks?\b/i, key: 'webhook' },
  { regex: /\bmonorepos?\b/i, key: 'monorepo' },
  { regex: /\bmicrosserviços\b/i, key: 'monorepo' },
  { regex: /\bobservabilidade\b/i, key: 'observabilidade' },
  { regex: /\btraces distribuídos\b/i, key: 'observabilidade' },
  { regex: /\blatência p99\b/i, key: 'observabilidade' },
  { regex: /\bbreadcrumbs\b/i, key: 'observabilidade' },
  { regex: /\bdeterminístic[ao]s?\b/i, key: 'deterministic' },
  { regex: /\bárvore sintática\b/i, key: 'ast' },
  { regex: /\brollback\b/i, key: 'rollback' },
  { regex: /\bDocker\b/i, key: 'docker' },
  { regex: /\bOllama\b/i, key: 'ollama' },
  { regex: /\bBYOK\b/, key: 'byok' },
  { regex: /\bHMAC\b/, key: 'hmac' },
  { regex: /\bDTO\b/, key: 'dto' },
  { regex: /\bStrangler Fig\b/i, key: 'strangler_fig' },
  { regex: /\bGreenfield\b/i, key: 'greenfield' },
  { regex: /\bFakes\s*(?:&|e)\s*Stubs\b/i, key: 'fakes_stubs' },
  { regex: /\bAdapters?\b/i, key: 'adapter_layer' },
  { regex: /\bControllers?\b/i, key: 'controller' },
  { regex: /\bORMs?\b/, key: 'orm' },
  { regex: /\bPorts?\b/i, key: 'ports_adapters' },
  { regex: /\bITIL\b/i, key: 'itil' },
  { regex: /\bDRY\b/, key: 'dry' },
  { regex: /\bRCA\b/, key: 'rca' },
  { regex: /\bSLA\b/, key: 'sla' },
  { regex: /\bAST\b/, key: 'ast' },
  { regex: /\bPII\b/, key: 'pii' },
];

export type GlossaryToken =
  | { type: 'text'; value: string }
  | { type: 'term'; value: string; key: GlossaryTermKey };

export function tokenizeGlossaryText(text: string): GlossaryToken[] {
  if (!text) return [];

  const matches: Array<{ start: number; end: number; value: string; key: GlossaryTermKey }> = [];

  for (const { regex, key } of GLOSSARY_PATTERNS) {
    const globalRegex = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
    let match: RegExpExecArray | null;
    while ((match = globalRegex.exec(text)) !== null) {
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        value: match[0],
        key,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const tokens: GlossaryToken[] = [];
  const seenKeys = new Set<GlossaryTermKey>();
  let cursor = 0;

  for (const m of matches) {
    if (m.start < cursor) continue;
    if (seenKeys.has(m.key)) continue;

    if (m.start > cursor) {
      tokens.push({ type: 'text', value: text.slice(cursor, m.start) });
    }
    tokens.push({ type: 'term', value: m.value, key: m.key });
    seenKeys.add(m.key);
    cursor = m.end;
  }

  if (cursor < text.length) {
    tokens.push({ type: 'text', value: text.slice(cursor) });
  }

  return tokens.length > 0 ? tokens : [{ type: 'text', value: text }];
}

export function computeTooltipPosition(
  triggerRect: { top: number; bottom: number; left: number; width: number },
  viewport: { width: number; height: number },
  tooltipSize: { width: number; height: number }
): { top: number; left: number; placement: 'top' | 'bottom' } {
  const padding = 16;
  const gap = 10;

  const centeredLeft = triggerRect.left + triggerRect.width / 2 - tooltipSize.width / 2;
  const maxLeft = Math.max(padding, viewport.width - tooltipSize.width - padding);
  const left = Math.max(padding, Math.min(centeredLeft, maxLeft));

  const fitsBelow = triggerRect.bottom + gap + tooltipSize.height <= viewport.height - padding;
  if (fitsBelow) {
    return {
      top: triggerRect.bottom + gap,
      left,
      placement: 'bottom',
    };
  }

  return {
    top: Math.max(padding, triggerRect.top - tooltipSize.height - gap),
    left,
    placement: 'top',
  };
}
