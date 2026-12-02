import { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  GitBranch,
  GitCommitHorizontal,
  Github,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  PIPELINE_STATUS_CHANNELS,
  PipelineChannelId,
  countHealthyChecks,
  getCicdCheckById,
  getPipelineChannel,
} from '../utils/pipelineStatusLogic';
import { RevealSection } from './RevealSection';
import { GlossaryText } from './TechTerm';

export function PipelineStatusSection() {
  const [channelId, setChannelId] = useState<PipelineChannelId>('core-main');
  const [selectedCheckId, setSelectedCheckId] = useState<string>('hexagonal-lint');

  const activeChannel = getPipelineChannel(channelId);
  const activeCheck = getCicdCheckById(activeChannel, selectedCheckId);
  const checkCounts = countHealthyChecks(activeChannel);

  return (
    <section
      id="status-esteira"
      data-testid="pipeline-status-section"
      className="scroll-mt-16 border-b border-slate-800/80 bg-[#040507] py-12 sm:py-14"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <RevealSection className="rounded-xl border border-slate-800 bg-[#0A0B0E] overflow-hidden">
          {/* Top Bar: Title + Core Open-Source Repo Link + CI/CD Overall Status */}
          <div className="flex flex-col gap-4 border-b border-slate-800 bg-[#12141A]/75 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-sky-400">
                <span>Status da Esteira</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-emerald-400">Referência CI/CD &amp; Comandos Locais</span>
              </div>
              <h3 className="mt-1 text-lg font-semibold text-slate-50 sm:text-xl">
                Estrutura de checks do{' '}
                <span className="font-mono text-sky-400 whitespace-nowrap">core-open-source</span> em pipeline CI/CD
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                <GlossaryText text="Inspecione os workflows de referência para Arquitetura Hexagonal, DRY, sandbox e política zero auto-merge (executáveis localmente via cli/hexaflow.ts)." />
              </p>
            </div>

            <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center shrink-0">
              <a
                href={activeChannel.repoHref}
                data-testid="pipeline-status-repo-link"
                className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#040507] px-3.5 py-2 font-mono text-xs font-medium text-slate-100 hover:border-sky-400/60 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Github className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                <span>{activeChannel.repoSlug}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              </a>

              <div
                data-testid="pipeline-status-badge"
                className="inline-flex items-center gap-2 rounded-md border border-emerald-400/45 bg-emerald-500/10 px-3 py-2 font-mono text-xs font-semibold text-emerald-400"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activeChannel.overallLabel}</span>
              </div>
            </div>
          </div>

          {/* Channel Switcher + Commit Metadata */}
          <div className="flex flex-col gap-3 border-b border-slate-800/80 bg-[#07080B] px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div
              role="tablist"
              aria-label="Ambiente da esteira CI/CD"
              className="inline-flex flex-wrap items-center gap-1.5"
            >
              {PIPELINE_STATUS_CHANNELS.map((channel) => {
                const isSelected = channel.id === activeChannel.id;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    role="tab"
                    data-testid={`status-channel-${channel.id}`}
                    aria-selected={isSelected}
                    onClick={() => setChannelId(channel.id)}
                    className={`rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isSelected
                        ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                        : 'border-slate-800 bg-[#0A0B0E] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {channel.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                <span className="text-slate-200">{activeChannel.branch}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GitCommitHorizontal className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="text-slate-300">{activeChannel.commitSha}</span>
              </span>
              <span>{activeChannel.licenseLabel}</span>
              <span className="text-emerald-400 tabular-nums">
                {checkCounts.healthy}/{checkCounts.total} ativos · {activeChannel.updatedLabel}
              </span>
            </div>
          </div>

          {/* 4 CI/CD Stage Cards + Selected Check Audit Bar */}
          <div className="p-5 sm:p-6 space-y-4">
            <div
              role="tablist"
              aria-label="Estágios atuais de CI/CD"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              {activeChannel.checks.map((check) => {
                const isSelected = check.id === activeCheck.id;
                const isEnforced = check.status === 'enforced';
                return (
                  <button
                    key={check.id}
                    type="button"
                    role="tab"
                    data-testid={`status-check-${check.id}`}
                    aria-selected={isSelected}
                    onClick={() => setSelectedCheckId(check.id)}
                    className={`flex flex-col justify-between rounded-lg border p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isSelected
                        ? 'border-sky-400/60 bg-[#12141A]'
                        : 'border-slate-800 bg-[#040507] hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold ${
                            isEnforced ? 'text-amber-300' : 'text-emerald-400'
                          }`}
                        >
                          {isEnforced ? (
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{check.statusLabel}</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {check.duration}
                        </span>
                      </div>

                      <div className="mt-2.5 text-sm font-semibold text-slate-100">
                        {check.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {check.summary}
                      </p>
                    </div>

                    <div className="mt-3 border-t border-slate-800/80 pt-2 font-mono text-[10.5px] leading-snug text-sky-300">
                      {check.artifact}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Audit Command & Workflow Trace (always dark code surface) */}
            <div
              data-code-surface="dark"
              data-testid="pipeline-status-detail"
              className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-[#040507] px-4 py-3 font-mono text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Terminal className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                <span className="text-slate-400 shrink-0">{activeCheck.workflow}:</span>
                <code className="text-slate-100 truncate">{activeCheck.command}</code>
              </div>
              <span className="text-emerald-400 shrink-0">{activeCheck.artifact}</span>
            </div>
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
