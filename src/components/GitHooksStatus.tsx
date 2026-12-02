import { useState } from 'react';
import { CheckCircle2, FileCode2, GitCommitHorizontal, ShieldAlert, ShieldCheck, Terminal, XCircle } from 'lucide-react';
import {
  GIT_HOOK_SCENARIOS,
  HookScenarioId,
  getGitHookScenario,
  summarizeHookOutcomes,
} from '../utils/gitHooksLogic';
import { RevealSection } from './RevealSection';
import { GlossaryText } from './TechTerm';

const SCENARIO_ORDER: HookScenarioId[] = ['clean', 'violation'];

export function GitHooksStatus() {
  const [scenarioId, setScenarioId] = useState<HookScenarioId>('clean');
  const scenario = getGitHookScenario(scenarioId);
  const outcomes = summarizeHookOutcomes(scenario);
  const isClean = scenario.exitCode === 0;

  return (
    <section
      id="git-hooks"
      data-testid="git-hooks-section"
      className="scroll-mt-16 border-b border-slate-800/80 bg-[#040507] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <RevealSection className="rounded-xl border border-slate-800 bg-[#0A0B0E] overflow-hidden">
          {/* Header Bar */}
          <div className="flex flex-col gap-4 border-b border-slate-800 bg-[#12141A]/75 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-sky-400">
                <span>GitHooksStatus</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-emerald-400">Husky + lint-staged (Pre-Commit)</span>
              </div>
              <h3 className="mt-1 text-lg font-semibold text-slate-50 sm:text-xl">
                Hooks de governança local que blindam o padrão{' '}
                <span className="font-mono text-sky-400 whitespace-nowrap">Clean Code</span> antes do push
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                <GlossaryText text="Simule a execução dos pre-commit hooks da esteira HexaFlow: qualquer código com alta complexidade, quebra de DRY ou import indevido no Core Domain é barrado ainda no commit." />
              </p>
            </div>

            {/* Scenario Switcher + Exit Badge */}
            <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center shrink-0">
              <div
                role="tablist"
                aria-label="Simulação dos pre-commit hooks Husky e lint-staged"
                className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#040507] p-1"
              >
                {SCENARIO_ORDER.map((id) => {
                  const item = GIT_HOOK_SCENARIOS[id];
                  const active = item.id === scenario.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      data-testid={`hooks-scenario-${item.id}`}
                      aria-selected={active}
                      onClick={() => setScenarioId(item.id)}
                      className={`rounded px-2.5 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? item.id === 'clean'
                            ? 'bg-sky-400 text-slate-950 font-semibold'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/50'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="flex flex-col gap-2 border-b border-slate-800/80 bg-[#07080B] px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs text-slate-300">{scenario.summary}</p>
            <span
              data-testid="hooks-status-badge"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold shrink-0 self-start sm:self-auto ${
                isClean
                  ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-400'
                  : 'border-rose-400/50 bg-rose-500/10 text-rose-300'
              }`}
            >
              {isClean ? (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{scenario.badgeText}</span>
            </span>
          </div>

          {/* 4 Hook Cards + Husky/lint-staged Execution Output */}
          <div className="p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {scenario.hooks.map((hook) => {
                const passed = hook.status === 'passed';
                return (
                  <article
                    key={hook.id}
                    data-testid={`hook-card-${hook.id}`}
                    className={`flex flex-col justify-between rounded-lg border p-4 ${
                      passed
                        ? 'border-slate-800 bg-[#040507]'
                        : 'border-rose-500/40 bg-rose-500/[0.04]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] font-medium text-sky-400">
                          {hook.tool}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                            passed ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{hook.statusLabel}</span>
                        </span>
                      </div>

                      <h4 className="mt-2.5 text-sm font-semibold text-slate-100">{hook.name}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{hook.detail}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[10.5px]">
                      <span className="text-slate-400 truncate">{hook.cleanCodeRule}</span>
                      <span className="text-slate-300 tabular-nums shrink-0">{hook.duration}</span>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Husky + lint-staged Terminal Execution Trace */}
            <div
              data-code-surface="dark"
              data-testid="hooks-terminal-trace"
              className="rounded-lg border border-slate-800 bg-[#040507] p-4 font-mono text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5 text-[11px]">
                <span className="inline-flex items-center gap-2 text-slate-200 font-semibold min-w-0">
                  <Terminal className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">.husky/pre-commit · {scenario.commitCommand}</span>
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${
                    isClean ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isClean
                    ? `${outcomes.passed}/${outcomes.total} hooks aprovados`
                    : `${outcomes.blocked}/${outcomes.total} hooks bloquearam o commit`}
                </span>
              </div>

              <div className="mt-3 space-y-1.5 text-[11.5px]">
                <div className="flex flex-wrap items-center gap-2 text-slate-400">
                  <FileCode2 className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span>Staged:</span>
                  {scenario.stagedFiles.map((file) => (
                    <span
                      key={file}
                      className="rounded border border-slate-800 bg-[#0A0B0E] px-1.5 py-0.5 text-slate-300"
                    >
                      {file}
                    </span>
                  ))}
                </div>

                {scenario.hooks.map((hook) => (
                  <div
                    key={hook.id}
                    className={`flex items-center gap-2 ${
                      hook.status === 'passed' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    <GitCommitHorizontal className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="break-all">{hook.terminalLine}</span>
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
