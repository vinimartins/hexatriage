// Leitura da inbox do Worker (D1) pela API da Cloudflare, para o pipeline local.
// Só leitura: há uma única consulta, fixa e com parâmetros. Use um token próprio
// com a permissão "D1 Read"; assim a Cloudflare também recusa qualquer escrita.
import { rowToIncident, type IncidentRow } from '../../engine/d1IncidentStore';
import type { NormalizedIncident } from '../../engine/sentryWebhook';
import type { FetchLike } from '../github/githubAdapter';

const CONSULTA = `SELECT rowid AS cursor, source_event_id, issue_id, title, level, occurred_at, release, project_id, stack_frames
FROM incidents WHERE rowid > ? ORDER BY rowid LIMIT ?`;
const MAXIMO_DE_INCIDENTES = 100_000;

type Linha = IncidentRow & { cursor: number };
interface CorpoD1 {
  success?: boolean;
  errors?: Array<{ message?: unknown }>;
  result?: Array<{ success?: boolean; results?: Linha[] }>;
}

export class LeitorIncidentesD1 {
  constructor(
    private readonly token: string,
    private readonly accountId: string,
    private readonly databaseId: string,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
    private readonly porPagina = 500,
  ) {}

  /** Todos os incidentes, na ordem de chegada. */
  async ler(): Promise<NormalizedIncident[]> {
    const incidentes: NormalizedIncident[] = [];
    let cursor = 0;
    for (;;) {
      const linhas = await this.pagina(cursor);
      incidentes.push(...linhas.map(rowToIncident));
      if (incidentes.length > MAXIMO_DE_INCIDENTES) throw new Error(`O D1 excede ${MAXIMO_DE_INCIDENTES} incidentes.`);
      if (linhas.length < this.porPagina) return incidentes;
      const ultimo = linhas[linhas.length - 1].cursor;
      if (!Number.isSafeInteger(ultimo) || ultimo <= cursor) throw new Error('D1: o cursor da leitura não avançou.');
      cursor = ultimo;
    }
  }

  private async pagina(cursor: number): Promise<Linha[]> {
    const resposta = await this.fetchImpl(
      `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/d1/database/${this.databaseId}/query`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: CONSULTA, params: [cursor, this.porPagina] }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    let corpo: CorpoD1 = {};
    try { corpo = (await resposta.json()) as CorpoD1; } catch { /* corpo não JSON */ }
    if (!resposta.ok || corpo.success !== true) {
      const detalhe = (corpo.errors ?? []).map((e) => String(e.message ?? '')).join('; ')
        .split(this.token).join('***').slice(0, 200);
      throw new Error(`A Cloudflare recusou a leitura do D1 (HTTP ${resposta.status}${detalhe ? `, ${detalhe}` : ''}).`);
    }
    const linhas = corpo.result?.[0]?.results;
    // Sem a lista não houve leitura: tratar como vazio esconderia incidentes.
    if (!Array.isArray(linhas)) throw new Error('D1: resposta inesperada, sem a lista de incidentes.');
    return linhas;
  }
}
