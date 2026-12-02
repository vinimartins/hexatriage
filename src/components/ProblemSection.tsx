import { AlertTriangle, Cpu, User } from 'lucide-react';
import { RevealSection } from './RevealSection';
import { RoiCalculator } from './RoiCalculator';
import { TechTerm } from './TechTerm';

interface ProblemSectionProps {
  onSelectPoc?: () => void;
}

export function ProblemSection({ onSelectPoc }: ProblemSectionProps) {
  return (
    <section id="gargalo" className="border-b border-slate-800/80 bg-[#040507] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <RevealSection className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-sky-400">
            01. O Dilema do CTO · Times SaaS &amp; Tech (10 a 80 Devs)
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl" style={{ textWrap: 'balance' }}>
            Você quer tirar os sêniores do suporte — mas não confia em uma caixa-preta mexendo no repositório.
          </h2>
        </RevealSection>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Card 1: A Dor Operacional */}
          <RevealSection delay={0.04}>
            <article className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0B0E] p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-medium text-slate-400">Card 1 · A Dor Operacional</span>
                  <User className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
                </div>

                <h3 className="mt-4 text-lg font-semibold text-slate-100">
                  40% da capacidade sênior drenada em sustentação
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                  Seus melhores engenheiros perdem quase metade da semana caçando logs, reproduzindo falhas de
                  integração e respondendo escalonamentos N1/N2 em vez de construir features que trazem receita.
                </p>
              </div>

              <div className="mt-6 border-t border-slate-800 pt-4 font-mono text-xs text-slate-400">
                Impacto: <span className="font-semibold text-slate-200">Roadmap travado por incidentes</span>
              </div>
            </article>
          </RevealSection>

          {/* Card 2: O Medo Técnico */}
          <RevealSection delay={0.1}>
            <article className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0B0E] p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-medium text-rose-300">Card 2 · O Medo Técnico</span>
                  <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" aria-hidden="true" />
                </div>

                <h3 className="mt-4 text-lg font-semibold text-slate-100">
                  IA sem governança destrói a arquitetura e vaza domínio
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                  Jogar tickets em agentes genéricos gera funções duplicadas (quebra de{' '}
                  <TechTerm termKey="dry">DRY</TechTerm>), mistura SQL/HTTP no{' '}
                  <TechTerm termKey="core_domain">Core Domain</TechTerm> e abre PRs que demoram mais para revisar do
                  que para codar do zero.
                </p>
              </div>

              <div className="mt-6 border-t border-slate-800 pt-4 font-mono text-xs text-slate-400">
                Risco: <span className="font-semibold text-rose-300">Dívida técnica e retrabalho</span>
              </div>
            </article>
          </RevealSection>

          {/* Card 3: A Resposta HexaFlow */}
          <RevealSection delay={0.16}>
            <article className="flex h-full flex-col justify-between rounded-xl border border-sky-400/45 bg-[#12141A] p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-medium text-sky-300">Card 3 · A Resposta HexaFlow</span>
                  <Cpu className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
                </div>

                <h3 className="mt-4 text-lg font-semibold text-slate-50">
                  Motor Open-Source auditável + Implantação B2B governada
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                  O HexaFlow executa triagem N1, isola <TechTerm termKey="rca">RCA</TechTerm> e{' '}
                  <TechTerm termKey="blast_radius">Blast Radius</TechTerm> em N2, aplica a correção em{' '}
                  <TechTerm termKey="sandbox">sandbox</TechTerm> dentro de{' '}
                  <TechTerm termKey="ports_adapters">Ports &amp; Adapters</TechTerm> (N3) e abre o PR verde para
                  revisão humana.
                </p>
              </div>

              <div className="mt-6 border-t border-slate-700/80 pt-4 font-mono text-[11px] text-slate-300">
                Garantia:{' '}
                <span className="font-semibold text-emerald-400 whitespace-nowrap">
                  Zero caixa-preta · Zero auto-merge
                </span>
              </div>
            </article>
          </RevealSection>
        </div>

        <RoiCalculator onSelectPoc={onSelectPoc} />
      </div>
    </section>
  );
}
