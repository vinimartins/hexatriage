import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  Copy,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Terminal,
} from 'lucide-react';
import { IconeGitHub } from './IconeGitHub';
import {
  DOCKER_QUICKSTART_COMMAND,
  INTEGRATIONS_STRIP,
  SIMULATION_TABS,
  SimulationTabId,
  getSimulationTabById,
} from '../../utils/hexatriageLogic';
import { GlossaryText, TechTerm } from '../TechTerm';

interface HexatriageHeroProps {
  onShowQuickstart: () => void;
}

export function HexatriageHero({ onShowQuickstart }: HexatriageHeroProps) {
  const [activeTabId, setActiveTabId] = useState<SimulationTabId>('ingest');
  const [copiedDocker, setCopiedDocker] = useState(false);

  const activeTab = getSimulationTabById(activeTabId);

  const handleCopyDocker = async () => {
    try {
      await navigator.clipboard.writeText(DOCKER_QUICKSTART_COMMAND);
      setCopiedDocker(true);
      window.setTimeout(() => setCopiedDocker(false), 2200);
    } catch {
      setCopiedDocker(false);
    }
  };

  return (
    <section
      id="topo"
      className="relative border-b border-slate-200 dark:border-slate-800/80 py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
          {/* Left Hero Copy */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="font-mono text-xs font-medium tracking-wide text-cyan-700 dark:text-[#06B6D4]">
                <GlossaryText text="Inbox Sentry · self-hosted" />
              </p>

              <h1
                className="mt-4 font-bold tracking-tight text-slate-950 dark:text-white leading-[1.1]"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.4rem)', textWrap: 'balance' }}
              >
                Inbox self-hosted para alertas Sentry.
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                <GlossaryText text="HexaTriage é uma inbox local para alertas Sentry assinados: valida o webhook, minimiza dados, deduplica eventos e mostra os incidentes recebidos. Diagnóstico de código, IA, sandbox e Pull Requests ainda não estão implementados." />
              </p>

              {/* CTAs */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="hero-quickstart-cta"
                  onClick={onShowQuickstart}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#7C3AED] px-5 py-3 text-sm font-semibold text-white hover:bg-[#6D28D9] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
                >
                  <span>Ver quickstart local</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <a
                  href="/app"
                  data-testid="hero-inbox-cta"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-violet-300 bg-white px-5 py-3 text-sm font-semibold text-violet-800 transition-colors hover:border-violet-500 hover:bg-violet-50 dark:border-violet-800 dark:bg-[#0F1524] dark:text-violet-200 dark:hover:bg-violet-950/40"
                >
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir inbox local</span>
                </a>

                <a
                  href="https://github.com/vinimartins/hexatriage"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="hero-github-cta"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1524] px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-600/60 dark:hover:border-[#06B6D4]/60 hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
                >
                  <IconeGitHub className="h-4 w-4 text-cyan-700 dark:text-[#06B6D4]" aria-hidden="true" />
                  <span>Ver no GitHub ★</span>
                </a>
              </div>

              {/* Copyable Docker Quickstart Command */}
              <div className="mt-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-3.5 font-mono text-xs shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800/80 pb-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Quickstart <TechTerm termKey="self_hosted">Self-Hosted</TechTerm> (
                    <TechTerm termKey="docker">Docker</TechTerm>)
                  </span>
                  <button
                    type="button"
                    data-testid="copy-docker-btn"
                    onClick={handleCopyDocker}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:border-cyan-600/60 dark:hover:border-[#06B6D4]/60 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedDocker ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600 dark:text-[#10B981]" aria-hidden="true" />
                        <span className="text-emerald-700 dark:text-[#10B981]">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-cyan-700 dark:text-[#06B6D4]" aria-hidden="true" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-2 text-cyan-700 dark:text-[#06B6D4]">
                  <Terminal className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                  <code data-testid="docker-quickstart-cmd" className="truncate">
                    {DOCKER_QUICKSTART_COMMAND}
                  </code>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 dark:border-slate-800/80 pt-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981] shrink-0" aria-hidden="true" />
                <span>
                  <TechTerm termKey="apache_2">Apache 2.0</TechTerm> no core
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981] shrink-0" aria-hidden="true" />
                <span>
                  Sem ações Git remotas
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981] shrink-0" aria-hidden="true" />
                <span>
                  Sem chamadas de IA no CLI
                </span>
              </span>
            </div>
          </div>

              {/* Right Column: Static example fixtures */}
          <div className="lg:col-span-6 flex flex-col">
            <div
              data-testid="live-simulation-widget"
              className="flex h-full flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] overflow-hidden shadow-sm dark:shadow-none"
            >
              {/* Terminal Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] px-4 py-3 font-mono text-xs">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                  <Terminal className="h-3.5 w-3.5 text-[#7C3AED] shrink-0" aria-hidden="true" />
                  <span>HexaTriage // demonstração estática</span>
                </div>
                <span
                  className={`font-medium ${
                    activeTab.badgeVariant === 'emerald'
                      ? 'text-amber-700 dark:text-amber-300'
                      : activeTab.badgeVariant === 'violet'
                      ? 'text-violet-700 dark:text-[#A78BFA]'
                      : 'text-cyan-700 dark:text-[#06B6D4]'
                  }`}
                >
                  {activeTab.statusText}
                </span>
              </div>

              {/* Static concept examples, not connected workflows */}
              <div
                role="tablist"
                  aria-label="Exemplos estáticos do produto planejado"
                className="flex flex-col sm:flex-row border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#0B0F19]/70"
              >
                {SIMULATION_TABS.map((tab) => {
                  const isSelected = tab.id === activeTab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      data-testid={`sim-tab-${tab.id}`}
                      onClick={() => setActiveTabId(tab.id)}
                      className={`sm:flex-1 px-3 py-2.5 text-left sm:text-center text-[11.5px] font-medium whitespace-nowrap transition-colors border-b-2 sm:border-b-0 sm:border-r last:border-r-0 border-slate-200 dark:border-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4] ${
                        isSelected
                          ? 'bg-white dark:bg-[#151D30] text-slate-950 dark:text-white border-b-[#7C3AED] sm:border-b-2 sm:border-b-[#7C3AED]'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-[#111827] hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Surface */}
              <div className="flex-1 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    <GlossaryText text={activeTab.metadataLine} />
                  </span>
                </div>

                <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  <GlossaryText text={activeTab.summary} />
                </p>

                {/* Tab 1: Sentry JSON Ingest */}
                {activeTab.id === 'ingest' && activeTab.jsonLines && (
                  <pre
                    data-testid="sim-panel-ingest"
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] p-4 font-mono text-[11px] leading-5 text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                  >
                    {activeTab.jsonLines.map((line, i) => (
                      <div
                        key={i}
                        className={
                          line.includes('ETIMEDOUT')
                            ? 'text-rose-700 dark:text-rose-300'
                            : line.includes('REDACTED')
                            ? 'text-emerald-700 dark:text-[#10B981]'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {line}
                      </div>
                    ))}
                  </pre>
                )}

                {/* Tab 2: AST Root-Cause Analysis */}
                {activeTab.id === 'ast' && activeTab.astNodes && (
                  <div data-testid="sim-panel-ast" className="space-y-3">
                    <div className="space-y-2">
                      {activeTab.astNodes.map((node, index) => (
                        <div
                          key={node.symbol}
                          className={`rounded-lg border p-3 ${
                            index === activeTab.astNodes!.length - 1
                              ? 'border-[#7C3AED]/50 dark:border-[#7C3AED]/60 bg-violet-50/70 dark:bg-[#7C3AED]/10'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="text-cyan-700 dark:text-[#06B6D4]">
                              <GlossaryText text={node.layer} />
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">{node.file}</span>
                          </div>
                          <div className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                            {node.symbol}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            <GlossaryText text={node.detail} />
                          </p>
                        </div>
                      ))}
                    </div>

                    {activeTab.commitCorrelation && (
                      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        <GitCommitHorizontal
                          className="mt-0.5 h-4 w-4 text-[#7C3AED] shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="text-slate-900 dark:text-white font-semibold">
                            Commit {activeTab.commitCorrelation.sha}
                          </span>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            ({activeTab.commitCorrelation.when}):
                          </span>{' '}
                          <span className="text-slate-700 dark:text-slate-200">
                            {activeTab.commitCorrelation.message}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 3: Static PR concept fixture */}
                {activeTab.id === 'pr' && activeTab.prHeader && activeTab.diffLines && (
                  <div data-testid="sim-panel-pr" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-600/35 dark:border-[#10B981]/40 bg-emerald-50 dark:bg-[#10B981]/10 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        <GitPullRequest
                          className="h-4 w-4 text-emerald-700 dark:text-[#10B981] shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {activeTab.prHeader.number}: {activeTab.prHeader.title}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <Terminal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{activeTab.prHeader.testsBadge}</span>
                      </span>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] p-3 font-mono text-[11px] leading-5">
                      {activeTab.diffLines.map((line, i) => (
                        <div
                          key={i}
                          className={`flex gap-2.5 px-2 py-0.5 rounded ${
                            line.type === 'add'
                              ? 'bg-emerald-500/15 text-emerald-900 dark:text-[#6EE7B7]'
                              : line.type === 'remove'
                              ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span className="w-4 shrink-0 select-none text-slate-400 dark:text-slate-600 tabular-nums">
                            {line.lineNumber}
                          </span>
                          <span className="whitespace-pre-wrap break-words min-w-0">{line.code}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
                      <Bot className="mt-0.5 h-4 w-4 text-cyan-700 dark:text-[#06B6D4] shrink-0" aria-hidden="true" />
                      <span>{activeTab.prHeader.botComment}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer note */}
              <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-cyan-700 dark:text-[#06B6D4]" aria-hidden="true" />
                  <span>Exemplo estático · sem validação executada</span>
                </span>
                <span className="text-emerald-700 dark:text-[#10B981]">
                  Sem PR ou merge implementado
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Integrations Strip */}
        <div className="mt-10 border-t border-slate-200 dark:border-slate-800/80 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Sentry implementado · demais conectores planejados
            </span>
            <ul
              aria-label="Conectores planejados, ainda não implementados"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {INTEGRATIONS_STRIP.map((integration, idx) => (
                <li key={integration} className="inline-flex items-center gap-4">
                  <span>{integration}</span>
                  {idx < INTEGRATIONS_STRIP.length - 1 && (
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      •
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
