import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  GitCommitHorizontal,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { analyzeHexagonalBoundaries } from '../oss/boundaryGuard';
import { auditDryCompliance } from '../oss/dryAudit';
import {
  FEEDBACK_LOOP_BUNDLES,
  FeedbackRuleActionId,
  INITIAL_ARCH_EXCEPTIONS,
  OSS_MODULES,
  buildModularQuickstart,
} from '../oss/feedbackLoop';
import { redactSensitiveData } from '../oss/piiRedactor';
import { buildPrEvidenceReport } from '../oss/prEvidence';
import {
  BOUNDARY_PRESETS,
  DEFAULT_PR_EVIDENCE_INPUT,
  DRY_PRESETS,
  PII_SAMPLE_PAYLOAD,
} from '../oss/presets';
import { OssModuleId } from '../oss/types';
import { RevealSection } from './RevealSection';

type QuickstartViewTab = 'cli' | 'ci' | 'rules';

export function OpenSourceWorkbenchSection() {
  const [activeModule, setActiveModule] = useState<OssModuleId>('boundary-guard');

  // Module 1: boundary-guard interactive state
  const [boundaryPath, setBoundaryPath] = useState<string>(BOUNDARY_PRESETS[0].filePath);
  const [boundaryCode, setBoundaryCode] = useState<string>(BOUNDARY_PRESETS[0].code);

  // Module 2: dry-audit interactive state
  const [dryCode, setDryCode] = useState<string>(DRY_PRESETS[0].code);

  // Module 3: pii-redactor interactive state
  const [piiInput, setPiiInput] = useState<string>(PII_SAMPLE_PAYLOAD);

  // Module 4: pr-evidence interactive state
  const [ticketId, setTicketId] = useState<string>(DEFAULT_PR_EVIDENCE_INPUT.ticketId);
  const [rootCause, setRootCause] = useState<string>(DEFAULT_PR_EVIDENCE_INPUT.rootCause);
  const [changedFilesRaw, setChangedFilesRaw] = useState<string>(
    DEFAULT_PR_EVIDENCE_INPUT.changedFiles.join('\n')
  );
  const [simulateAutoMergeBreach, setSimulateAutoMergeBreach] = useState<boolean>(false);

  // Gradual adoption & feedback loop state
  const [selectedModules, setSelectedModules] = useState<OssModuleId[]>([
    'boundary-guard',
    'dry-audit',
    'pii-redactor',
  ]);
  const [quickstartTab, setQuickstartTab] = useState<QuickstartViewTab>('cli');
  const [activeFeedbackId, setActiveFeedbackId] =
    useState<FeedbackRuleActionId>('new-boundary-rule');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeMeta = OSS_MODULES.find((m) => m.id === activeModule) ?? OSS_MODULES[0];

  const boundaryResult = analyzeHexagonalBoundaries(
    boundaryPath,
    boundaryCode,
    INITIAL_ARCH_EXCEPTIONS
  );
  const dryResult = auditDryCompliance(dryCode);
  const piiResult = redactSensitiveData(piiInput);
  const prEvidenceReport = buildPrEvidenceReport({
    ...DEFAULT_PR_EVIDENCE_INPUT,
    ticketId,
    rootCause,
    changedFiles: changedFilesRaw.split(/\r?\n/),
    autoMerge: simulateAutoMergeBreach,
  });

  const quickstart = buildModularQuickstart(selectedModules);
  const activeFeedback =
    FEEDBACK_LOOP_BUNDLES.find((b) => b.id === activeFeedbackId) ??
    FEEDBACK_LOOP_BUNDLES[0];

  const handleToggleModule = (moduleId: OssModuleId) => {
    setSelectedModules((prev) => {
      if (prev.includes(moduleId)) {
        if (prev.length === 1) return prev; // Keep at least 1 selected
        return prev.filter((id) => id !== moduleId);
      }
      return [...prev, moduleId];
    });
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 2200);
    } catch {
      setCopiedId(null);
    }
  };

  const quickstartCode =
    quickstartTab === 'cli'
      ? [
          '# 1. Execute sem instalar agentes ou SaaS externo:',
          quickstart.cliCommand,
          '',
          '# 2. Sanitizar log antes de abrir ticket ou prompt:',
          'npx --yes tsx cli/hexaflow.ts redact logs/incidente.log',
        ].join('\n')
      : quickstartTab === 'ci'
      ? quickstart.ciWorkflowYaml
      : quickstart.rulesJson;

  return (
    <section
      id="oss-workbench"
      data-testid="oss-workbench-section"
      className="scroll-mt-16 border-b border-slate-800/80 bg-[#040507] py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        {/* Section Intro: Direct Utility for OSS Developers */}
        <RevealSection className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-medium text-emerald-400">
              Núcleo Open-Source Modular · Executável Localmente (cli/hexaflow.ts)
            </p>
            <h2
              className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Adote um módulo por vez no seu repositório — sem plataforma fechada nem "tudo ou nada".
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Os 4 analisadores abaixo rodam em código TypeScript real aqui no navegador e via CLI no seu terminal, com
            regras versionadas no Git e trava nativa de aprovação humana.
          </p>
        </RevealSection>

        {/* Interactive OSS Module Playground */}
        <RevealSection
          delay={0.05}
          className="rounded-xl border border-slate-800 bg-[#0A0B0E] overflow-hidden"
        >
          {/* Module Selector Tabs */}
          <div className="border-b border-slate-800 bg-[#12141A]/75 px-4 py-4 sm:px-6">
            <div
              role="tablist"
              aria-label="Módulos open-source independentes do HexaFlow"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {OSS_MODULES.map((mod) => {
                const isSelected = mod.id === activeModule;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    data-testid={`oss-tab-${mod.id}`}
                    aria-selected={isSelected}
                    onClick={() => setActiveModule(mod.id)}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isSelected
                        ? 'border-sky-400/65 bg-[#040507]'
                        : 'border-slate-800 bg-[#0A0B0E] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-sky-400">
                        {mod.shortName}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-400">Standalone</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-snug text-slate-200">{mod.tagline}</p>
                  </button>
                );
              })}
            </div>

            {/* Active Module Meta & One-Line CLI Bar */}
            <div className="mt-4 flex flex-col gap-3 border-t border-slate-800/80 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="font-semibold text-slate-100">{activeMeta.sourcePath}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-400">{activeMeta.standaloneBenefit}</span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{activeMeta.problemSolved}</p>
              </div>

              <div
                data-code-surface="dark"
                className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#040507] px-3 py-2 font-mono text-[11px] shrink-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Terminal className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <code className="text-slate-200 truncate">{activeMeta.cliCommand}</code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(`cli-${activeMeta.id}`, activeMeta.cliCommand)}
                  aria-label={`Copiar comando CLI de ${activeMeta.shortName}`}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#12141A] px-2 py-1 text-[10px] text-slate-200 hover:border-slate-500 cursor-pointer shrink-0"
                >
                  {copiedId === `cli-${activeMeta.id}` ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Active Module Live Engine View */}
          <div className="p-4 sm:p-6">
            {activeModule === 'boundary-guard' && (
              <div data-testid="oss-panel-boundary-guard" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-300">
                      Entrada ao vivo (edite o arquivo ou escolha um cenário)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {BOUNDARY_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`boundary-preset-${preset.id}`}
                          onClick={() => {
                            setBoundaryPath(preset.filePath);
                            setBoundaryCode(preset.code);
                          }}
                          className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                            boundaryCode === preset.code && boundaryPath === preset.filePath
                              ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                              : 'border-slate-800 bg-[#040507] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="oss-boundary-path" className="block font-mono text-[11px] text-slate-400">
                      Caminho do arquivo analisado
                    </label>
                    <input
                      id="oss-boundary-path"
                      type="text"
                      value={boundaryPath}
                      onChange={(e) => setBoundaryPath(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-800 bg-[#040507] px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <div data-code-surface="dark">
                    <label htmlFor="oss-boundary-code" className="sr-only">
                      Código TypeScript para análise de fronteira hexagonal
                    </label>
                    <textarea
                      id="oss-boundary-code"
                      rows={9}
                      value={boundaryCode}
                      onChange={(e) => setBoundaryCode(e.target.value)}
                      spellCheck={false}
                      className="w-full rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Live Analyzer Output */}
                <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#040507] p-4 lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                      <span className="font-mono text-xs text-slate-300">
                        Camada: <strong className="text-sky-400">{boundaryResult.layer}</strong>
                      </span>
                      <span
                        data-testid="boundary-exit-badge"
                        className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          boundaryResult.passed
                            ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-400'
                            : 'border-rose-400/50 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {boundaryResult.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {boundaryResult.passed ? 'APROVADO (exit 0)' : 'BLOQUEADO (exit 1)'}
                        </span>
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {boundaryResult.violations.length === 0 &&
                        boundaryResult.waivedViolations.length === 0 && (
                          <div className="rounded-md border border-emerald-400/30 bg-emerald-500/[0.06] p-3 text-xs text-emerald-300">
                            0 violações hexagonais encontradas nos {boundaryResult.checkedImportsCount} imports analisados.
                          </div>
                        )}

                      {boundaryResult.violations.map((v, idx) => (
                        <div
                          key={`${v.line}-${idx}`}
                          className="rounded-md border border-rose-500/40 bg-rose-500/[0.06] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-rose-300">
                            <span>Linha {v.line} · {v.ruleId}</span>
                            <span>ERROR</span>
                          </div>
                          <p className="mt-1 font-medium text-slate-100">{v.message}</p>
                          <p className="mt-1 text-slate-300">Sugestão: {v.suggestion}</p>
                        </div>
                      ))}

                      {boundaryResult.waivedViolations.map((w, idx) => (
                        <div
                          key={`waived-${w.line}-${idx}`}
                          className="rounded-md border border-amber-400/40 bg-amber-500/[0.06] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-amber-300">
                            <span>Exceção Ativa · {w.waivedByException?.id}</span>
                            <span>Expira {w.waivedByException?.expiresAt}</span>
                          </div>
                          <p className="mt-1 text-slate-200">{w.message}</p>
                          <p className="mt-1 font-mono text-[11px] text-slate-400">
                            Aprovada por {w.waivedByException?.approvedBy} ({w.waivedByException?.ticketRef})
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-800 pt-3 font-mono text-[11px] text-slate-400">
                    Regras carregadas de <span className="text-slate-200">.hexaflow/rules.json</span> e{' '}
                    <span className="text-slate-200">.hexaflow/exceptions.json</span>
                  </div>
                </div>
              </div>
            )}

            {activeModule === 'dry-audit' && (
              <div data-testid="oss-panel-dry-audit" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-300">
                      Detector de helpers paralelos &amp; contratos canônicos
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DRY_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`dry-preset-${preset.id}`}
                          onClick={() => setDryCode(preset.code)}
                          className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                            dryCode === preset.code
                              ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                              : 'border-slate-800 bg-[#040507] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div data-code-surface="dark">
                    <label htmlFor="oss-dry-code" className="sr-only">
                      Código TypeScript para auditoria DRY
                    </label>
                    <textarea
                      id="oss-dry-code"
                      rows={10}
                      value={dryCode}
                      onChange={(e) => setDryCode(e.target.value)}
                      spellCheck={false}
                      className="w-full rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#040507] p-4 lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                      <span className="font-mono text-xs text-slate-300">Auditoria DRY</span>
                      <span
                        data-testid="dry-exit-badge"
                        className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          dryResult.passed
                            ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-400'
                            : 'border-amber-400/50 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {dryResult.passed ? 'LIMPO (exit 0)' : `${dryResult.findings.length} DUPLICAÇÕES (exit 1)`}
                      </span>
                    </div>

                    <p className="mt-3 font-mono text-[11px] text-sky-300">{dryResult.reuseScoreLabel}</p>

                    <div className="mt-3 space-y-2.5">
                      {dryResult.findings.length === 0 ? (
                        <div className="rounded-md border border-emerald-400/30 bg-emerald-500/[0.06] p-3 text-xs text-emerald-300">
                          Contratos canônicos reutilizados diretamente:{' '}
                          <span className="font-mono">
                            {dryResult.canonicalImportsDetected.join(', ') || 'nenhum padrão duplicado'}
                          </span>
                          .
                        </div>
                      ) : (
                        dryResult.findings.map((f, idx) => (
                          <div
                            key={`${f.patternId}-${idx}`}
                            className="rounded-md border border-amber-400/35 bg-amber-500/[0.05] p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-amber-300">
                              <span>Linha {f.line} · {f.canonicalTarget}</span>
                            </div>
                            <p className="mt-1 text-slate-200">{f.message}</p>
                            <code className="mt-1.5 block rounded bg-[#0A0B0E] px-2 py-1 font-mono text-[10.5px] text-emerald-300 break-all">
                              {f.importExample}
                            </code>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeModule === 'pii-redactor' && (
              <div data-testid="oss-panel-pii-redactor" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-300">
                      Payload bruto (cole logs, erros ou diffs com dados sensíveis)
                    </span>
                    <button
                      type="button"
                      onClick={() => setPiiInput(PII_SAMPLE_PAYLOAD)}
                      className="rounded border border-slate-800 bg-[#040507] px-2.5 py-1 font-mono text-[11px] text-sky-400 hover:border-slate-700 cursor-pointer"
                    >
                      Restaurar exemplo
                    </button>
                  </div>

                  <div data-code-surface="dark">
                    <label htmlFor="oss-pii-input" className="sr-only">
                      Log ou prompt bruto para sanitização de PII e segredos
                    </label>
                    <textarea
                      id="oss-pii-input"
                      rows={9}
                      value={piiInput}
                      onChange={(e) => setPiiInput(e.target.value)}
                      spellCheck={false}
                      className="w-full rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-xs leading-relaxed text-rose-200 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-3 lg:col-span-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-emerald-400">
                      Saída sanitizada pronta para logs / LLM / PR
                    </span>
                    <span
                      data-testid="pii-match-count"
                      className="inline-flex items-center gap-1.5 rounded border border-emerald-400/45 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-400 tabular-nums"
                    >
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{piiResult.totalMatches} segredos/PII mascarados</span>
                    </span>
                  </div>

                  <pre
                    data-code-surface="dark"
                    data-testid="pii-redacted-output"
                    className="min-h-[196px] overflow-x-auto rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-xs leading-relaxed text-emerald-300 whitespace-pre-wrap break-all"
                  >
                    {piiResult.redactedText}
                  </pre>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
                    {Object.entries(piiResult.categoriesCount).map(([cat, count]) => (
                      <span key={cat}>
                        <strong className="text-slate-200">{cat}</strong>: {count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeModule === 'pr-evidence' && (
              <div data-testid="oss-panel-pr-evidence" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="oss-pr-ticket" className="block font-mono text-[11px] text-slate-400">
                        Ticket ITIL
                      </label>
                      <input
                        id="oss-pr-ticket"
                        type="text"
                        value={ticketId}
                        onChange={(e) => setTicketId(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-800 bg-[#040507] px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        data-testid="pr-evidence-toggle-automerge"
                        onClick={() => setSimulateAutoMergeBreach((prev) => !prev)}
                        className={`w-full rounded-md border px-3 py-2 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                          simulateAutoMergeBreach
                            ? 'border-rose-400/60 bg-rose-500/15 text-rose-300'
                            : 'border-emerald-400/45 bg-emerald-500/10 text-emerald-400'
                        }`}
                      >
                        {simulateAutoMergeBreach
                          ? 'auto_merge: true (Simular violação)'
                          : 'auto_merge: false (Human-in-the-Loop)'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="oss-pr-rca" className="block font-mono text-[11px] text-slate-400">
                      Causa Raiz (RCA)
                    </label>
                    <textarea
                      id="oss-pr-rca"
                      rows={3}
                      value={rootCause}
                      onChange={(e) => setRootCause(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-800 bg-[#040507] px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="oss-pr-files" className="block font-mono text-[11px] text-slate-400">
                      Arquivos do Blast Radius (1 por linha)
                    </label>
                    <textarea
                      id="oss-pr-files"
                      rows={4}
                      value={changedFilesRaw}
                      onChange={(e) => setChangedFilesRaw(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-800 bg-[#040507] px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#040507] p-4 lg:col-span-7">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                      <span className="font-mono text-xs text-slate-300">
                        Blast Radius: <strong className="text-sky-400">{prEvidenceReport.blastRadiusTier}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          data-testid="pr-evidence-status"
                          className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            prEvidenceReport.valid
                              ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-400'
                              : 'border-rose-400/50 bg-rose-500/10 text-rose-300'
                          }`}
                        >
                          {prEvidenceReport.valid ? (
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {prEvidenceReport.valid ? 'Laudo Válido (exit 0)' : 'Bloqueado (exit 1)'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('pr-markdown', prEvidenceReport.markdown)}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#12141A] px-2 py-1 font-mono text-[10px] text-slate-200 hover:border-slate-500 cursor-pointer"
                        >
                          {copiedId === 'pr-markdown' ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copiar MD</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {prEvidenceReport.errors.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {prEvidenceReport.errors.map((err) => (
                          <div
                            key={err.ruleId}
                            className="flex items-start gap-2 rounded border border-rose-500/40 bg-rose-500/[0.06] px-3 py-2 text-xs text-rose-200"
                          >
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                            <span>
                              <strong className="font-mono">{err.ruleId}:</strong> {err.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <pre
                      data-code-surface="dark"
                      className="mt-3 max-h-56 overflow-auto rounded border border-slate-800 bg-[#0A0B0E] p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap"
                    >
                      {prEvidenceReport.markdown}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        </RevealSection>

        {/* Bottom Dual Column: Gradual Adoption Quickstart + Versioned Git Memory (Feedback Loop) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left: Modular Quickstart */}
          <RevealSection
            delay={0.08}
            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0B0E] p-5 sm:p-6 lg:col-span-6"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-sky-400">
                  Quickstart Local &amp; CI · Adoção Modular
                </span>
                <Layers className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-50">
                Selecione só os pacotes que seu time quer ativar hoje
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Marque ou desmarque módulos para gerar na hora o comando CLI, o workflow de GitHub Actions e o{' '}
                <code className="font-mono text-sky-300">.hexaflow/rules.json</code>.
              </p>

              {/* Module Checkboxes */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                {OSS_MODULES.map((mod) => {
                  const checked = selectedModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      data-testid={`quickstart-toggle-${mod.id}`}
                      onClick={() => handleToggleModule(mod.id)}
                      className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-mono text-xs transition-colors cursor-pointer ${
                        checked
                          ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-800 bg-[#040507] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="truncate">{mod.shortName}</span>
                      <span className="text-[10px] shrink-0">{checked ? 'Ativo' : 'Off'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Output Format Tabs */}
              <div className="mt-4 flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Formato de configuração modular"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#040507] p-1"
                >
                  {(
                    [
                      { id: 'cli', label: 'CLI Local' },
                      { id: 'ci', label: 'GitHub Actions' },
                      { id: 'rules', label: 'rules.json' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={`quickstart-view-${tab.id}`}
                      aria-selected={quickstartTab === tab.id}
                      onClick={() => setQuickstartTab(tab.id)}
                      className={`rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                        quickstartTab === tab.id
                          ? 'bg-sky-400 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(`qs-${quickstartTab}`, quickstartCode)}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040507] px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-slate-500 cursor-pointer"
                >
                  {copiedId === `qs-${quickstartTab}` ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre
              data-code-surface="dark"
              data-testid="quickstart-code-output"
              className="mt-3 max-h-56 overflow-auto rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-[11px] leading-relaxed text-slate-200"
            >
              {quickstartCode}
            </pre>
          </RevealSection>

          {/* Right: Versioned Git Feedback Loop */}
          <RevealSection
            delay={0.12}
            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0B0E] p-5 sm:p-6 lg:col-span-6"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-emerald-400">
                  Feedback Loop Versionado no Git
                </span>
                <FileCode2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-50">
                Cada review humano vira regra ou exceção auditável no repositório
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Em vez de memória abstrata, decisões de PR são gravadas em{' '}
                <code className="font-mono text-sky-300">AGENTS.md</code>,{' '}
                <code className="font-mono text-sky-300">.hexaflow/rules.json</code> e{' '}
                <code className="font-mono text-sky-300">.hexaflow/exceptions.json</code>.
              </p>

              {/* Feedback Action Tabs */}
              <div
                role="tablist"
                aria-label="Cenários de Feedback Loop no Git"
                className="mt-4 flex flex-wrap gap-1.5"
              >
                {FEEDBACK_LOOP_BUNDLES.map((bundle) => {
                  const active = bundle.id === activeFeedback.id;
                  return (
                    <button
                      key={bundle.id}
                      type="button"
                      role="tab"
                      data-testid={`feedback-tab-${bundle.id}`}
                      aria-selected={active}
                      onClick={() => setActiveFeedbackId(bundle.id)}
                      className={`rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                          : 'border-slate-800 bg-[#040507] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {bundle.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 rounded-md border border-slate-800 bg-[#040507] px-3 py-2 text-xs text-slate-300">
                <span className="font-mono text-[11px] text-sky-400">Gatilho: </span>
                {activeFeedback.reviewComment}
              </div>
            </div>

            <div
              data-code-surface="dark"
              data-testid="feedback-git-diff"
              className="mt-3 rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-[11px]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <GitCommitHorizontal className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>{activeFeedback.targetFile}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(`fb-${activeFeedback.id}`, activeFeedback.resultingArtifact)}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#12141A] px-2 py-0.5 text-[10px] text-slate-200 hover:border-slate-500 cursor-pointer"
                >
                  {copiedId === `fb-${activeFeedback.id}` ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copiar arquivo</span>
                    </>
                  )}
                </button>
              </div>
              <div className="mt-2 space-y-0.5 overflow-x-auto leading-5">
                {activeFeedback.gitDiffPreview.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.startsWith('+')
                        ? 'bg-emerald-500/12 text-emerald-300 px-1.5 whitespace-pre'
                        : line.startsWith('-')
                        ? 'bg-rose-500/12 text-rose-300 px-1.5 whitespace-pre'
                        : line.startsWith('@@')
                        ? 'text-sky-300 px-1.5 whitespace-pre'
                        : 'text-slate-400 px-1.5 whitespace-pre'
                    }
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}
