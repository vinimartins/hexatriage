import { useState } from 'react';
import { ArrowRight, Check, Copy, Github, Terminal } from 'lucide-react';
import { DEFAULT_GITHUB_REPO, buildGitHubRepoUrl } from '../utils/githubStarsLogic';
import { HERO_CLI_PRESETS, HeroCliMode, getHeroCliPreset } from '../utils/heroCliLogic';
import { PipelineSimulator } from './PipelineSimulator';
import { RevealSection } from './RevealSection';
import { GlossaryText, TechTerm } from './TechTerm';

interface HeroSectionProps {
  onStartCloud: () => void;
}

const HERO_IMPACT_METRICS = [
  {
    value: '100% OSS',
    label: 'Self-Hosted com Ollama ou BYOK',
    detail: 'Rode o motor na sua infraestrutura com zero lock-in ou suba para a Cloud gerenciada',
  },
  {
    value: 'AST + RCA',
    label: 'Diagnóstico contextual sem chute',
    detail: 'Cruza stack traces com árvore sintática, histórico de commits e Ports & Adapters',
  },
  {
    value: 'Zero Auto-Merge',
    label: 'Human-in-the-Loop obrigatório',
    detail: 'Todo PR nasce validado em sandbox, com explicação técnica e plano de rollback',
  },
];

export function HeroSection({ onStartCloud }: HeroSectionProps) {
  const [cliMode, setCliMode] = useState<HeroCliMode>('npx');
  const [copiedCli, setCopiedCli] = useState(false);

  const activePreset = getHeroCliPreset(cliMode);
  const configuredRepo =
    (import.meta.env.VITE_GITHUB_REPO as string | undefined) ?? DEFAULT_GITHUB_REPO;
  const githubRepoUrl = buildGitHubRepoUrl(configuredRepo);

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(activePreset.command);
      setCopiedCli(true);
      window.setTimeout(() => setCopiedCli(false), 2200);
    } catch {
      setCopiedCli(false);
    }
  };

  return (
    <section id="topo" className="relative border-b border-slate-800/80 bg-[#040507] py-10 sm:py-12 lg:py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          {/* Left Copy Column */}
          <RevealSection immediate yOffset={14} className="flex flex-col justify-between lg:col-span-6">
            <div>
              {/* Badge above title (clean unboxed typographic metadata) */}
              <div className="inline-flex flex-wrap items-center gap-2 font-mono text-xs font-medium tracking-wide text-sky-400">
                <span>Open-Source Core • Self-Hosted ou Cloud</span>
              </div>

              <h1
                className="mt-3.5 font-semibold tracking-tight text-slate-50 leading-[1.12]"
                style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.25rem)', textWrap: 'balance' }}
              >
                Engenharia que se auto-repara em produção.
              </h1>

              <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-slate-300">
                Triagem, diagnóstico e pull requests automáticos conectados diretamente ao seu repositório e
                observabilidade. Open-source no core, construído para escalar.
              </p>

              {/* Primary (CTO/Tech Lead) + Secondary (Devs) CTAs */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="hero-cloud-cta"
                  onClick={onStartCloud}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-sky-400 px-4 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-950 hover:bg-sky-300 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#040507]"
                >
                  <span>Começar na Cloud (Grátis)</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <a
                  href={githubRepoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="hero-oss-cta"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-700 bg-[#0A0B0E] px-4 py-2.5 text-xs sm:text-[13px] font-medium text-slate-200 hover:border-slate-500 hover:bg-[#12141A] hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <Github className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span>Ver no GitHub ★</span>
                </a>
              </div>

              {/* Copyable npx / docker run command directly below CTAs */}
              <div
                data-code-surface="dark"
                data-testid="hero-cli-box"
                className="mt-4 rounded-lg border border-slate-800 bg-[#0A0B0E] p-3 font-mono text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 pb-2">
                  <div role="tablist" aria-label="Modo de execução local" className="inline-flex items-center gap-1">
                    {(['npx', 'docker'] as const).map((mode) => {
                      const preset = HERO_CLI_PRESETS[mode];
                      const active = cliMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`hero-cli-switch-${mode}`}
                          onClick={() => {
                            setCliMode(mode);
                            setCopiedCli(false);
                          }}
                          className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            active
                              ? 'bg-sky-400/15 text-sky-300 border border-sky-400/40'
                              : 'text-slate-400 hover:text-slate-200 border border-transparent'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="hidden sm:inline text-emerald-400">{activePreset.runtimeNote}</span>
                    <button
                      type="button"
                      data-testid="hero-cli-copy"
                      onClick={handleCopyCommand}
                      aria-label="Copiar comando de execução"
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040507] px-2 py-1 text-[11px] text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      {copiedCli ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                          <span className="text-emerald-400">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-sky-400" aria-hidden="true" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-2 text-sky-300">
                  <Terminal className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                  <code data-testid="hero-cli-command" className="truncate">
                    {activePreset.command}
                  </code>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-800/80 pt-3.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>BYOK ou Ollama local</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>4 módulos OSS independentes</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>
                    <TechTerm termKey="ports_adapters">Ports &amp; Adapters</TechTerm> +{' '}
                    <TechTerm termKey="dry">DRY</TechTerm>
                  </span>
                </span>
              </div>
            </div>
          </RevealSection>

          {/* Right Simulator Column */}
          <RevealSection immediate delay={0.08} yOffset={16} className="lg:col-span-6">
            <PipelineSimulator />
          </RevealSection>
        </div>

        {/* 3 Executive & Technical Value Indicators Below Split */}
        <RevealSection immediate delay={0.14} yOffset={12}>
          <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-slate-800 bg-slate-800 md:grid-cols-3">
            {HERO_IMPACT_METRICS.map((item) => (
              <div key={item.label} className="bg-[#0A0B0E] px-5 py-4">
                <div className="font-mono text-xl font-semibold text-sky-400 tabular-nums">{item.value}</div>
                <div className="mt-1 text-sm font-semibold text-slate-100">
                  <GlossaryText text={item.label} />
                </div>
                <div className="mt-0.5 text-xs text-slate-400 leading-relaxed">
                  <GlossaryText text={item.detail} />
                </div>
              </div>
            ))}
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
