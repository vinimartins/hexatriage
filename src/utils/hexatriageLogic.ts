export type SimulationTabId = 'ingest' | 'ast' | 'pr';

export interface SimulationDiffLine {
  type: 'context' | 'remove' | 'add';
  lineNumber: string;
  code: string;
}

export interface SimulationTab {
  id: SimulationTabId;
  label: string;
  shortLabel: string;
  statusText: string;
  badgeVariant: 'cyan' | 'violet' | 'emerald';
  summary: string;
  metadataLine: string;
  jsonLines?: string[];
  astNodes?: Array<{
    layer: string;
    symbol: string;
    file: string;
    detail: string;
  }>;
  commitCorrelation?: {
    sha: string;
    author: string;
    when: string;
    message: string;
  };
  prHeader?: {
    number: string;
    title: string;
    branch: string;
    testsBadge: string;
    botComment: string;
  };
  diffLines?: SimulationDiffLine[];
}

export interface HowItWorksPillar {
  number: string;
  title: string;
  description: string;
  technicalArtifact: string;
}

export type HexagonalNodeGroup = 'inbound' | 'core' | 'outbound';

export interface HexagonalNodeSpec {
  id: string;
  group: HexagonalNodeGroup;
  label: string;
  sublabel: string;
  portContract: string;
  description: string;
  connectedTo: string[];
}

export type HexagonalContextId = 'sustentacao' | 'greenfield';

export interface HexagonalContextPoint {
  heading: string;
  detail: string;
}

export interface HexagonalContextSpec {
  id: HexagonalContextId;
  kicker: string;
  badge: string;
  title: string;
  subtitle: string;
  points: HexagonalContextPoint[];
}

export interface SecurityPrinciple {
  id: string;
  title: string;
  kicker: string;
  description: string;
  guarantee: string;
}

export type PricingTierId = 'community' | 'pro' | 'enterprise';

export interface PricingTier {
  id: PricingTierId;
  name: string;
  price: string;
  period: string;
  badge?: string;
  audience: string;
  description: string;
  features: string[];
  ctaLabel: string;
  highlighted?: boolean;
}

export interface HexatriageFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  detailNote: string;
}

export interface OnboardingFormValues {
  name: string;
  email: string;
  company: string;
  tierId: PricingTierId;
  stack: string;
}

export type OnboardingFormErrors = Partial<Record<keyof OnboardingFormValues, string>>;

export const DOCKER_QUICKSTART_COMMAND =
  'docker run -p 8080:8080 ghcr.io/hexatriage/engine:latest';

export const INTEGRATIONS_STRIP = [
  'GitHub',
  'GitLab',
  'Sentry',
  'Datadog',
  'CloudWatch',
  'Slack',
  'Ollama',
] as const;

