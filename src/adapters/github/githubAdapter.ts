// Adaptador GitHub (REST) para RepositoryPort e PullRequestPort. Não existe rota de merge aqui.
// - Só abre rascunho: o corpo enviado tem draft: true, e a resposta é conferida.
// - Token vem da configuração (ambiente do operador). Nunca aparece em erro nem em log.
// - fetch é injetado: os testes usam um dublê, sem rede.

import type { FileChange, PullRequestDraft, PullRequestPort, RepositoryPort } from '../../core/ports/triagePorts';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface GitHubConfig {
  owner: string;
  repo: string;
  token: string;
  defaultRef?: string;
  apiBase?: string;
  fetch?: FetchLike;
}

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    readonly route: string
  ) {
    super(`GitHub recusou ${route} (HTTP ${status}).`);
    this.name = 'GitHubError';
  }
}

/** Codifica cada segmento do caminho e mantém as barras: nomes como "hexatriage/ch-1" são válidos na API. */
function codificarCaminho(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

export class GitHubAdapter implements RepositoryPort, PullRequestPort {
  private readonly base: string;
  private readonly fetchImpl: FetchLike;
  private readonly defaultRef: string;

  constructor(private readonly config: GitHubConfig) {
    if (!config.token.trim()) throw new Error('Token do GitHub ausente.');
    this.base = `${config.apiBase ?? 'https://api.github.com'}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
    this.fetchImpl = config.fetch ?? ((url, init) => fetch(url, init));
    this.defaultRef = config.defaultRef ?? 'main';
  }

  private async requisitar<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
    const resposta = await this.fetchImpl(`${this.base}${caminho}`, {
      method: metodo,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${this.config.token}`,
        'x-github-api-version': '2022-11-28',
        ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    if (!resposta.ok) throw new GitHubError(resposta.status, `${metodo} ${caminho.split('?')[0]}`);
    return (await resposta.json()) as T;
  }

  async readFile(path: string): Promise<string> {
    const dados = await this.requisitar<{ content: string; encoding: string }>(
      'GET',
      `/contents/${codificarCaminho(path)}?ref=${encodeURIComponent(this.defaultRef)}`
    );
    if (dados.encoding !== 'base64') throw new Error('Codificação de arquivo não suportada.');
    return Buffer.from(dados.content, 'base64').toString('utf8');
  }

  async createBranch(name: string, baseRef: string): Promise<void> {
    const base = await this.requisitar<{ object: { sha: string } }>('GET', `/git/ref/heads/${codificarCaminho(baseRef)}`);
    await this.requisitar('POST', '/git/refs', { ref: `refs/heads/${name}`, sha: base.object.sha });
  }

  async commitFiles(branch: string, files: FileChange[], message: string): Promise<void> {
    if (files.length === 0) throw new Error('Commit sem arquivos.');
    const ref = await this.requisitar<{ object: { sha: string } }>('GET', `/git/ref/heads/${codificarCaminho(branch)}`);
    const commitAtual = await this.requisitar<{ tree: { sha: string } }>('GET', `/git/commits/${ref.object.sha}`);

    const arvore = [];
    for (const arquivo of files) {
      const blob = await this.requisitar<{ sha: string }>('POST', '/git/blobs', {
        content: arquivo.content,
        encoding: 'utf-8',
      });
      arvore.push({ path: arquivo.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const novaArvore = await this.requisitar<{ sha: string }>('POST', '/git/trees', {
      base_tree: commitAtual.tree.sha,
      tree: arvore,
    });
    const novoCommit = await this.requisitar<{ sha: string }>('POST', '/git/commits', {
      message,
      tree: novaArvore.sha,
      parents: [ref.object.sha],
    });
    await this.requisitar('PATCH', `/git/refs/heads/${codificarCaminho(branch)}`, {
      sha: novoCommit.sha,
      force: false,
    });
  }

  async openPullRequest(draft: PullRequestDraft): Promise<{ url: string }> {
    if (draft.draft !== true) throw new Error('Somente rascunho de PR é permitido.');
    const pr = await this.requisitar<{ html_url: string; draft: boolean }>('POST', '/pulls', {
      title: draft.title,
      head: draft.branch,
      base: draft.baseRef,
      body: draft.body,
      draft: true,
    });
    if (pr.draft !== true) throw new Error('GitHub não criou o PR como rascunho.');
    return { url: pr.html_url };
  }
}
