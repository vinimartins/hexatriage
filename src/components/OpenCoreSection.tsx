import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  Copy,
  FileCode2,
  Github,
  ShieldCheck,
} from 'lucide-react';
import { README_MANIFESTO_SNIPPET } from '../utils/heroCliLogic';
import { GitHubStarsWidget } from './GitHubStarsWidget';
import { RevealSection } from './RevealSection';
import { GlossaryText } from './TechTerm';

interface OpenCoreSectionProps {
  onSelectCloud: () => void;
}

type OssCardTab = 'modules' | 'manifesto';

const OPEN_SOURCE_ITEMS = [
  'Rode 100% na sua infraestrutura usando modelos locais (Ollama) ou suas próprias chaves de API (BYOK)',
  'Zero lock-in: 4 módulos independentes (boundary-guard, dry-audit, pii-redactor, pr-evidence)',
  'Pronto para escalar: comece com 1 worker no monolito e evolua para múltiplos microsserviços',
  'Memória arquitetural versionada no Git (AGENTS.md, .hexaflow/rules.json) com autoMerge: false',
];

const B2B_ENTERPRISE_ITEMS = [
  'Pro Cloud ($49–$199/mês): sandboxes automáticos, filas e multi-repositório sem manter workers',
  'Enterprise: VPC Peering, Zero-Data Retention e controle RBAC de aprovação de PRs',
  'Conectores nativos com Sentry, Datadog, CloudWatch, Zoho/Zendesk, Jira e GitHub/GitLab',
  'Memória Histórica de Incidentes compartilhada com isolamento por tenant corporativo',
];

export function OpenCoreSection({ onSelectCloud }: OpenCoreSectionProps) {
  const [ossTab, setOssTab] = useState<OssCardTab>('modules');
  const [copiedManifesto, setCopiedManifesto] = useState(false);

  const handleCopyManifesto = async () => {
    try {
      await navigator.clipboard.writeText(README_MANIFESTO_SNIPPET);
      setCopiedManifesto(true);
      window.setTimeout(() => setCopiedManifesto(false), 2200);
    } catch {
      setCopiedManifesto(false);
    }
  };

  return (
    <section
      id="open-core"
      className="scroll-mt-16 border-b border-slate-800/80 bg-[#040507] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <RevealSection className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-sky-400">
            Open-Core Transparente · Self-Hosted vs. Cloud Gerenciada
          </p>
          <h2
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Seu código-fonte e logs ficam sob seu controle — na sua infra ou na nossa Cloud.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-300">
            <GlossaryText text="O motor open-source roda 100% self-hosted via Docker ou CLI com Ollama/BYOK. Quando o time cresce e não quer gerenciar filas, workers e sandboxes multi-repo, a camada Cloud entra sem reescrever nada." />
          </p>
        </RevealSection>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
          {/* Lado A: Motor Open-Source + Manifesto README.md */}
          <RevealSection delay={0.05} className="h-full">
            <article
              data-testid="open-core-oss-card"
              className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0B0E] p-6 sm:p-8"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-400">
                    <Github className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Lado A · Open-Source Core (Self-Hosted)</span>
                  </span>

                  <div role="tablist" aria-label="Visualização do núcleo Open-Source" className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#040507] p-0.5">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={ossTab === 'modules'}
                      data-testid="open-core-tab-modules"
                      onClick={() => setOssTab('modules')}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        ossTab === 'modules'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Arquitetura OSS</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={ossTab === 'manifesto'}
                      data-testid="open-core-tab-manifesto"
                      onClick={() => setOssTab('manifesto')}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        ossTab === 'manifesto'
                          ? 'bg-sky-400/15 text-sky-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>README.md</span>
                    </button>
                  </div>
                </div>

                {/* Live GitHub Stars Social Proof Widget */}
                <GitHubStarsWidget />

                {ossTab === 'modules' ? (
                  <>
                    <h3 className="mt-5 text-xl font-semibold text-slate-50">
                      Motor autônomo com Ollama, BYOK e zero lock-in
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                      <GlossaryText text="Escuta webhooks de observabilidade, cruza stack trace com AST e entrega PRs validados rodando 100% dentro da sua infraestrutura via Docker ou CLI." />
                    </p>

                    <ul className="mt-6 space-y-2.5 border-t border-slate-800 pt-5 text-sm text-slate-200">
                      {OPEN_SOURCE_ITEMS.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                          <span className="leading-snug">
                            <GlossaryText text={item} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div className="mt-5">
                    <div
                      data-code-surface="dark"
                      data-testid="readme-manifesto-preview"
                      className="rounded-lg border border-slate-800 bg-[#040507] p-4 font-mono text-[11.5px] leading-relaxed text-slate-200"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5 text-slate-400">
                        <span>README.md · Manifesto Open-Source</span>
                        <button
                          type="button"
                          data-testid="copy-readme-manifesto"
                          onClick={handleCopyManifesto}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0B0E] px-2 py-1 text-[11px] text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors cursor-pointer"
                        >
                          {copiedManifesto ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                              <span className="text-emerald-400">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 text-sky-400" aria-hidden="true" />
                              <span>Copiar Markdown</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap text-slate-200">
                        {README_MANIFESTO_SNIPPET}
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 space-y-4">
                <div
                  data-code-surface="dark"
                  className="rounded-lg border border-slate-800 bg-[#040507] p-3.5 font-mono text-[11px] text-slate-300"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2 text-slate-400">
                    <span>Docker &amp; CLI Local</span>
                    <span className="text-emerald-400">Apache-2.0</span>
                  </div>
                  <div className="mt-2 space-y-1 leading-5">
                    <div className="text-sky-300 truncate">
                      docker run --rm -v $(pwd):/repo ghcr.io/hexaflow-ops/core:latest check /repo
                    </div>
                    <div className="text-slate-300 truncate">
                      npx tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/
                    </div>
                  </div>
                </div>

                <a
                  href="#oss-workbench"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-emerald-400/50 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span>Testar Módulos no Workbench</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </article>
          </RevealSection>

          {/* Lado B: Pro Cloud & Enterprise */}
          <RevealSection delay={0.12} className="h-full">
            <article
              data-testid="open-core-b2b-card"
              className="flex h-full flex-col justify-between rounded-xl border border-sky-400/45 bg-[#12141A] p-6 sm:p-8"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-medium text-sky-300">
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Lado B · Pro Cloud &amp; Enterprise</span>
                  </span>
                  <ShieldCheck className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
                </div>

                <h3 className="mt-4 text-xl font-semibold text-slate-50">
                  Escale para múltiplos repositórios sem manter workers ou sandboxes
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                  <GlossaryText text="Para Tech Leads que querem sandboxes automáticos na Pro Cloud ($49–$199/mês) e CTOs que exigem VPC Peering, Zero-Data Retention e governança de aprovação em escala Enterprise." />
                </p>

                <ul className="mt-6 space-y-2.5 border-t border-slate-700/80 pt-5 text-sm text-slate-200">
                  {B2B_ENTERPRISE_ITEMS.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                      <span className="leading-snug">
                        <GlossaryText text={item} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-2">
                <button
                  type="button"
                  onClick={onSelectCloud}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-sky-400 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <span>Começar na Cloud (Grátis)</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}
