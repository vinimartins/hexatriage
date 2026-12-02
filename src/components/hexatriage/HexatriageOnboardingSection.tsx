import { FormEvent, useState } from 'react';
import { Check, CheckCircle2, Copy, RotateCcw, Send, Terminal } from 'lucide-react';
import {
  DOCKER_QUICKSTART_COMMAND,
  HEXATRIAGE_TIERS,
  OnboardingFormErrors,
  OnboardingFormValues,
  PricingTierId,
  validateOnboardingForm,
} from '../../utils/hexatriageLogic';
import { GlossaryText } from '../TechTerm';

interface HexatriageOnboardingSectionProps {
  selectedTierId: PricingTierId;
  onChangeTier: (tierId: PricingTierId) => void;
  selectionEpoch: number;
}

export function HexatriageOnboardingSection({
  selectedTierId,
  onChangeTier,
  selectionEpoch,
}: HexatriageOnboardingSectionProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [stack, setStack] = useState('');
  const [errors, setErrors] = useState<OnboardingFormErrors>({});
  const [submitted, setSubmitted] = useState<OnboardingFormValues | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [lastEpoch, setLastEpoch] = useState(selectionEpoch);

  if (selectionEpoch !== lastEpoch) {
    setLastEpoch(selectionEpoch);
    if (submitted) setSubmitted(null);
  }

  const activeTier =
    HEXATRIAGE_TIERS.find((t) => t.id === (submitted?.tierId ?? selectedTierId)) ??
    HEXATRIAGE_TIERS[1];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateOnboardingForm({
      name,
      email,
      company,
      tierId: selectedTierId,
      stack,
    });

    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSubmitted(result.sanitized);
  };

  const handleCopyDocker = async () => {
    try {
      await navigator.clipboard.writeText(DOCKER_QUICKSTART_COMMAND);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2200);
    } catch {
      setCopiedCmd(false);
    }
  };

  return (
    <section
      id="onboarding"
      className="scroll-mt-16 border-b border-slate-200 dark:border-slate-800/80 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Column */}
          <div className="lg:col-span-5">
            <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
              05. Provisionamento &amp; Onboarding
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Ative o Hexatriage no seu repositório hoje.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
              <GlossaryText text="Solicite acesso à Pro Cloud ou implantação Enterprise — ou copie o comando Docker ao lado para validar o motor self-hosted imediatamente." />
            </p>

            <div className="mt-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-4 font-mono text-xs shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-slate-500 dark:text-slate-400">
                <span>Plano selecionado</span>
                <span className="text-emerald-700 dark:text-[#10B981] font-semibold">
                  {activeTier.name}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-cyan-700 dark:text-[#06B6D4]">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  <code className="truncate">{DOCKER_QUICKSTART_COMMAND}</code>
                </span>
                <button
                  type="button"
                  onClick={handleCopyDocker}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:border-cyan-600/60 dark:hover:border-[#06B6D4]/60 shrink-0 cursor-pointer"
                >
                  {copiedCmd ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600 dark:text-[#10B981]" aria-hidden="true" />
                      <span className="text-emerald-700 dark:text-[#10B981]">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-cyan-700 dark:text-[#06B6D4]" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Form or Confirmation */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-6 sm:p-8 lg:col-span-7 shadow-sm dark:shadow-none">
            {submitted ? (
              <div data-testid="onboarding-confirmation" className="space-y-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 h-6 w-6 text-emerald-600 dark:text-[#10B981] shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-xl font-semibold text-slate-950 dark:text-white">
                      Solicitação Registrada
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Workspace preparado para{' '}
                      <strong className="text-slate-950 dark:text-white">{submitted.name}</strong> ({submitted.company}) no
                      plano{' '}
                      <span className="font-mono text-cyan-700 dark:text-[#06B6D4]">{activeTier.name}</span>.
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] p-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">E-mail</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">{submitted.email}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Stack declarada</dt>
                    <dd className="mt-0.5 font-mono text-emerald-700 dark:text-[#10B981]">{submitted.stack}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(null);
                    setName('');
                    setEmail('');
                    setCompany('');
                    setStack('');
                  }}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Enviar outra solicitação</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="onb-name" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      Nome
                    </label>
                    <input
                      id="onb-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Mariana Costa"
                      className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#06B6D4] focus:outline-none focus:ring-1 focus:ring-[#06B6D4]"
                    />
                    {errors.name && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name}</p>}
                  </div>

                  <div>
                    <label htmlFor="onb-email" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      E-mail Corporativo
                    </label>
                    <input
                      id="onb-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mariana@empresa.dev"
                      className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#06B6D4] focus:outline-none focus:ring-1 focus:ring-[#06B6D4]"
                    />
                    {errors.email && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.email}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="onb-company" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      Empresa ou Projeto
                    </label>
                    <input
                      id="onb-company"
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Ex.: FinPay Tech"
                      className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#06B6D4] focus:outline-none focus:ring-1 focus:ring-[#06B6D4]"
                    />
                    {errors.company && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.company}</p>}
                  </div>

                  <div>
                    <label htmlFor="onb-tier" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      Plano Desejado
                    </label>
                    <select
                      id="onb-tier"
                      value={selectedTierId}
                      onChange={(e) => onChangeTier(e.target.value as PricingTierId)}
                      className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#06B6D4] focus:outline-none focus:ring-1 focus:ring-[#06B6D4]"
                    >
                      {HEXATRIAGE_TIERS.map((tier) => (
                        <option key={tier.id} value={tier.id}>
                          {tier.name} ({tier.price})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="onb-stack" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Linguagens &amp; Observabilidade
                  </label>
                  <input
                    id="onb-stack"
                    type="text"
                    value={stack}
                    onChange={(e) => setStack(e.target.value)}
                    placeholder="Ex.: TypeScript, Go, Sentry, GitHub, Postgres"
                    className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#06B6D4] focus:outline-none focus:ring-1 focus:ring-[#06B6D4]"
                  />
                  {errors.stack && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.stack}</p>}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    data-testid="onboarding-submit-btn"
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-md bg-[#7C3AED] px-6 py-3 text-sm font-semibold text-white hover:bg-[#6D28D9] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Começar na Cloud Grátis</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
