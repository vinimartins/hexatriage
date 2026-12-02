import { Activity, GitBranch, GitPullRequest } from 'lucide-react';
import { RevealSection } from './RevealSection';
import { GlossaryText } from './TechTerm';

interface ValuePillar {
  number: string;
  title: string;
  description: string;
  proof: string;
  icon: typeof Activity;
}

const VALUE_PILLARS: ValuePillar[] = [
  {
    number: '01',
    title: 'Observabilidade Ativa',
    description:
      'Conecta-se aos seus webhooks de erro e logs (Sentry, Datadog, CloudWatch, Zoho/Zendesk) para capturar anomalias no segundo em que ocorrem.',
    proof: 'Ingestão N1 · Sanitização de PII antes da análise',
    icon: Activity,
  },
  {
    number: '02',
    title: 'Diagnóstico Contextual via AST',
    description:
      'Não "chuta" código. Analisa a árvore sintática do seu repositório, histórico de commits e contratos de API para isolar a causa raiz real.',
    proof: 'Grafo AST · Contenção de Blast Radius & Auditoria DRY',
    icon: GitBranch,
  },
  {
    number: '03',
    title: 'Correção Validada (PR Pronto)',
    description:
      'Gera o patch, valida em ambiente isolado e abre um Pull Request limpo com explicação técnica e plano de rollback.',
    proof: 'Sandbox efêmero · Human-in-the-Loop (zero auto-merge)',
    icon: GitPullRequest,
  },
];

export function ValuePillarsSection() {
  return (
    <section
      id="pilares"
      data-testid="value-pillars-section"
      className="border-b border-slate-800/80 bg-[#040507] py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <RevealSection className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-sky-400">
            Prova de Valor · Da Anomalia ao Pull Request
          </p>
          <h2
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Três pilares técnicos entre o erro em produção e o code review.
          </h2>
        </RevealSection>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
          {VALUE_PILLARS.map((pillar, index) => {
            const Icon = pillar.icon;
            return (
              <RevealSection key={pillar.number} delay={index * 0.06} className="h-full">
                <article
                  data-testid={`value-pillar-${pillar.number}`}
                  className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0B0E] p-6 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-medium text-sky-400 tabular-nums">
                        {pillar.number}. Pilar Técnico
                      </span>
                      <Icon className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
                    </div>

                    <h3 className="mt-4 text-lg font-semibold text-slate-50">{pillar.title}</h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                      <GlossaryText text={pillar.description} />
                    </p>
                  </div>

                  <div className="mt-6 border-t border-slate-800 pt-4 font-mono text-[11px] text-emerald-400">
                    <GlossaryText text={pillar.proof} />
                  </div>
                </article>
              </RevealSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
