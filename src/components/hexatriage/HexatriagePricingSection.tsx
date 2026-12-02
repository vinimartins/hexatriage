import { ArrowRight, Check, Minus } from 'lucide-react';
import { HEXATRIAGE_TIERS, PricingTierId } from '../../utils/hexatriageLogic';
import { GlossaryText } from '../TechTerm';

interface HexatriagePricingSectionProps {
  selectedTierId: PricingTierId;
  onSelectTier: (tierId: PricingTierId) => void;
}

export function HexatriagePricingSection({
  selectedTierId,
  onSelectTier,
}: HexatriagePricingSectionProps) {
  return (
    <section
      id="precos"
      className="scroll-mt-16 border-b border-slate-200 dark:border-slate-800/80 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
            <GlossaryText text="04. Preços Transparentes · Open-Core" />
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            <GlossaryText text="Inbox e CLI self-hosted gratuitos; serviços hospedados ainda não estão disponíveis." />
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            <GlossaryText text="Hoje, o Community inclui a inbox Sentry e a CLI executadas no seu ambiente. Pro Cloud e Enterprise são planos futuros, sem provisionamento ou preço definido." />
          </p>
          <p className="mt-3 text-sm font-medium text-amber-700 dark:text-amber-300">
            Somente Community self-hosted está disponível. Nenhum serviço Cloud ou formulário de contratação está ativo.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
          {HEXATRIAGE_TIERS.map((tier) => {
            const isHighlighted = Boolean(tier.highlighted);
            const isSelected = selectedTierId === tier.id;

            return (
              <article
                key={tier.id}
                data-testid={`pricing-tier-${tier.id}`}
                className={`flex h-full flex-col justify-between rounded-xl border p-6 sm:p-7 transition-colors ${
                  isHighlighted
                    ? 'border-[#7C3AED] bg-violet-50 dark:bg-[#151D30] shadow-sm dark:shadow-none'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] shadow-sm dark:shadow-none'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{tier.audience}</span>
                    {tier.badge && (
                      <span className="font-semibold text-emerald-700 dark:text-[#10B981] shrink-0">
                        {tier.badge}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 text-xl font-semibold text-slate-950 dark:text-white">
                    <GlossaryText text={tier.name} />
                  </h3>

                  <div className="mt-3 flex flex-nowrap items-baseline gap-2">
                    <span
                      className={`font-mono font-bold text-slate-950 dark:text-white tabular-nums whitespace-nowrap ${
                        tier.price.length > 8 ? 'text-2xl' : 'text-3xl'
                      }`}
                    >
                      {tier.price}
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {tier.period}
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    <GlossaryText text={tier.description} />
                  </p>

                  <ul className="mt-6 space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-5 text-sm text-slate-700 dark:text-slate-200">
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        {tier.id === 'community' ? (
                          <Check
                            className="mt-0.5 h-4 w-4 text-emerald-600 dark:text-[#10B981] shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Minus
                            className="mt-0.5 h-4 w-4 text-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="leading-snug">
                          <GlossaryText text={feature} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8 pt-2">
                  <button
                    type="button"
                    data-testid={`pricing-cta-${tier.id}`}
                    disabled={tier.id !== 'community'}
                    title={tier.id === 'community' ? undefined : 'Este plano ainda não está disponível.'}
                    onClick={() => onSelectTier(tier.id)}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-3 text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] ${
                      tier.id !== 'community'
                        ? 'cursor-not-allowed border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        : isHighlighted
                        ? 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'
                        : isSelected
                        ? 'cursor-pointer border border-cyan-600 dark:border-[#06B6D4] bg-cyan-50 dark:bg-[#06B6D4]/15 text-slate-950 dark:text-white'
                        : 'cursor-pointer border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 hover:border-cyan-600/60 dark:hover:border-[#06B6D4]/60 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
