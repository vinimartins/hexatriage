import { useState } from 'react';
import { Menu, Moon, Star, Sun, X } from 'lucide-react';
import { IconeGitHub } from './IconeGitHub';
import { ResolvedTheme, ThemePreference } from '../../utils/themeLogic';
import { HexatriageLogo } from './HexatriageLogo';

interface HexatriageNavbarProps {
  onShowQuickstart: () => void;
  resolvedTheme: ResolvedTheme;
  preference: ThemePreference;
  onToggleTheme: () => void;
}

const NAV_LINKS = [
  { label: 'Inbox local', href: '/app' },
  { label: 'Como Funciona', href: '#como-funciona' },
  { label: 'Arquitetura', href: '#arquitetura' },
  { label: 'Open-Core & Segurança', href: '#open-core' },
  { label: 'Preços', href: '#precos' },
];

export function HexatriageNavbar({
  onShowQuickstart,
  resolvedTheme,
  preference,
  onToggleTheme,
}: HexatriageNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDark = resolvedTheme === 'dark';
  const toggleLabel = isDark
    ? 'Alternar para tema claro (atual: escuro)'
    : 'Alternar para tema escuro (atual: claro)';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B0F19]/80 backdrop-blur-md transition-colors duration-200">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#topo"
          className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
        >
          <HexatriageLogo size={26} />
          <span>Hexatriage</span>
        </a>

        {/* Zone 2: Navigation Links */}
        <nav aria-label="Navegação principal" className="hidden lg:flex items-center gap-6">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 underline-offset-4 hover:underline decoration-cyan-600 dark:decoration-[#06B6D4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4] rounded"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Theme Toggle + GitHub Badge + Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="theme-toggle"
            onClick={onToggleTheme}
            aria-label={toggleLabel}
            title={
              preference === 'system'
                ? `Tema do sistema (${isDark ? 'Escuro' : 'Claro'}) · Clique para alternar`
                : `Tema ${isDark ? 'Escuro' : 'Claro'} · Clique para alternar`
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1524] text-slate-700 dark:text-slate-200 hover:border-cyan-600/50 dark:hover:border-[#06B6D4]/60 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-[#06B6D4]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-violet-700" aria-hidden="true" />
            )}
          </button>

          <a
            href="https://github.com/vinimartins/hexatriage"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="navbar-github-link"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1524] px-3 py-2 font-mono text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-600/50 dark:hover:border-[#06B6D4]/60 hover:text-slate-950 dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
          >
            <IconeGitHub className="h-3.5 w-3.5 text-cyan-700 dark:text-[#06B6D4] shrink-0" aria-hidden="true" />
            <span>GitHub</span>
            <Star className="h-3 w-3 text-emerald-600 dark:text-[#10B981] fill-current shrink-0" aria-hidden="true" />
          </a>

          <button
            type="button"
            data-testid="navbar-cta"
            onClick={() => {
              setMobileOpen(false);
              onShowQuickstart();
            }}
            className="hidden sm:inline-flex items-center justify-center rounded-md bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
          >
            Ver quickstart local
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex lg:hidden items-center justify-center rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1524] p-2 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 min-h-[40px] min-w-[40px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] px-4 py-4">
          <nav aria-label="Navegação mobile" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-md px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-white"
              >
                {item.label}
              </a>
            ))}
            <a
              href="https://github.com/vinimartins/hexatriage"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-cyan-700 dark:text-[#06B6D4] hover:bg-slate-100 dark:hover:bg-slate-800/60"
            >
              <IconeGitHub className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ver no GitHub ★</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onShowQuickstart();
              }}
              className="mt-2 min-h-[44px] w-full rounded-md bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              Ver quickstart local
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
