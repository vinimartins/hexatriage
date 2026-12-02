import { useEffect, useState } from 'react';
import {
  Activity,
  GitPullRequest,
  Pause,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import {
  TELEMETRY_WINDOWS,
  TelemetryWindow,
  formatTelemetryCounter,
  getTelemetrySnapshot,
} from '../utils/openCoreDashboardLogic';
import { RevealSection } from './RevealSection';
import { GlossaryText } from './TechTerm';

const WINDOW_LABELS: Record<TelemetryWindow, string> = {
  '24h': '24h',
  '7d': '7 dias',
  '30d': '30 dias',
};

export function OpenCoreDashboard() {
  const [selectedWindow, setSelectedWindow] = useState<TelemetryWindow>('24h');
  const [isLive, setIsLive] = useState<boolean>(true);
  const [liveTickCount, setLiveTickCount] = useState<number>(0);

  useEffect(() => {
    if (!isLive) return;
    const timer = window.setInterval(() => {
      setLiveTickCount((prev) => prev + 1);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isLive]);

  const snapshot = getTelemetrySnapshot(selectedWindow, liveTickCount);

  return (
    <section
      id="opencore-dashboard"
      data-testid="opencore-dashboard-section"
      className="scroll-mt-16 border-b border-slate-800/80 bg-[#040507] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <RevealSection className="rounded-xl border border-slate-800 bg-[#0A0B0E] overflow-hidden">
          {/* Header Bar */}
          <div className="flex flex-col gap-4 border-b border-slate-800 bg-[#12141A]/75 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-sky-400">
                <span>OpenCoreDashboard</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-emerald-400">Telemetria Demonstrativa de Referência</span>
              </div>
              <h3 className="mt-1 text-lg font-semibold text-slate-50 sm:text-xl">
                Modelo de telemetria do orquestrador{' '}
                <span className="font-mono text-sky-400 whitespace-nowrap">core-open-source</span>
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                <GlossaryText text="Cenário de referência ilustrando volume de PRs, regras de Arquitetura Hexagonal, DRY e Clean Code aplicadas com bloqueio contínuo de auto-merge." />
              </p>
            </div>

            {/* Controls: Window Tabs + Live Stream Toggle */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div
                role="tablist"
                aria-label="Janela de telemetria do orquestrador"
                className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#040507] p-1"
              >
                {TELEMETRY_WINDOWS.map((win) => {
                  const active = win === selectedWindow;
                  return (
                    <button
                      key={win}
                      type="button"
                      role="tab"
                      data-testid={`telemetry-window-${win}`}
                      aria-selected={active}
                      onClick={() => setSelectedWindow(win)}
                      className={`rounded px-2.5 py-1 font-mono text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? 'bg-sky-400 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {WINDOW_LABELS[win]}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="telemetry-live-toggle"
                onClick={() => setIsLive((prev) => !prev)}
                aria-pressed={isLive}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  isLive
                    ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                    : 'border-slate-700 bg-[#040507] text-slate-300 hover:border-slate-600'
                }`}
              >
                {isLive ? (
                  <>
                    <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Ao vivo</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Pausado</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 3 Telemetry KPI Widgets */}
          <div className="p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Widget 1: Pull Requests Processados */}
              <article
                data-testid="telemetry-widget-prs"
                className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#040507] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-400">
                      Pull Requests Processados
                    </span>
                    <GitPullRequest className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-3">
                    <span
                      data-testid="telemetry-pr-count"
                      className="font-mono text-3xl font-semibold text-slate-50 tabular-nums"
                    >
                      {formatTelemetryCounter(snapshot.pullRequestsProcessed)}
                    </span>
                    <span className="font-mono text-xs font-medium text-emerald-400 tabular-nums">
                      Ciclo médio: {snapshot.avgCycleTime}
                    </span>
                  </div>

                  {/* Mini Bar Sparkline */}
                  <div
                    className="mt-4 flex h-9 items-end gap-1"
                    aria-hidden="true"
                  >
                    {snapshot.hourlyPrBars.map((heightPct, idx) => (
                      <div
                        key={idx}
                        className="flex-1 rounded-t-sm bg-sky-400/75 transition-all duration-300"
                        style={{ height: `${heightPct}%` }}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 font-mono text-[11px] text-slate-400">
                  <span>{snapshot.label}</span>
                  <span className="text-sky-300">{snapshot.humanReviewRate}</span>
                </div>
              </article>

              {/* Widget 2: Regras de Linting Aplicadas */}
              <article
                data-testid="telemetry-widget-lint"
                className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#040507] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-400">
                      Regras de Linting Aplicadas
                    </span>
                    <SlidersHorizontal className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-3">
                    <span
                      data-testid="telemetry-lint-count"
                      className="font-mono text-3xl font-semibold text-slate-50 tabular-nums"
                    >
                      {formatTelemetryCounter(snapshot.lintRulesApplied)}
                    </span>
                    <span className="font-mono text-xs font-medium text-sky-400 tabular-nums">
                      {formatTelemetryCounter(snapshot.dryReuseCount)} reusos DRY
                    </span>
                  </div>

                  <dl className="mt-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-400">Fronteira Hexagonal</dt>
                      <dd className="font-mono font-medium text-emerald-400">
                        {snapshot.boundaryCompliance}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-400">Complexidade &amp; AST</dt>
                      <dd className="font-mono font-medium text-slate-200">
                        Clean Code Guard Ativo
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 font-mono text-[11px] text-slate-400">
                  <span>AST + AGENTS.md</span>
                  <span className="text-emerald-400">0 duplicações</span>
                </div>
              </article>

              {/* Widget 3: Status de Governança */}
              <article
                data-testid="telemetry-widget-governance"
                className="flex flex-col justify-between rounded-lg border border-sky-400/40 bg-[#12141A]/75 p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-sky-300">
                      Status de Governança
                    </span>
                    <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  </div>

                  <div
                    data-testid="telemetry-governance-status"
                    className="mt-3 text-xl font-semibold text-emerald-400"
                  >
                    {snapshot.governanceStatus}
                  </div>

                  <dl className="mt-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-300">Auto-merges bloqueados</dt>
                      <dd className="font-mono font-semibold text-slate-100 tabular-nums">
                        {formatTelemetryCounter(snapshot.autoMergeBlockedCount)} PRs
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-300">Sanitização PII &amp; Segredos</dt>
                      <dd className="font-mono font-medium text-emerald-400">
                        {snapshot.piiScansClean}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-300">Aprovação CODEOWNERS</dt>
                      <dd className="font-mono font-medium text-amber-300">Obrigatória</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-700/80 pt-3 font-mono text-[11px] text-slate-300">
                  <span>Política Corporativa</span>
                  <span className="text-sky-300">Auditável em GitHub</span>
                </div>
              </article>
            </div>

            {/* Live Orchestrator Activity Feed */}
            <div
              data-code-surface="dark"
              data-testid="telemetry-live-feed"
              className="rounded-lg border border-slate-800 bg-[#040507] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5 font-mono text-[11px]">
                <span className="inline-flex items-center gap-2 text-slate-200 font-semibold">
                  <Terminal className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span>Stream do Orquestrador · hexaflow-ops/core-open-source</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{isLive ? 'Monitoramento ativo' : 'Stream pausado'}</span>
                </span>
              </div>

              <div className="mt-2.5 space-y-1.5 font-mono text-[11.5px]">
                {snapshot.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-col gap-1 rounded px-2 py-1.5 bg-[#0A0B0E]/80 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-slate-500 tabular-nums shrink-0">{evt.timestamp}</span>
                      <span className="font-semibold text-sky-400 shrink-0">{evt.ticket}</span>
                      <span className="text-slate-200 truncate">{evt.action}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-slate-400">{evt.rule}</span>
                      <span className="text-emerald-400">{evt.outcome}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