export const SIMULATION_TABS: SimulationTab[] = [
  {
    id: 'ingest',
    label: '1. Webhook Ingest (Sentry)',
    shortLabel: '1. Webhook Ingest',
    statusText: 'Incidente capturado · PII sanitizada',
    badgeVariant: 'cyan',
    summary:
      'Evento de erro capturado via webhook em tempo real. Credenciais e tokens são mascarados na entrada antes de qualquer análise.',
    metadataLine: 'POST /webhooks/sentry · Event #evt_99412 · Latency 18ms',
    jsonLines: [
      '{',
      '  "event_id": "evt_99412_pg_pool",',
      '  "source": "sentry-prod-checkout",',
      '  "error": "ETIMEDOUT: connection timeout after 5000ms",',
      '  "service": "billing-webhook-worker",',
      '  "webhook_origin": "stripe.invoice.payment_succeeded",',
      '  "connection_uri": "[REDACTED:DB_URI]",',
      '  "stack_frame": "PostgresPoolAdapter.acquireClient (PoolAdapter.ts:48)"',
      '}',
    ],
  },
  {
    id: 'ast',
    label: '2. AST Root-Cause Analysis',
    shortLabel: '2. AST Analysis',
    statusText: 'Causa raiz isolada · 2 arquivos no Blast Radius',
    badgeVariant: 'violet',
    summary:
      'O motor percorre o grafo sintático (AST) do repositório, verifica fronteiras Ports & Adapters e correlaciona o commit que removeu o backoff.',
    metadataLine: 'AST Graph Walk · 14 nós analisados · Core Domain intacto',
    astNodes: [
      {
        layer: 'Inbound Adapter',
        symbol: 'StripeWebhookController.handle()',
        file: 'src/adapters/http/StripeWebhookController.ts:29',
        detail: 'Recebe evento e encaminha DTO tipado para ProcessInvoicePort.',
      },
      {
        layer: 'Application Use Case',
        symbol: 'ProcessInvoiceUseCase.execute()',
        file: 'src/application/ProcessInvoiceUseCase.ts:61',
        detail: 'Chama SettlementRepositoryPort sem acoplamento SQL.',
      },
      {
        layer: 'Outbound Adapter (Causa Raiz)',
        symbol: 'PostgresPoolAdapter.acquireClient()',
        file: 'src/adapters/postgres/PostgresPoolAdapter.ts:48',
        detail: 'Sem retry exponencial quando o pool atinge pico transiente (>20 conns).',
      },
    ],
    commitCorrelation: {
      sha: 'a94f21c',
      author: 'deploy-checkout',
      when: 'há 2 dias',
      message: 'chore(db): reduce acquire timeout from 10s to 5s without retry backoff',
    },
  },
  {
    id: 'pr',
    label: '3. Validated PR #1428',
    shortLabel: '3. Validated PR #1428',
    statusText: '42/42 Sandbox Tests Passed',
    badgeVariant: 'emerald',
    summary:
      'Patch gerado reutilizando a policy canônica RetryPolicy, validado em sandbox isolado e aberto para revisão humana obrigatória.',
    metadataLine: 'PR #1428 · fix/pg-pool-retry-backoff · autoMerge: false',
    prHeader: {
      number: 'PR #1428',
      title: 'Fix Database Connection Timeout via RetryPolicy',
      branch: 'hexatriage/fix-1428-pg-pool-backoff',
      testsBadge: '42/42 Sandbox Tests Passed',
      botComment:
        'Hexatriage Bot: Automatically patched retry policy on PostgreSQL pool. Tests passed.',
    },
    diffLines: [
      { type: 'context', lineNumber: '46', code: '  async acquireClient(): Promise<PoolClient> {' },
      { type: 'remove', lineNumber: '47', code: '-   return this.pool.connect();' },
      {
        type: 'add',
        lineNumber: '47',
        code: '+   return withExponentialBackoff(() => this.pool.connect(), {',
      },
      {
        type: 'add',
        lineNumber: '48',
        code: '+     maxAttempts: 3, baseDelayMs: 120, retryOn: ["ETIMEDOUT"]',
      },
      { type: 'add', lineNumber: '49', code: '+   });' },
      { type: 'context', lineNumber: '50', code: '  }' },
    ],
  },
];

export function getSimulationTabById(id: SimulationTabId): SimulationTab {
  return SIMULATION_TABS.find((t) => t.id === id) ?? SIMULATION_TABS[0];
}

export const HOW_IT_WORKS_PILLARS: HowItWorksPillar[] = [
  {
    number: '1',
    title: '1. Captura e Triagem Inteligente',
    description:
      'Escuta webhooks de Sentry, Datadog, CloudWatch e filas de suporte no segundo em que falham, agrupa alertas duplicados e mascara PII e segredos na fronteira.',
    technicalArtifact: 'Noise Filter + PII Redactor na entrada',
  },
  {
    number: '2',
    title: '2. Diagnóstico Profundo via AST',
    description:
      'Constrói o grafo sintático (AST) do repositório, cruza stack traces com histórico de commits e isola o arquivo exato da causa raiz sem vazar o domínio.',
    technicalArtifact: 'AST Graph + Blast Radius + Auditoria DRY',
  },
  {
    number: '3',
    title: '3. Correção Testada em Sandbox',
    description:
      'Reproduz o erro em container efêmero isolado, aplica o patch respeitando Ports & Adapters, executa os testes e abre o Pull Request com plano de rollback.',
    technicalArtifact: 'Container Sandbox + PR pronto para Human Review',
  },
];

