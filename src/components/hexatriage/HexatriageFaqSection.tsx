import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { HEXATRIAGE_FAQS, toggleAccordionId } from '../../utils/hexatriageLogic';
import { GlossaryText } from '../TechTerm';

export function HexatriageFaqSection() {
  const [openIds, setOpenIds] = useState<string[]>([HEXATRIAGE_FAQS[0].id]);

  return (
    <section
      id="faq"
      className="scroll-mt-16 border-b border-slate-200 dark:border-slate-800/80 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-4">
            <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
              06. Perguntas Frequentes
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Dúvidas técnicas antes de plugar no repositório.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <GlossaryText text="Detalhes práticos sobre qualidade de código, linguagens AST suportadas e diferenças entre Self-Hosted e Pro Cloud." />
            </p>
          </div>

          <div className="space-y-3 lg:col-span-8">
            {HEXATRIAGE_FAQS.map((item) => {
              const isOpen = openIds.includes(item.id);
              const panelId = `faq-panel-${item.id}`;
              const triggerId = `faq-trigger-${item.id}`;

              return (
                <div
                  key={item.id}
                  data-testid={`faq-item-${item.id}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] overflow-hidden shadow-sm dark:shadow-none"
                >
                  <h3>
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIds((prev) => toggleAccordionId(prev, item.id))}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-[#151D30]/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
                    >
                      <div>
                        <span className="block font-mono text-[11px] font-medium text-cyan-700 dark:text-[#06B6D4]">
                          {item.category}
                        </span>
                        <span className="mt-1 block text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                          {item.question}
                        </span>
                      </div>
                      <ChevronDown
                        className={`h-5 w-5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-cyan-700 dark:text-[#06B6D4]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>

                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className="border-t border-slate-200 dark:border-slate-800/80 px-5 py-4 space-y-3"
                    >
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        <GlossaryText text={item.answer} />
                      </p>
                      <div className="font-mono text-xs text-emerald-700 dark:text-[#10B981]">
                        <GlossaryText text={item.detailNote} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
