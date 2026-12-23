// Busca automatizada de missões candidatas no GitHub (leitura): uma única
// requisição sequencial por ciclo — paralelismo dispara HTTP 429; em 429 a
// parada é dura (erro sobe, sem retry no mesmo ciclo). Token, quando houver,
// vem do ambiente do operador e nunca aparece em erro/log.
import type { MissaoCandidata } from '../../core/domain/correlacaoMissao';
import type { BuscaMissoesPort } from '../../core/ports/alertaPort';
import type { FetchLike } from '../github/githubAdapter';

interface ItemBusca {
  number: number;
  title: string;
  state: string;
  labels?: Array<{ name?: string } | string>;
  html_url: string;
  pull_request?: unknown;
}

export class BuscaMissoesGithub implements BuscaMissoesPort {
  constructor(
    private readonly repo: string, // "dono/repo"
    private readonly token: string | undefined = process.env.GITHUB_TOKEN,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
  ) {}

  async buscarCandidatas(termos: string[]): Promise<MissaoCandidata[]> {
    const consulta = `repo:${this.repo} is:issue ${termos.slice(0, 3).join(' ')}`;
    const resposta = await this.fetchImpl(
      `https://api.github.com/search/issues?q=${encodeURIComponent(consulta)}&per_page=30`,
      {
        method: 'GET',
        headers: {
          accept: 'application/vnd.github+json',
          'x-github-api-version': '2022-11-28',
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        },
      },
    );
    if (!resposta.ok) throw new Error(`Busca de missões recusada (HTTP ${resposta.status}); sem retry neste ciclo.`);
    const dados = (await resposta.json()) as { items?: ItemBusca[] };
    return (dados.items ?? [])
      .filter((i) => !i.pull_request)
      .map((i) => ({
        numero: i.number,
        titulo: i.title,
        estado: i.state === 'open' ? ('aberta' as const) : ('fechada' as const),
        rotulos: (i.labels ?? []).map((r) => (typeof r === 'string' ? r : (r.name ?? ''))).filter(Boolean),
        url: i.html_url,
      }));
  }
}