export const HEXAGONAL_NODES: HexagonalNodeSpec[] = [
  {
    id: 'sentry',
    group: 'inbound',
    label: 'Sentry',
    sublabel: 'Inbound Port',
    portContract: 'IncidentIntakePort.onSentryAlert()',
    description:
      'Recebe stack traces, breadcrumbs e release tags de produção via webhook assinado com verificação HMAC.',
    connectedTo: ['noise-filter', 'ast-analyzer'],
  },
  {
    id: 'datadog',
    group: 'inbound',
    label: 'Datadog',
    sublabel: 'Inbound Port',
    portContract: 'IncidentIntakePort.onMonitorAlert()',
    description:
      'Normaliza picos de latência p99, erros HTTP 5xx e traces distribuídos em eventos estruturados para triagem.',
    connectedTo: ['noise-filter', 'ast-analyzer'],
  },
  {
    id: 'cloudwatch',
    group: 'inbound',
    label: 'CloudWatch',
    sublabel: 'Inbound Port',
    portContract: 'IncidentIntakePort.onCloudWatchAlarm()',
    description:
      'Ingere alarmes de Lambda, RDS e ECS diretamente via SNS/EventBridge sem expor credenciais AWS ao núcleo.',
    connectedTo: ['noise-filter'],
  },
  {
    id: 'queues',
    group: 'inbound',
    label: 'Filas de Suporte',
    sublabel: 'Inbound Port',
    portContract: 'SupportTicketPort.normalize()',
    description:
      'Conecta chamados N1/N2 (Zendesk, Jira, Linear) diretamente ao contexto técnico de erro e repositório.',
    connectedTo: ['noise-filter'],
  },
  {
    id: 'noise-filter',
    group: 'core',
    label: 'Noise Filter',
    sublabel: 'Hexatriage Core',
    portContract: 'Core Domain · Deduplication & PII Masking',
    description:
      'Agrupa incidentes redundantes por assinatura AST e aplica sanitização de CPF, JWT, API keys e DB URIs antes da análise.',
    connectedTo: ['sentry', 'datadog', 'cloudwatch', 'queues', 'ast-analyzer'],
  },
  {
    id: 'ast-analyzer',
    group: 'core',
    label: 'AST Analyzer',
    sublabel: 'Hexatriage Core',
    portContract: 'Core Domain · Root-Cause & DRY Guard',
    description:
      'Mapeia dependências entre Domain, Ports e Adapters para conter o Blast Radius e reutilizar contratos canônicos existentes.',
    connectedTo: ['sentry', 'datadog', 'noise-filter', 'sandbox-validator', 'git-pr'],
  },
  {
    id: 'sandbox-validator',
    group: 'core',
    label: 'Sandbox Validator',
    sublabel: 'Hexatriage Core',
    portContract: 'Core Domain · Ephemeral Test Runner',
    description:
      'Executa reprodução determinística e suíte unitária/E2E em ambiente efêmero isolado da rede e do banco de produção.',
    connectedTo: ['ast-analyzer', 'git-pr', 'slack'],
  },
  {
    id: 'git-pr',
    group: 'outbound',
    label: 'GitHub / GitLab PR',
    sublabel: 'Outbound Port',
    portContract: 'PullRequestGatewayPort.openValidatedPr()',
    description:
      'Abre PR limpo com diff, laudo de RCA, evidência de testes e trava rígida autoMerge: false para revisão humana.',
    connectedTo: ['ast-analyzer', 'sandbox-validator'],
  },
  {
    id: 'slack',
    group: 'outbound',
    label: 'Slack',
    sublabel: 'Outbound Port',
    portContract: 'TeamNotificationPort.notifyPrReady()',
    description:
      'Notifica o canal do squad com link direto para o PR #1428, Blast Radius e botões de revisão para o Tech Lead.',
    connectedTo: ['sandbox-validator'],
  },
];

export function getHexagonalNodeById(id: string): HexagonalNodeSpec {
  return HEXAGONAL_NODES.find((node) => node.id === id) ?? HEXAGONAL_NODES[4];
}

export function isNodeConnectedTo(activeId: string, candidateId: string): boolean {
  if (activeId === candidateId) return true;
  const active = getHexagonalNodeById(activeId);
  return active.connectedTo.includes(candidateId);
}

