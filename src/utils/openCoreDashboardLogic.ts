export type TelemetryWindow = '24h' | '7d' | '30d';

export interface OrchestratorActivityEvent {
  id: string;
  timestamp: string;
  ticket: string;
  action: string;
  rule: string;
  outcome: string;
}

export interface TelemetryWindowSnapshot {
  window: TelemetryWindow;
  label: string;
  pullRequestsProcessed: number;
  humanReviewRate: string;
  avgCycleTime: string;
  lintRulesApplied: number;
  dryReuseCount: number;
  boundaryCompliance: string;
  governanceStatus: string;
  autoMergeBlockedCount: number;
  piiScansClean: string;
  hourlyPrBars: number[];
  events: OrchestratorActivityEvent[];
}

export const TELEMETRY_WINDOWS: TelemetryWindow[] = ['24h', '7d', '30d'];

export const BASE_TELEMETRY_BY_WINDOW: Record<TelemetryWindow, TelemetryWindowSnapshot> = {
  '24h': {
    window: '24h',
    label: 'Últimas 24h',
    pullRequestsProcessed: 148,
    humanReviewRate: '100% Human-in-the-Loop',
    avgCycleTime: '11m 40s',
    lintRulesApplied: 1420,
    dryReuseCount: 64,
    boundaryCompliance: '100% Ports & Adapters',
    governanceStatus: 'Zero Auto-Merge · Ativo',
    autoMergeBlockedCount: 148,
    piiScansClean: '0 vazamentos PII',
    hourlyPrBars: [34, 48, 42, 65, 58, 76, 71, 88, 84, 92, 79, 96],
    events: [
      {
        id: 'evt-1',
        timestamp: '03:36:42',
        ticket: 'OPS-422',
        action: 'PR #1084 aberto para review humano',
        rule: 'hexagonal/no-infra-in-domain',
        outcome: '3/3 arquivos validados',
      },
      {
        id: 'evt-2',
        timestamp: '03:34:18',
        ticket: 'OPS-418',
        action: 'Auditoria DRY reutilizou IdempotencyPort',
        rule: 'dry/canonical-port-reuse',
        outcome: '0 helpers duplicados',
      },
      {
        id: 'evt-3',
        timestamp: '03:31:05',
        ticket: 'OPS-431',
        action: 'Sandbox isolado N3 concluiu contrato E2E',
        rule: 'security/pii-masking-guard',
        outcome: '31/31 testes verdes',
      },
    ],
  },
  '7d': {
    window: '7d',
    label: 'Últimos 7 dias',
    pullRequestsProcessed: 912,
    humanReviewRate: '100% Human-in-the-Loop',
    avgCycleTime: '12m 15s',
    lintRulesApplied: 8960,
    dryReuseCount: 418,
    boundaryCompliance: '100% Ports & Adapters',
    governanceStatus: 'Zero Auto-Merge · Ativo',
    autoMergeBlockedCount: 912,
    piiScansClean: '0 vazamentos PII',
    hourlyPrBars: [45, 52, 60, 58, 72, 69, 81, 77, 86, 90, 88, 95],
    events: [
      {
        id: 'evt-7d-1',
        timestamp: 'Hoje · 03:36',
        ticket: 'OPS-422',
        action: 'PR #1084 aguardando aprovação do Tech Lead',
        rule: 'policy/zero-auto-merge',
        outcome: 'Blast Radius: 3 arquivos',
      },
      {
        id: 'evt-7d-2',
        timestamp: 'Ontem · 19:14',
        ticket: 'OPS-409',
        action: 'Adapter Supabase isolado com Guard Clauses',
        rule: 'clean-code/max-nesting-2',
        outcome: 'Complexidade -64%',
      },
      {
        id: 'evt-7d-3',
        timestamp: 'Ontem · 15:48',
        ticket: 'OPS-397',
        action: 'Regra AGENTS.md sincronizada na memória',
        rule: 'feedback-loop/arch-memory',
        outcome: 'Padrão gravado',
      },
    ],
  },
  '30d': {
    window: '30d',
    label: 'Últimos 30 dias',
    pullRequestsProcessed: 3840,
    humanReviewRate: '100% Human-in-the-Loop',
    avgCycleTime: '12m 02s',
    lintRulesApplied: 37410,
    dryReuseCount: 1842,
    boundaryCompliance: '100% Ports & Adapters',
    governanceStatus: 'Zero Auto-Merge · Ativo',
    autoMergeBlockedCount: 3840,
    piiScansClean: '0 vazamentos PII',
    hourlyPrBars: [38, 46, 54, 62, 68, 74, 79, 82, 85, 91, 93, 98],
    events: [
      {
        id: 'evt-30d-1',
        timestamp: 'Ciclo Mensal',
        ticket: 'piloto',
        action: 'Redução de 72% no tempo entre N1 e PR pronto',
        rule: 'itil/sla-p2-governance',
        outcome: '0 merges automáticos',
      },
      {
        id: 'evt-30d-2',
        timestamp: 'Ciclo Mensal',
        ticket: 'CORE-OSS',
        action: '1.842 reutilizações canônicas via auditoria DRY',
        rule: 'dry/zero-parallel-helpers',
        outcome: 'Dívida técnica contida',
      },
      {
        id: 'evt-30d-3',
        timestamp: 'Ciclo Mensal',
        ticket: 'SANDBOX',
        action: '37.410 regras de linting & arquitetura aplicadas',
        rule: 'hexagonal/boundary-guard',
        outcome: 'Core Domain intacto',
      },
    ],
  },
};

