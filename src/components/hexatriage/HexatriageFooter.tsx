import { HexatriageLogo } from './HexatriageLogo';
import { GlossaryText } from '../TechTerm';

export function HexatriageFooter() {
  return (
    <footer className="relative z-10 py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <HexatriageLogo size={24} />
            <span className="text-sm font-bold text-slate-950 dark:text-white">Hexatriage</span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              Inbox Sentry self-hosted · CLI heurística
            </span>
          </div>

          <nav
            aria-label="Links do rodapé"
            className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-400"
          >
            <a href="#como-funciona" className="hover:text-slate-950 dark:hover:text-white transition-colors">
              Como Funciona
            </a>
            <a href="#arquitetura" className="hover:text-slate-950 dark:hover:text-white transition-colors">
              Arquitetura
            </a>
            <a href="#open-core" className="hover:text-slate-950 dark:hover:text-white transition-colors">
              Open-Core &amp; Segurança
            </a>
            <a href="#precos" className="hover:text-slate-950 dark:hover:text-white transition-colors">
              Preços
            </a>
            <a href="#faq" className="hover:text-slate-950 dark:hover:text-white transition-colors">
              FAQ
            </a>
          </nav>
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-slate-200 dark:border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <GlossaryText
              text={`© ${new Date().getFullYear()} Hexatriage. Open-Source Core sob licença Apache 2.0.`}
            />
          </p>
          <p className="font-mono text-slate-600 dark:text-slate-400">
            <GlossaryText text="Sem diagnóstico automatizado, sandbox ou ações Git remotas" />
          </p>
        </div>
      </div>
    </footer>
  );
}
