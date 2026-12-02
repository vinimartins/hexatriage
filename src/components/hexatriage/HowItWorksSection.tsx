import { Activity, GitBranch, ShieldCheck } from 'lucide-react';
import { HOW_IT_WORKS_PILLARS } from '../../utils/hexatriageLogic';
import { GlossaryText } from '../TechTerm';
import showcaseBanner from '../../assets/images/hexatriage_showcase_banner_1795909657739.jpg';

const PILLAR_ICONS = [Activity, GitBranch, ShieldCheck];

export function HowItWorksSection() {
  return (
    <section
      id="como-funciona"
      className="scroll-mt-16 border-b border-slate-200 dark:border-slate-800/80 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
            <GlossaryText text="01. Inbox Sentry self-hosted" />
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            <GlossaryText text="O que este repositório executa hoje." />
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            <GlossaryText text="O receiver verifica alertas Sentry, minimiza e deduplica dados e os apresenta na inbox local. Análise AST, diagnóstico de causa raiz, IA, sandbox e fluxo de Pull Request ainda não existem." />
          </p>
        </div>

        {/* 3 Pillars */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
          {HOW_IT_WORKS_PILLARS.map((pillar, index) => {
            const Icon = PILLAR_ICONS[index] ?? Activity;
            return (
              <article
                key={pillar.number}
                data-testid={`how-pillar-${pillar.number}`}
                className="flex h-full flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-6 sm:p-7 hover:border-[#7C3AED]/50 transition-colors shadow-sm dark:shadow-none"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4] tabular-nums">
                      Etapa 0{pillar.number}
                    </span>
                    <Icon className="h-5 w-5 text-[#7C3AED] shrink-0" aria-hidden="true" />
                  </div>

                  <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                    <GlossaryText text={pillar.title} />
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    <GlossaryText text={pillar.description} />
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4 font-mono text-[11px] text-emerald-700 dark:text-[#10B981]">
                  <GlossaryText text={pillar.technicalArtifact} />
                </div>
              </article>
            );
          })}
        </div>

        {/* Product Showcase Visual */}
        <div className="mt-10 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] shadow-sm dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] px-5 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
            <span>Ilustração conceitual · fora do fluxo da inbox</span>
            <span className="text-amber-700 dark:text-amber-300">Sem PR ou testes de incidente</span>
          </div>
          <div className="relative aspect-[16/9] w-full bg-gradient-to-br from-[#0B0F19] via-[#151D30] to-[#0B0F19]">
            <img
              src={showcaseBanner}
              alt="Ilustração de demonstração do conceito Hexatriage; não representa execução real de incidentes, sandbox ou Pull Requests"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
