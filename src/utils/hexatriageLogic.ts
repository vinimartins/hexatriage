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
  'docker build -f docker/Dockerfile -t hexaflow-cli:local . && docker run --rm -v "$PWD":/repo -w /repo hexaflow-cli:local check --only=boundary-guard,dry-audit src/';

export const INTEGRATIONS_STRIP = [
  'Sentry event_alert · experimental',
  'Datadog · planejado',
  'CloudWatch · planejado',
  'GitHub · sem integração',
  'GitLab · planejado',
  'Slack · planejado',
  'Ollama · não integrado',
] as const;

export const SIMULATION_TABS: SimulationTab[] = [
  {
    id: 'ingest',
    label: '1. Payload de exemplo',
    shortLabel: '1. Webhook Ingest',
    statusText: 'Fixture local · webhook não conectado',
    badgeVariant: 'cyan',
    summary:
      'Exemplo estático de payload. Nenhum evento real foi recebido e o redator não é uma garantia de remoção completa de dados.',
    metadataLine: 'Fixture local · sem request real ou vínculo com o receiver Sentry',
    jsonLines: [
      '{',
      '  "event_id": "demo_evt_001",',
      '  "source": "sample-sentry-event",',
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
    label: '2. Exemplo de contexto',
    shortLabel: '2. Exemplo de contexto',
    statusText: 'Sem análise AST executada',
    badgeVariant: 'violet',
    summary:
      'Conteúdo ilustrativo. O protótipo ainda não abre um repositório, percorre AST nem consulta histórico Git.',
    metadataLine: 'Fixture local · nenhum arquivo ou commit foi analisado',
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
      sha: 'DEMO',
      author: 'sample-data',
      when: 'não aplicável',
      message: 'Mensagem ilustrativa; sem correlação com histórico Git real',
    },
  },
  {
    id: 'pr',
    label: '3. Exemplo de PR',
    shortLabel: '3. Exemplo de PR',
    statusText: 'Nenhum sandbox ou teste foi executado',
    badgeVariant: 'emerald',
    summary:
      'Exemplo estático de diff. O protótipo não gera patch, executa sandbox nem cria Pull Request.',
    metadataLine: 'PR não criado · branch não criada · autoMerge não acionado',
    prHeader: {
      number: 'EXEMPLO',
      title: 'Título ilustrativo; nenhuma correção foi aplicada',
      branch: 'sem-branch',
      testsBadge: 'Testes não executados',
      botComment:
        'Demonstração local. Nenhum bot, patch ou teste participou deste exemplo.',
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
    title: '1. CLI local + receiver Sentry experimental',
    description:
      'A CLI executa regras heurísticas de fronteira e duplicação; o redator mascara formatos conhecidos. Um endpoint recebe alertas Sentry event_alert assinados e grava campos normalizados em JSONL.',
    technicalArtifact: 'CLI heurística · Sentry HMAC · spool JSONL local',
  },
  {
    number: '2',
    title: '2. Regras configuráveis',
    description:
      'Configure caminhos, pacotes bloqueados, categorias do redator e exceções com validade. Não há análise AST, histórico Git ou diagnóstico de incidentes.',
    technicalArtifact: 'Configuração em .hexaflow/rules.json',
  },
  {
    number: '3',
    title: '3. Relatório de evidências',
    description:
      'O pr-evidence formata um JSON informado pelo usuário. Não gera patches, executa testes, cria branches ou abre Pull Requests.',
    technicalArtifact: 'Relatório fornecido pelo usuário · não verificado',
  },
];

export const HEXAGONAL_NODES: HexagonalNodeSpec[] = [
  {
    id: 'sentry',
    group: 'inbound',
    label: 'Sentry event_alert · experimental',
    sublabel: 'Receiver não conectado a este diagrama',
    portContract: 'IncidentIntakePort.onSentryAlert()',
    description:
      'Há um receiver experimental para issue alerts: verifica Sentry-Hook-Signature e persiste campos normalizados localmente. Não aciona análise de código ou reparo.',
    connectedTo: ['noise-filter', 'ast-analyzer'],
  },
  {
    id: 'datadog',
    group: 'inbound',
    label: 'Datadog (planejado)',
    sublabel: 'Conector não implementado',
    portContract: 'IncidentIntakePort.onMonitorAlert()',
    description:
      'Integração proposta; ainda não há normalização de alertas ou ingestão de traces.',
    connectedTo: ['noise-filter', 'ast-analyzer'],
  },
  {
    id: 'cloudwatch',
    group: 'inbound',
    label: 'CloudWatch (planejado)',
    sublabel: 'Conector não implementado',
    portContract: 'IncidentIntakePort.onCloudWatchAlarm()',
    description:
      'Integração proposta; SNS/EventBridge não estão conectados.',
    connectedTo: ['noise-filter'],
  },
  {
    id: 'queues',
    group: 'inbound',
    label: 'Filas de Suporte (planejado)',
    sublabel: 'Conector não implementado',
    portContract: 'SupportTicketPort.normalize()',
    description:
      'Integração proposta; conectores Zendesk, Jira e Linear não estão implementados.',
    connectedTo: ['noise-filter'],
  },
  {
    id: 'noise-filter',
    group: 'core',
    label: 'Noise Filter',
    sublabel: 'Componente ilustrativo',
    portContract: 'Core Domain · Deduplication & PII Masking',
    description:
      'O redator CLI usa padrões heurísticos em formatos conhecidos; não agrupa incidentes nem garante sanitização completa. O receiver não se conecta a este componente.',
    connectedTo: ['sentry', 'datadog', 'cloudwatch', 'queues', 'ast-analyzer'],
  },
  {
    id: 'ast-analyzer',
    group: 'core',
    label: 'AST Analyzer',
    sublabel: 'Componente ilustrativo',
    portContract: 'Core Domain · Root-Cause & DRY Guard',
    description:
      'Os verificadores atuais usam heurísticas de texto; não constroem AST, grafo de dependências ou Blast Radius.',
    connectedTo: ['sentry', 'datadog', 'noise-filter', 'sandbox-validator', 'git-pr'],
  },
  {
    id: 'sandbox-validator',
    group: 'core',
    label: 'Sandbox Validator',
    sublabel: 'Não implementado',
    portContract: 'Core Domain · Ephemeral Test Runner',
    description:
      'Sandbox e execução de testes por incidente ainda não foram implementados.',
    connectedTo: ['ast-analyzer', 'git-pr', 'slack'],
  },
  {
    id: 'git-pr',
    group: 'outbound',
    label: 'GitHub / GitLab PR (planejado)',
    sublabel: 'Integração não implementada',
    portContract: 'PullRequestGatewayPort.openValidatedPr()',
    description:
      'Abertura de PR e controle de auto-merge ainda não estão implementados; pr-evidence apenas formata JSON fornecido.',
    connectedTo: ['ast-analyzer', 'sandbox-validator'],
  },
  {
    id: 'slack',
    group: 'outbound',
    label: 'Slack (planejado)',
    sublabel: 'Conector não implementado',
    portContract: 'TeamNotificationPort.notifyPrReady()',
    description:
      'Integração proposta; o produto não envia notificações nem cria links de Pull Request.',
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
    title: 'CLI e verificadores auditáveis',
    description:
      'O código disponível pode ser inspecionado. Há um receiver Sentry experimental; análise e reparo automatizados ainda não estão implementados.',
    guarantee: 'Apache-2.0 · escopo atual descrito no README',
  },
  {
    id: 'byok-ollama',
    kicker: 'Soberania de IA',
    title: 'Sem chamada de modelo no CLI',
    description:
      'Os comandos CLI atuais não enviam arquivos a um modelo. Ollama, BYOK e análise assistida por IA ainda não foram implementados.',
    guarantee: 'Execução local · sem integração de IA',
  },
  {
    id: 'human-in-the-loop',
    kicker: 'Governança Corporativa',
    title: 'Sem merge ou PR automático',
    description:
      'O protótipo não cria Pull Requests nem faz merge. Revisão humana será requisito caso esse fluxo seja implementado.',
    guarantee: 'Nenhuma ação Git remota implementada',
  },
  {
    id: 'zero-data-retention',
    kicker: 'Tratamento local de dados',
    title: 'Payload minimizado e retenção local',
    description:
      'O receiver remove campos brutos não usados, aplica redação heurística e grava eventos em JSONL local. Defina retenção e acesso; a redação não garante remoção completa de dados sensíveis.',
    guarantee: 'Sem deduplicação/replay protection ou garantia de compliance',
  },
];

export const HEXATRIAGE_TIERS: PricingTier[] = [
  {
    id: 'community',
    name: 'Community (Self-Hosted)',
    price: 'Gratuito',
    period: 'código open-source',
    audience: 'Para desenvolvedores e projetos individuais',
    description:
      'Execute os verificadores CLI locais e, separadamente, experimente o receiver Sentry. Análise AST, IA e abertura de PRs não estão disponíveis.',
    features: [
      'CLI para boundary-guard e dry-audit heurísticos',
      'Receiver experimental Sentry event_alert via npm run start:webhook',
      'Redação heurística de formatos sensíveis conhecidos',
      'Relatório a partir de evidências JSON fornecidas pelo usuário',
      'CLI em Docker · receiver Node local · sem serviço hospedado',
    ],
    ctaLabel: 'Ver quickstart local',
  },
  {
    id: 'pro',
    name: 'Pro Cloud',
    price: 'Planejado',
    period: 'indisponível',
    audience: 'Para Tech Leads e times de engenharia em escala',
    description:
      'Plano futuro; não há serviço Cloud, provisionamento ou preço disponível.',
    features: [
      'Serviço ainda não implementado',
      'Sem conectores ou sandbox hospedado',
      'Preço e limites não definidos',
    ],
    ctaLabel: 'Indisponível no protótipo',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Planejado',
    period: 'indisponível',
    audience: 'Para CTOs e arquiteturas multi-squad',
    description:
      'Plano futuro; não há implantação Enterprise, contrato ou SLA disponível.',
    features: [
      'Requisitos e escopo ainda não definidos',
      'Sem VPC Peering, SSO, RBAC ou SLA implementados',
    ],
    ctaLabel: 'Indisponível no protótipo',
  },
];

export const HEXATRIAGE_FAQS: HexatriageFaqItem[] = [
  {
    id: 'code-quality-noise',
    category: 'Qualidade & Ruído',
    question: 'O que os verificadores CLI fazem hoje?',
    answer:
      'boundary-guard e dry-audit procuram padrões heurísticos em arquivos TypeScript/JavaScript. Não são análise AST, não recebem incidentes, não executam testes e não abrem Pull Requests.',
    detailNote: 'Os resultados são sugestões heurísticas e podem gerar falsos positivos ou deixar casos passarem.',
  },
  {
    id: 'ast-languages',
    category: 'Estado do produto',
    question: 'Quais linguagens são suportadas?',
    answer:
      'A CLI percorre arquivos .ts, .tsx, .js e .jsx e aplica regras de texto. Python, Go, Java e Rust, análise AST e correlação com histórico Git ainda não estão implementados.',
    detailNote: 'Extensão de arquivo reconhecida não significa suporte semântico à linguagem.',
  },
  {
    id: 'self-hosted-vs-cloud',
    category: 'Self-Hosted vs. Cloud',
    question: 'O que está disponível no Community e no Pro Cloud?',
    answer:
      'O Community corresponde ao código open-source e à CLI local descritos no quickstart. Pro Cloud é apenas um plano futuro: não existe serviço hospedado, fila de webhooks ou sandbox gerenciado.',
    detailNote: 'Não há preços, limites ou provisionamento Cloud disponíveis neste protótipo.',
  },
  {
    id: 'security-human-loop',
    category: 'Segurança',
    question: 'O Hexatriage pode criar ou fazer merge de Pull Requests?',
    answer:
      'Não. A CLI atual não cria branches, Pull Requests ou merges. O pr-evidence apenas formata dados de entrada e não verifica se as evidências são verdadeiras.',
    detailNote: 'Qualquer integração Git futura deverá exigir revisão humana e manter autoMerge: false.',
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