export const HEXAGONAL_CONTEXT_CARDS: HexagonalContextSpec[] = [
  {
    id: 'sustentacao',
    kicker: 'Projetos de Sustentação',
    badge: 'Legado & Manutenção',
    title: 'Evolua sistemas em produção sem quebrar o negócio',
    subtitle:
      'Em bases maduras, o maior custo é o risco de regressão. Isolar fronteiras permite corrigir falhas rápido e modernizar sem reescrever tudo.',
    points: [
      {
        heading: 'Contenção do Blast Radius',
        detail:
          'Incidentes em banco ou APIs externas ficam contidos no Adapter correspondente, sem tocar no Core Domain.',
      },
      {
        heading: 'Refatoração incremental (Strangler Fig)',
        detail:
          'Encapsule trechos legados atrás de Adapters e migre fluxos críticos aos poucos, sem parar o produto.',
      },
      {
        heading: 'Testes em milissegundos (Fakes & Stubs)',
        detail:
          'Reproduza bugs de regra de negócio sem subir ORM, Docker ou banco real — garantindo patches sem regressão.',
      },
      {
        heading: 'Code reviews mais curtos e auditáveis',
        detail:
          'Em cada Pull Request fica evidente se a mudança alterou apenas infraestrutura ou regras centrais.',
      },
    ],
  },
  {
    id: 'greenfield',
    kicker: 'Projetos Novos',
    badge: 'Greenfield · Dia 1',
    title: 'Entregue rápido hoje sem travar a arquitetura amanhã',
    subtitle:
      'Comece pelas regras de negócio e mantenha banco, framework web e provedor de IA como peças substituíveis conforme o sistema escala.',
    points: [
      {
        heading: 'Decisões adiáveis e zero vendor lock-in',
        detail:
          'Evolua o domínio antes de fixar ORM, fila ou modelo de IA — troque Ollama por Cloud via Adapter.',
      },
      {
        heading: 'Prevenção de dívida técnica na origem',
        detail:
          'Impede que regras de negócio vazem para Controllers HTTP, queries SQL ou workers assíncronos.',
      },
      {
        heading: 'Desenvolvimento paralelo entre squads',
        detail:
          'Com os Ports definidos, um time evolui o Core Domain enquanto outro implementa os Adapters externos.',
      },
      {
        heading: 'Reuso DRY entre múltiplos canais',
        detail:
          'API HTTP, CLI e filas acionam a mesma Inbound Port, garantindo validações e invariantes idênticas.',
      },
    ],
  },
];

export const HEXAGONAL_BOUNDARY_RULE = {
  label: 'Regra Prática de Fronteira',
  summary:
    'Aplique Ports & Adapters nas fronteiras reais (banco de dados, HTTP, filas, SDKs e provedores de IA) — evitando interfaces redundantes para funções utilitárias puras que já pertencem ao Core Domain.',
} as const;

export const SECURITY_PRINCIPLES: SecurityPrinciple[] = [
  {
    id: 'apache-2',
    kicker: 'Transparência Total',
    title: 'Core 100% Aberto (Apache 2.0)',
    description:
      'Todo o motor de análise AST, sanitização de PII e orquestração hexagonal é auditável no GitHub sem caixas-pretas nem vendor lock-in.',
    guarantee: 'Licença Apache-2.0 · Código inspecionável',
  },
  {
    id: 'byok-ollama',
    kicker: 'Soberania de IA',
    title: 'BYOK & Modelos Locais (Ollama)',
    description:
      'Use suas próprias chaves de API (OpenAI, Anthropic, Gemini) ou rode modelos 100% locais via Ollama dentro da sua infraestrutura.',
    guarantee: 'Zero dependência de provedor único',
  },
  {
    id: 'human-in-the-loop',
    kicker: 'Governança Corporativa',
    title: 'Human-in-the-Loop',
    description:
      'O Hexatriage nunca faz auto-merge na branch main. Todo patch exige revisão e aprovação explícita de um engenheiro ou Tech Lead.',
    guarantee: 'autoMerge: false bloqueado por arquitetura',
  },
  {
    id: 'zero-data-retention',
    kicker: 'Privacidade & Compliance',
    title: 'Zero-Data Retention',
    description:
      'Logs e diffs passam por redação de dados sensíveis antes da inferência e nunca são retidos para treinamento de modelos externos.',
    guarantee: 'Sanitização automática + Memória isolada',
  },
];

export const HEXATRIAGE_TIERS: PricingTier[] = [
  {
    id: 'community',
    name: 'Community (Self-Hosted)',
    price: 'R$ 0',
    period: '/ para sempre',
    audience: 'Para desenvolvedores e projetos individuais',
    description:
      'Instale via Docker na sua própria infraestrutura e valide o fluxo completo de triagem, análise AST e abertura de PRs.',
    features: [
      '1 repositório conectado',
      'BYOK (sua chave de API) ou Ollama 100% local',
      'Motor Open-Source sob licença Apache 2.0',
      'CLI, Docker e trava nativa Human-in-the-Loop',
    ],
    ctaLabel: 'Rodar Self-Hosted Grátis',
  },
  {
    id: 'pro',
    name: 'Pro Cloud',
    price: 'US$ 99',
    period: '/ mês',
    badge: 'Mais Popular',
    audience: 'Para Tech Leads e times de engenharia em escala',
    description:
      'Esqueça manutenção de filas, workers e containers. Conecte múltiplos repositórios e valide patches automaticamente na nuvem.',
    features: [
      'Multi-repo ilimitado',
      '100 PRs validados por mês',
      'Sandboxes em nuvem automáticos por incidente',
      'Conectores gerenciados Datadog, Sentry e Slack',
      'Zero-Data Retention garantido por contrato',
    ],
    ctaLabel: 'Começar na Cloud Grátis',
    highlighted: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Sob consulta',
    period: 'contrato anual',
    audience: 'Para CTOs e arquiteturas multi-squad',
    description:
      'Padronize a resiliência da organização inteira com rede privada, governança granular de aprovação e trilha completa de auditoria.',
    features: [
      'Microsserviços cross-repo e análise distribuída',
      'VPC Peering e runners dedicados isolados',
      'SSO SAML, controle RBAC e política de aprovação',
      'Audit Logs completos e SLA corporativo dedicado',
    ],
    ctaLabel: 'Falar com Arquitetura',
  },
];

