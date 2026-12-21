// Adaptador GitHub (REST) para RepositoryPort e PullRequestPort. Não existe rota de merge aqui.
// - Só abre rascunho: o corpo enviado tem draft: true, e a resposta é conferida.
// - Token vem da configuração (ambiente do operador). Nunca aparece em erro nem em log.
// - fetch é injetado: os testes usam um dublê, sem rede.

import { patchIdentity } from '../../core/domain/patchIdentity';
import type { FileChange, PullRequestDraft, PullRequestPort, RepositoryPort } from '../../core/ports/triagePorts';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface GitHubConfig {
  owner: string;
  repo: string;
  token: string;
  defaultRef?: string;
  pinnedSha?: string;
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

const TAMANHO_MAXIMO_ARQUIVO = 1_000_000;

/**
 * Defesa em profundidade: o caminho chega da fila ou do patch, mas o adaptador
 * não confia nisso. Sem `..`, sem barra inicial e sem segmento vazio o URL da
 * API não pode ser normalizado para outro endpoint.
 */
export function caminhoDeRepositorioSeguro(path: string): boolean {
  if (path.length === 0 || path.length > 1024) return false;
  if (path.startsWith('/') || /[\\:\x00-\x1f\x7f]/.test(path)) return false;
  return path.split('/').every((parte) => parte.length > 0 && parte !== '.' && parte !== '..' && parte.toLowerCase() !== '.git');
}

/** Ref válida pela regra do Git: sem espaços, `..`, `~^:?*[\\`, barra dupla ou sufixo `.lock`. */
export function refSegura(ref: string): boolean {
  if (ref.length === 0 || ref.length > 255) return false;
  if (/[\s~^:?*[\\]/.test(ref)) return false;
  if (ref.includes('..') || ref.includes('//')) return false;
  if (ref.startsWith('/') || ref.endsWith('/') || ref.startsWith('.') || ref.endsWith('.')) return false;
  return !ref.endsWith('.lock');
}

export class GitHubAdapter implements RepositoryPort, PullRequestPort {
  private readonly base: string;
  private readonly fetchImpl: FetchLike;
  private readonly defaultRef: string;
  private readonly published = new Map<string,{sha:string,patchSha256:string}>();

  constructor(private readonly config: GitHubConfig) {
    if (!config.token.trim()) throw new Error('Token do GitHub ausente.');
    this.base = `${config.apiBase ?? 'https://api.github.com'}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
    this.fetchImpl = config.fetch ?? ((url, init) => fetch(url, init));
    this.defaultRef = config.defaultRef ?? 'main';
    if (config.pinnedSha && !/^[0-9a-f]{40}$/.test(config.pinnedSha)) throw new Error('SHA fixado inválido.');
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

  async resolveBase(ref = this.defaultRef): Promise<string> {
    if (!refSegura(ref)) throw new Error('Referência base inválida.');
    const result = await this.requisitar<{object:{sha:string}}>('GET', `/git/ref/heads/${codificarCaminho(ref)}`);
    if (!/^[0-9a-f]{40}$/.test(result.object?.sha)) throw new Error('SHA base inválido.');
    return result.object.sha;
  }
  private async assertBase(ref = this.defaultRef): Promise<void> {
    if (this.config.pinnedSha && (ref !== this.defaultRef || await this.resolveBase(ref) !== this.config.pinnedSha)) throw new Error('Base mudou; revalidar antes de escrever.');
  }
  private assertBranch(branch: string): void {
    if (this.config.pinnedSha && (!branch.startsWith('hexatriage/') || branch === this.defaultRef)) throw new Error('Branch não autorizada para snapshot.');
  }

  async readFile(path: string): Promise<string> {
    if (!caminhoDeRepositorioSeguro(path)) throw new Error('Caminho de repositório inseguro recusado.');
    const dados = await this.requisitar<{ content: string; encoding: string }>(
      'GET',
      `/contents/${codificarCaminho(path)}?ref=${encodeURIComponent(this.config.pinnedSha ?? this.defaultRef)}`
    );
    if (dados.encoding !== 'base64') throw new Error('Codificação de arquivo não suportada.');
    const bytes = Buffer.from(dados.content, 'base64');
    if (bytes.length > TAMANHO_MAXIMO_ARQUIVO) {
      throw new Error('Arquivo do repositório excede o limite de 1 MB.');
    }
    return bytes.toString('utf8');
  }

  async createBranch(name: string, baseRef: string): Promise<void> {
    if (!refSegura(name) || !refSegura(baseRef)) throw new Error('Nome de referência inseguro recusado.');
    this.assertBranch(name);
    if (this.config.pinnedSha) {
      await this.assertBase(baseRef);
      try { await this.requisitar('POST','/git/refs',{ref:`refs/heads/${name}`,sha:this.config.pinnedSha}); }
      catch (error) {
        if (!(error instanceof GitHubError) || error.status !== 422) throw error;
        // A branch já existe: commitFiles verificará a identidade, sem force.
        await this.requisitar('GET',`/git/ref/heads/${codificarCaminho(name)}`);
      }
      return;
    }
    const base = await this.requisitar<{ object: { sha: string } }>('GET', `/git/ref/heads/${codificarCaminho(baseRef)}`);
    await this.requisitar('POST', '/git/refs', { ref: `refs/heads/${name}`, sha: base.object.sha });
  }

  async commitFiles(branch: string, files: FileChange[], message: string): Promise<void> {
    if (files.length === 0) throw new Error('Commit sem arquivos.');
    if (!refSegura(branch)) throw new Error('Nome de referência inseguro recusado.');
    for (const arquivo of files) {
      if (!caminhoDeRepositorioSeguro(arquivo.path)) {
        throw new Error(`Caminho inseguro recusado no commit: ${arquivo.path}`);
      }
    }
    this.assertBranch(branch);
    if (this.config.pinnedSha) {
      await this.commitPinned(branch,files,message);
      return;
    }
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

  private async commitPinned(branch: string, files: FileChange[], message: string): Promise<void> {
    const base = this.config.pinnedSha!;
    const patchSha256 = patchIdentity(files);
    if (!branch.endsWith('-' + base.slice(0,12) + '-' + patchSha256.slice(0,16))) throw new Error('Branch não corresponde ao patch validado.');
    await this.assertBase();
    const refPath = `/git/ref/heads/${codificarCaminho(branch)}`;
    const current = (await this.requisitar<{object:{sha:string}}>('GET',refPath)).object.sha;
    const parent = await this.requisitar<{tree:{sha:string}}>('GET',`/git/commits/${base}`);
    const listing = await this.requisitar<{truncated?:boolean,tree:Array<{path:string,mode:string,type:string}>}>('GET',`/git/trees/${parent.tree.sha}?recursive=1`);
    if (listing.truncated) throw new Error('Árvore base incompleta.');
    const entries = [];
    for (const file of files) {
      const old = listing.tree.find(e=>e.path===file.path);
      if (!old || old.type!=='blob' || !['100644','100755'].includes(old.mode)) throw new Error('Patch fora dos arquivos regulares da base.');
      const blob = await this.requisitar<{sha:string}>('POST','/git/blobs',{content:file.content,encoding:'utf-8'});
      entries.push({path:file.path,mode:old.mode,type:'blob',sha:blob.sha});
    }
    const tree = await this.requisitar<{sha:string}>('POST','/git/trees',{base_tree:parent.tree.sha,tree:entries});
    if (current !== base) {
      const existing = await this.requisitar<{tree:{sha:string},parents:Array<{sha:string}>}>('GET',`/git/commits/${current}`);
      if (existing.tree.sha!==tree.sha || existing.parents.length!==1 || existing.parents[0].sha!==base) throw new Error('Branch existente diverge; revisão humana necessária.');
      this.published.set(branch,{sha:current,patchSha256});
      return;
    }
    const commit = await this.requisitar<{sha:string}>('POST','/git/commits',{message,tree:tree.sha,parents:[base]});
    await this.assertBase();
    if ((await this.requisitar<{object:{sha:string}}>('GET',refPath)).object.sha!==base) throw new Error('Branch mudou antes da escrita.');
    await this.requisitar('PATCH',`/git/refs/heads/${codificarCaminho(branch)}`,{sha:commit.sha,force:false});
    this.published.set(branch,{sha:commit.sha,patchSha256});
  }

  async openPullRequest(draft: PullRequestDraft): Promise<{ url: string }> {
    if (draft.draft !== true) throw new Error('Somente rascunho de PR é permitido.');
    if (!refSegura(draft.branch) || !refSegura(draft.baseRef)) {
      throw new Error('Referência insegura recusada antes de abrir o PR.');
    }
    this.assertBranch(draft.branch);
    const published = this.published.get(draft.branch);
    if (this.config.pinnedSha) {
      if (!published || !draft.evidence || draft.evidence.baseSha!==this.config.pinnedSha || draft.evidence.patchSha256!==published.patchSha256 ||
          !draft.evidence.checks.length || draft.evidence.checks.some(c=>c.exitCode!==0||c.timedOut)) throw new Error('Evidência não corresponde ao commit.');
      await this.assertBase(draft.baseRef);
      const head = (await this.requisitar<{object:{sha:string}}>('GET',`/git/ref/heads/${codificarCaminho(draft.branch)}`)).object.sha;
      if (head!==published.sha) throw new Error('Branch mudou após validação.');
      const existing = await this.requisitar<Array<{html_url:string,draft:boolean,state:string,head:{sha:string},base:{sha:string}}>>('GET',`/pulls?state=all&head=${encodeURIComponent(this.config.owner+':'+draft.branch)}&base=${encodeURIComponent(draft.baseRef)}`);
      if (existing.length) {
        const p = existing.length===1 ? existing[0] : undefined;
        if (!p || !p.draft || p.state!=='open' || p.head.sha!==head || p.base.sha!==this.config.pinnedSha) throw new Error('PR existente exige revisão humana.');
        return {url:p.html_url};
      }
    }
    const pr = await this.requisitar<{ html_url: string; draft: boolean; head?:{sha:string}; base?:{sha:string} }>('POST', '/pulls', {
      title: draft.title,
      head: draft.branch,
      base: draft.baseRef,
      body: draft.body,
      draft: true,
    });
    if (pr.draft !== true) throw new Error('GitHub não criou o PR como rascunho.');
    if (this.config.pinnedSha && (pr.head?.sha!==published?.sha || pr.base?.sha!==this.config.pinnedSha)) throw new Error('Referência do PR divergiu; rascunho exige revisão humana.');
    return { url: pr.html_url };
  }
}
