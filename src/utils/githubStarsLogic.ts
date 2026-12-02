export const DEFAULT_GITHUB_REPO = 'hexaflow-ops/core-open-source';

export interface GitHubRepoStats {
  repoSlug: string;
  stars: number;
  forks: number;
  openIssues: number;
  fetchedAtIso: string;
}

export type GitHubStarsFetchResult =
  | {
      ok: true;
      stats: GitHubRepoStats;
    }
  | {
      ok: false;
      reason: 'not_found' | 'rate_limited' | 'network_error' | 'invalid_payload';
      message: string;
    };

export function normalizeGitHubRepoSlug(rawSlug?: string | null): string {
  const trimmed = (rawSlug ?? '').trim().replace(/^\/+|\/+$/g, '');
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_GITHUB_REPO;
}

export function buildGitHubApiUrl(repoSlug: string): string {
  const safeSlug = normalizeGitHubRepoSlug(repoSlug);
  return `https://api.github.com/repos/${safeSlug}`;
}

export function buildGitHubRepoUrl(repoSlug: string): string {
  const safeSlug = normalizeGitHubRepoSlug(repoSlug);
  return `https://github.com/${safeSlug}`;
}

export function formatStarCount(stars: number): string {
  const safeStars = Math.max(0, Math.floor(Number.isFinite(stars) ? stars : 0));
  return new Intl.NumberFormat('pt-BR').format(safeStars);
}

export function parseGitHubRepoPayload(
  payload: unknown,
  repoSlug: string,
  fetchedAtIso = new Date().toISOString()
): GitHubRepoStats | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const rawStars = record.stargazers_count;

  if (typeof rawStars !== 'number' || !Number.isFinite(rawStars) || rawStars < 0) {
    return null;
  }

  const rawForks = record.forks_count;
  const rawIssues = record.open_issues_count;

  return {
    repoSlug: normalizeGitHubRepoSlug(repoSlug),
    stars: Math.floor(rawStars),
    forks: typeof rawForks === 'number' && Number.isFinite(rawForks) && rawForks >= 0 ? Math.floor(rawForks) : 0,
    openIssues:
      typeof rawIssues === 'number' && Number.isFinite(rawIssues) && rawIssues >= 0 ? Math.floor(rawIssues) : 0,
    fetchedAtIso,
  };
}

export async function fetchGitHubRepoStats(
  repoSlug: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<GitHubStarsFetchResult> {
  const safeSlug = normalizeGitHubRepoSlug(repoSlug);
  const apiUrl = buildGitHubApiUrl(safeSlug);

  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal,
    });

    if (response.status === 404) {
      return {
        ok: false,
        reason: 'not_found',
        message: 'Núcleo OSS executável via cli/hexaflow.ts · Configure VITE_GITHUB_REPO para espelho público.',
      };
    }

    if (response.status === 403 || response.status === 429) {
      return {
        ok: false,
        reason: 'rate_limited',
        message: 'Limite temporário da API pública do GitHub atingido.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        reason: 'network_error',
        message: `Consulta GitHub retornou HTTP ${response.status}.`,
      };
    }

    const json = (await response.json()) as unknown;
    const stats = parseGitHubRepoPayload(json, safeSlug);

    if (!stats) {
      return {
        ok: false,
        reason: 'invalid_payload',
        message: 'Resposta da API do GitHub sem contagem válida de stars.',
      };
    }

    return {
      ok: true,
      stats,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }

    return {
      ok: false,
      reason: 'network_error',
      message: 'Não foi possível consultar a API pública do GitHub neste ambiente.',
    };
  }
}
