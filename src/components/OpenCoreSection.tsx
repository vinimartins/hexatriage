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
import { README_STATUS_SNIPPET } from '../utils/heroCliLogic';
import { GitHubStarsWidget } from './GitHubStarsWidget';
import { RevealSection } from './RevealSection';
import { GlossaryText } from './TechTerm';

type OssCardTab = 'modules' | 'manifesto';

const OPEN_SOURCE_ITEMS = [
  'CLI local com verificadores heurísticos de fronteiras e duplicação',
  'Redator heurístico para formatos conhecidos; não é garantia de segurança',
  'Relatório de evidências a partir de dados fornecidos pelo usuário',
  'Inbox Sentry event_alert self-hosted; grava campos normalizados em JSONL local',
  'Análise AST, IA, sandbox e ações Git remotas ainda não implementadas',
];

const B2B_ENTERPRISE_ITEMS = [
  'Planos futuros; serviço Cloud e implantação Enterprise não estão disponíveis',
  'Preço, limites e escopo ainda não definidos',
  'Somente inbox Sentry event_alert implementada; nenhum conector Git',
  'Não há contrato, SLA ou funcionalidade de compliance disponível',
];

export function OpenCoreSection() {
  const [ossTab, setOssTab] = useState<OssCardTab>('modules');
  const [copiedManifesto, setCopiedManifesto] = useState(false);

  const handleCopyManifesto = async () => {
    try {
      await navigator.clipboard.writeText(README_STATUS_SNIPPET);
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
            Inbox e CLI Open-Source · status atual
          </p>
          <h2
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            O que está disponível localmente — sem promessas de serviço hospedado.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-300">
            <GlossaryText text="A CLI roda localmente via npm/tsx ou Docker. A inbox self-hosted recebe Sentry event_alert assinados e grava JSONL local. Diagnóstico automatizado, Ollama, BYOK, sandbox e Cloud ainda não foram implementados." />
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
                      Verificadores locais experimentais
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                      <GlossaryText text="Executa verificações heurísticas em arquivos locais. O receiver Sentry apenas normaliza e persiste eventos; não analisa o repositório ou abre Pull Requests." />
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
                        <span>README.md · estado da entrega</span>
                        <button
                          type="button"
                          data-testid="copy-readme-status"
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
                        {README_STATUS_SNIPPET}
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
                      docker build -f docker/Dockerfile -t hexaflow-cli:local . && docker run --rm -v "$PWD":/repo -w /repo hexaflow-cli:local check --only=boundary-guard,dry-audit src/
                    </div>
                    <div className="text-slate-300 truncate">
                      npx --yes tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/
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

          {/* Planos futuros */}
          <RevealSection delay={0.12} className="h-full">
            <article
              data-testid="open-core-b2b-card"
              className="flex h-full flex-col justify-between rounded-xl border border-sky-400/45 bg-[#12141A] p-6 sm:p-8"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-medium text-sky-300">
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Planos futuros · indisponíveis</span>
                  </span>
                  <ShieldCheck className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
                </div>

                <h3 className="mt-4 text-xl font-semibold text-slate-50">
                  Cloud e Enterprise ainda não disponíveis.
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                  <GlossaryText text="Essas opções são objetivos de produto; não há serviço, contrato, preço ou prazo de lançamento definido." />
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
                  disabled
                  title="Este serviço ainda não está disponível."
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-400 whitespace-nowrap shrink-0 cursor-not-allowed"
                >
                  <span>Indisponível no protótipo</span>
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