const ROTATING_LIVE_EVENTS: Omit<OrchestratorActivityEvent, 'id' | 'timestamp'>[] = [
  {
    ticket: 'OPS-425',
    action: 'Port OutboundBillingPort reutilizado via DRY',
    rule: 'dry/canonical-port-reuse',
    outcome: '0 helpers duplicados',
  },
  {
    ticket: 'OPS-427',
    action: 'PR #1086 gerado em sandbox N3 para review',
    rule: 'policy/zero-auto-merge',
    outcome: '28/28 testes verdes',
  },
  {
    ticket: 'OPS-429',
    action: 'Token JWT sanitizado antes do contexto LLM',
    rule: 'security/pii-masking-guard',
    outcome: '0 segredos expostos',
  },
  {
    ticket: 'OPS-433',
    action: 'Guard Clauses aplicadas no WebhookAdapter',
    rule: 'clean-code/max-nesting-2',
    outcome: 'Complexidade 9 → 3',
  },
];

export function formatTelemetryCounter(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(Math.max(0, Math.round(value)));
}

export function getTelemetrySnapshot(
  window: TelemetryWindow,
  liveTickCount: number
): TelemetryWindowSnapshot {
  const base = BASE_TELEMETRY_BY_WINDOW[window] ?? BASE_TELEMETRY_BY_WINDOW['24h'];
  const safeTicks = Math.max(0, Math.floor(liveTickCount));

  if (safeTicks === 0) {
    return base;
  }

  const prIncrement = safeTicks;
  const lintIncrement = safeTicks * 9;
  const dryIncrement = Math.floor(safeTicks / 2);

  const rotatedEvent = ROTATING_LIVE_EVENTS[(safeTicks - 1) % ROTATING_LIVE_EVENTS.length];
  const minute = 37 + ((safeTicks - 1) % 20);
  const second = String((safeTicks * 17) % 60).padStart(2, '0');
  const nextEvent: OrchestratorActivityEvent = {
    id: `live-${safeTicks}`,
    timestamp: `03:${String(minute).padStart(2, '0')}:${second}`,
    ...rotatedEvent,
  };

  const shiftedBars = [
    ...base.hourlyPrBars.slice(1),
    Math.min(100, 82 + ((safeTicks * 7) % 17)),
  ];

  return {
    ...base,
    pullRequestsProcessed: base.pullRequestsProcessed + prIncrement,
    lintRulesApplied: base.lintRulesApplied + lintIncrement,
    dryReuseCount: base.dryReuseCount + dryIncrement,
    autoMergeBlockedCount: base.autoMergeBlockedCount + prIncrement,
    hourlyPrBars: shiftedBars,
    events: [nextEvent, ...base.events.slice(0, 2)],
  };
}
