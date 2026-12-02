import { useCallback, useEffect, useState } from 'react';
import { GitFork, Github, Loader2, RefreshCw, Star } from 'lucide-react';
import {
  DEFAULT_GITHUB_REPO,
  GitHubRepoStats,
  GitHubStarsFetchResult,
  buildGitHubRepoUrl,
  fetchGitHubRepoStats,
  formatStarCount,
  normalizeGitHubRepoSlug,
} from '../utils/githubStarsLogic';

interface GitHubStarsWidgetProps {
  repoSlug?: string;
}

type WidgetState =
  | { status: 'loading' }
  | { status: 'ready'; stats: GitHubRepoStats }
  | { status: 'unavailable'; reason: Extract<GitHubStarsFetchResult, { ok: false }>['reason']; message: string };

export function GitHubStarsWidget({ repoSlug }: GitHubStarsWidgetProps) {
  const configuredRepo = normalizeGitHubRepoSlug(
    repoSlug ?? (import.meta.env.VITE_GITHUB_REPO as string | undefined) ?? DEFAULT_GITHUB_REPO
  );
  const repoUrl = buildGitHubRepoUrl(configuredRepo);

  const [state, setState] = useState<WidgetState>({ status: 'loading' });
  const [refreshEpoch, setRefreshEpoch] = useState(0);

  const loadStars = useCallback(
    async (signal?: AbortSignal) => {
      setState({ status: 'loading' });
      const result = await fetchGitHubRepoStats(configuredRepo, signal);
      if (signal?.aborted) return;

      if (result.ok) {
        setState({ status: 'ready', stats: result.stats });
      } else {
        setState({
          status: 'unavailable',
          reason: result.reason,
          message: result.message,
        });
      }
    },
    [configuredRepo]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadStars(controller.signal).catch((err) => {
      if (err instanceof Error && err.name === 'AbortError') return;
    });
    return () => controller.abort();
  }, [loadStars, refreshEpoch]);

  return (
    <div
      data-testid="github-stars-widget"
      className="mt-5 rounded-lg border border-slate-800 bg-[#040507] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href={repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="github-stars-repo-link"
          className="inline-flex items-center gap-2 font-mono text-xs font-medium text-slate-100 hover:text-sky-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          <Github className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{configuredRepo}</span>
        </a>

        <div className="flex items-center gap-2">
          {state.status === 'loading' && (
            <span
              data-testid="github-stars-loading"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0A0B0E] px-2.5 py-1 font-mono text-[11px] text-slate-400"
            >
              <Loader2 className="h-3 w-3 animate-spin text-sky-400 shrink-0" aria-hidden="true" />
              <span>Consultando GitHub...</span>
            </span>
          )}

          {state.status === 'ready' && (
            <>
              <div
                data-testid="github-stars-count"
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300 tabular-nums"
              >
                <Star className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                <span>{formatStarCount(state.stats.stars)}</span>
                <span className="text-[10px] font-normal text-slate-300">stars</span>
              </div>

              <div
                data-testid="github-forks-count"
                className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#0A0B0E] px-2 py-1 font-mono text-[11px] text-slate-300 tabular-nums"
              >
                <GitFork className="h-3 w-3 text-sky-400 shrink-0" aria-hidden="true" />
                <span>{formatStarCount(state.stats.forks)}</span>
              </div>
            </>
          )}

          {state.status === 'unavailable' && (
            <a
              href="#oss-workbench"
              data-testid="github-stars-fallback"
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              <Star className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                {state.reason === 'not_found'
                  ? 'Core executável local (CLI + 4 módulos)'
                  : 'Espelho GitHub indisponível · Rodar local'}
              </span>
            </a>
          )}

          <button
            type="button"
            data-testid="github-stars-refresh"
            onClick={() => setRefreshEpoch((prev) => prev + 1)}
            aria-label="Atualizar contagem de stars no GitHub"
            title="Atualizar contagem ao vivo"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-800 bg-[#0A0B0E] text-slate-400 hover:border-slate-600 hover:text-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[10.5px] text-slate-400">
        {state.status === 'ready' ? (
          <>
            <span className="text-emerald-400">Dados ao vivo via api.github.com</span>
            <span>Prova social auditável da comunidade</span>
          </>
        ) : state.status === 'loading' ? (
          <>
            <span>Sincronizando métricas do repositório...</span>
            <span>api.github.com</span>
          </>
        ) : (
          <>
            <span>{state.message}</span>
            <a href="#oss-workbench" className="text-sky-400 hover:underline">
              Testar Módulos OSS →
            </a>
          </>
        )}
      </div>
    </div>
  );
}
