import { useState } from 'react';
import { Check, Copy, Github, Terminal } from 'lucide-react';
import { DOCKER_QUICKSTART_COMMAND } from '../../utils/hexatriageLogic';

export function HexatriageOnboardingSection() {
  const [copiedCmd, setCopiedCmd] = useState(false);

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
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
            05. Quickstart · execução local
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Execute os verificadores no seu repositório.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            O comando abaixo constrói a imagem local e roda apenas <code>boundary-guard</code> e{' '}
            <code>dry-audit</code> sobre <code>src/</code>. Ele não envia dados para HexaFlow, não cria workspace e
            não conecta observabilidade ou Git.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-6 shadow-sm dark:shadow-none lg:col-span-7">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Terminal className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
                <span>Na raiz do clone</span>
              </div>
              <button
                type="button"
                data-testid="copy-onboarding-command"
                onClick={handleCopyDocker}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200 hover:border-cyan-600/60 dark:hover:border-[#06B6D4]/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
              >
                {copiedCmd ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-[#10B981]" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-cyan-700 dark:text-[#06B6D4]" aria-hidden="true" />
                    <span>Copiar comando</span>
                  </>
                )}
              </button>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] p-4 font-mono text-xs leading-6 text-cyan-800 dark:text-cyan-200 whitespace-pre-wrap break-all">
              <code>{DOCKER_QUICKSTART_COMMAND}</code>
            </pre>
            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Requer Docker. Este comando constrói a imagem e verifica o diretório <code>src/</code> do clone HexaFlow.
              Para inspecionar outro projeto, construa a imagem aqui e, depois, rode o comando abaixo na raiz do projeto-alvo:
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] p-3 font-mono text-[11px] leading-5 text-cyan-800 dark:text-cyan-200 whitespace-pre-wrap break-all">
              <code>docker run --rm -v &quot;$PWD&quot;:/repo -w /repo hexaflow-cli:local check --only=boundary-guard,dry-audit src/</code>
            </pre>
          </article>

          <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-6 shadow-sm dark:shadow-none lg:col-span-5">
            <p className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-300">
              Escopo disponível
            </p>
            <h3 className="mt-2 text-lg font-semibold text-slate-950 dark:text-white">
              Ferramentas locais, ainda experimentais.
            </h3>
            <ul className="mt-4 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <li>• <code>check</code>: regras heurísticas para fronteiras e padrões DRY.</li>
              <li>• <code>redact</code>: mascaramento heurístico de formatos conhecidos.</li>
              <li>• <code>evidence</code>: formatação de JSON fornecido pelo usuário, sem verificação das alegações.</li>
            </ul>
            <p className="mt-4 rounded-md border border-amber-300/60 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              Redação limpa não garante ausência de dados sensíveis. Revise os resultados antes de compartilhar
              arquivos ou logs.
            </p>
            <a
              href="https://github.com/vinimartins/hexatriage"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-600/60 dark:hover:border-[#06B6D4]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
            >
              <Github className="h-4 w-4 text-cyan-700 dark:text-[#06B6D4]" aria-hidden="true" />
              <span>Ler README e código</span>
            </a>
          </article>
        </div>
      </div>
    </section>
  );
}