export const HEXATRIAGE_FAQS: HexatriageFaqItem[] = [
  {
    id: 'code-quality-noise',
    category: 'Qualidade & Ruído',
    question: 'Como o Hexatriage evita abrir PRs com ruído ou código que quebra nossa arquitetura?',
    answer:
      'O Noise Filter agrupa alertas repetidos antes de acionar a análise AST. Em seguida, o motor verifica fronteiras hexagonais (Ports & Adapters), exige reuso de políticas DRY existentes e só abre o Pull Request se a suíte de testes passar integralmente no sandbox isolado.',
    detailNote: 'Bloqueio automático de patches que violem DRY ou vazem infraestrutura no Core Domain.',
  },
  {
    id: 'ast-languages',
    category: 'Análise AST',
    question: 'Quais linguagens de programação são suportadas pela análise de AST?',
    answer:
      'O analisador contextual via AST do Hexatriage oferece suporte nativo para TypeScript/JavaScript, Python, Go, Java e Rust — permitindo correlacionar stack traces, assinaturas de contratos e histórico de commits em monorepos ou microsserviços.',
    detailNote: 'Linguagens suportadas: TypeScript, Python, Go, Java e Rust.',
  },
  {
    id: 'self-hosted-vs-cloud',
    category: 'Self-Hosted vs. Cloud',
    question: 'Qual a diferença prática entre rodar Self-Hosted (Community) e usar o Pro Cloud?',
    answer:
      'No Community (Self-Hosted), você executa o container Docker em um único repositório usando sua própria chave de API ou Ollama local sem custo de licença. No Pro Cloud, o Hexatriage gerencia filas de webhooks, sandboxes efêmeros paralelos, conectores Datadog/Slack e até 100 PRs validados/mês para múltiplos repositórios.',
    detailNote: 'Mesmo motor Apache-2.0 no núcleo: migre do Docker local para a Cloud sem reescrever regras.',
  },
  {
    id: 'security-human-loop',
    category: 'Segurança',
    question: 'O Hexatriage pode fazer merge automático em produção se todos os testes passarem?',
    answer:
      'Não. Por decisão arquitetural rígida, auto-merge é proibido em todos os planos. O Hexatriage entrega o Pull Request validado com explicação técnica, Blast Radius e plano de rollback, cabendo sempre a um humano aprovar o merge na main.',
    detailNote: 'Política imutável: autoMerge: false em Community, Pro Cloud e Enterprise.',
  },
];

export function toggleAccordionId(openIds: string[], targetId: string): string[] {
  return openIds.includes(targetId)
    ? openIds.filter((id) => id !== targetId)
    : [...openIds, targetId];
}

export function validateOnboardingForm(values: OnboardingFormValues): {
  valid: boolean;
  errors: OnboardingFormErrors;
  sanitized: OnboardingFormValues;
} {
  const sanitized: OnboardingFormValues = {
    name: values.name.trim(),
    email: values.email.trim(),
    company: values.company.trim(),
    tierId: values.tierId,
    stack: values.stack.trim(),
  };

  const errors: OnboardingFormErrors = {};
  if (sanitized.name.length < 2) {
    errors.name = 'Informe seu nome.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(sanitized.email)) {
    errors.email = 'Informe um e-mail válido.';
  }
  if (sanitized.company.length < 2) {
    errors.company = 'Informe sua empresa ou projeto.';
  }
  if (sanitized.stack.length < 3) {
    errors.stack = 'Informe linguagem/observabilidade (ex.: TypeScript, Sentry, Postgres).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}
