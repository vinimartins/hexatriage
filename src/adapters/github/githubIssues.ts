// Issues do GitHub como fila de chamados. Lê a fila e, só quando o operador manda, mantém um único
// comentário de dossiê por issue. Não altera rótulos, título, corpo nem estado de nenhuma issue.

import type { ChamadoItil, ComentarioItil, PullRequestAberto } from '../../core/domain/classificacaoItil';
import type { CentralDeChamadosPort } from '../../core/ports/itilPorts';
import { GitHubError, type FetchLike } from './githubAdapter';

export const MARCADOR_DO_DOSSIE = '<!-- hexatriage:dossie-itil -->';
const POR_PAGINA = 100;
const MAX_PAGINAS = 20;
const LIMITE_DO_COMENTARIO = 65_000;

interface IssueDaApi {
  number: number;
  title: string;
  body: string | null;
  labels: Array<{ name?: string } | string>;
  created_at: string;
  html_url: string;
  pull_request?: unknown;
  draft?: boolean;
}

interface ComentarioDaApi {
  id: number;
  body?: string | null;
  html_url: string;
  created_at: string;
  author_association?: string;
  user: { login: string } | null;
}

const EQUIPE = ['OWNER', 'MEMBER', 'COLLABORATOR'];

export class GitHubIssues implements CentralDeChamadosPort {
  private readonly base: string;
  private lista?: Promise<IssueDaApi[]>;

  constructor(
    owner: string,
    repo: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init)
  ) {
    if (!token.trim()) throw new Error('Token do GitHub ausente.');
    this.base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  }

  private async requisitar<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
    const resposta = await this.fetchImpl(`https://api.github.com${caminho}`, {
      method: metodo,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${this.token}`,
        'x-github-api-version': '2022-11-28',
        ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    if (!resposta.ok) throw new GitHubError(resposta.status, `${metodo} ${caminho.split('?')[0]}`);
    return (await resposta.json()) as T;
  }

  private async paginas<T>(caminho: string): Promise<T[]> {
    const todos: T[] = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina += 1) {
      const separador = caminho.includes('?') ? '&' : '?';
      const itens = await this.requisitar<T[]>('GET', `${caminho}${separador}per_page=${POR_PAGINA}&page=${pagina}`);
      todos.push(...itens);
      if (itens.length < POR_PAGINA) return todos;
    }
    // Lista cortada passaria por lista completa: melhor falhar do que triar uma fila parcial.
    throw new Error(`Mais de ${MAX_PAGINAS * POR_PAGINA} registros em ${caminho.split('?')[0]}.`);
  }

  /** A API devolve issues e pull requests na mesma lista: uma leitura serve aos dois. */
  private abertosDaApi(): Promise<IssueDaApi[]> {
    this.lista ??= this.paginas<IssueDaApi>(`${this.base}/issues?state=open`);
    return this.lista;
  }

  async pullRequestsAbertos(): Promise<PullRequestAberto[]> {
    return (await this.abertosDaApi())
      .filter((i) => i.pull_request)
      .map((i) => ({ numero: i.number, titulo: i.title, corpo: i.body ?? '', rascunho: i.draft === true }));
  }

  async abertos(): Promise<ChamadoItil[]> {
    const issues = await this.abertosDaApi();
    return issues
      .filter((i) => !i.pull_request)
      .map((i) => ({
        numero: i.number,
        titulo: i.title,
        corpo: i.body ?? '',
        rotulos: i.labels.map((r) => (typeof r === 'string' ? r : (r.name ?? ''))).filter(Boolean),
        criadoEm: i.created_at,
        url: i.html_url,
      }));
  }

  async comentarios(numero: number): Promise<ComentarioItil[]> {
    const comentarios = await this.paginas<ComentarioDaApi>(`${this.base}/issues/${numero}/comments`);
    return comentarios
      .filter((c) => c.body?.trim() && !c.body.startsWith(MARCADOR_DO_DOSSIE))
      .map((c) => ({ criadoEm: c.created_at, corpo: c.body ?? '', daEquipe: EQUIPE.includes(c.author_association ?? '') }));
  }

  /** Cria o comentário do dossiê ou atualiza o que esta mesma conta já publicou. */
  async publicarDossie(numero: number, markdown: string): Promise<{ url: string; atualizado: boolean }> {
    const corpo = `${MARCADOR_DO_DOSSIE}\n${markdown}`;
    if (corpo.length > LIMITE_DO_COMENTARIO) throw new Error('Dossiê maior que o limite de um comentário do GitHub.');
    const eu = await this.requisitar<{ login: string }>('GET', '/user');
    const comentarios = await this.paginas<ComentarioDaApi>(`${this.base}/issues/${numero}/comments`);
    const anterior = comentarios.find((c) => c.user?.login === eu.login && c.body?.startsWith(MARCADOR_DO_DOSSIE));
    const salvo = anterior
      ? await this.requisitar<ComentarioDaApi>('PATCH', `${this.base}/issues/comments/${anterior.id}`, { body: corpo })
      : await this.requisitar<ComentarioDaApi>('POST', `${this.base}/issues/${numero}/comments`, { body: corpo });
    return { url: salvo.html_url, atualizado: anterior !== undefined };
  }
}
