import { Code2, Cpu, EyeOff, Lock } from 'lucide-react';
import { SECURITY_PRINCIPLES } from '../../utils/hexatriageLogic';
import { GlossaryText } from '../TechTerm';

const PRINCIPLE_ICONS = [Code2, Cpu, Lock, EyeOff];

export function SecurityOpenCoreSection() {
  return (
    <section
      id="open-core"
      className="scroll-mt-16 border-b border-slate-200 dark:border-slate-800/80 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
            <GlossaryText text="03. Open-source · escopo e limites" />
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Saiba o que a inbox e a CLI fazem — e o que ainda não protegem.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            A CLI roda verificações heurísticas locais; a inbox Sentry grava alertas normalizados em disco. As
            heurísticas não substituem revisão de segurança; diagnóstico automatizado, análise AST, sandbox e
            integração Git/PR ainda não estão disponíveis.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:items-stretch">
          {SECURITY_PRINCIPLES.map((item, index) => {
            const Icon = PRINCIPLE_ICONS[index] ?? Lock;
            return (
              <article
                key={item.id}
                data-testid={`security-card-${item.id}`}
                className="flex h-full flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-6 sm:p-7 shadow-sm dark:shadow-none hover:border-cyan-500/60 dark:hover:border-[#06B6D4]/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
                      {item.kicker}
                    </span>
                    <Icon className="h-5 w-5 text-[#7C3AED] shrink-0" aria-hidden="true" />
                  </div>

                  <h3 className="mt-4 text-xl font-semibold text-slate-950 dark:text-white">
                    <GlossaryText text={item.title} />
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    <GlossaryText text={item.description} />
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4 font-mono text-xs text-emerald-700 dark:text-[#10B981]">
                  <GlossaryText text={item.guarantee} />
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
