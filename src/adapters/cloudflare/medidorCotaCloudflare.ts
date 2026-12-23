// Medição da cota diária pela GraphQL Analytics API da Cloudflare (leitura).
// Portado de sistema-aeepet scripts/deploy/cloudflare-quota-usage.mjs:
// mesma consulta (Workers + Pages Functions, de 00:00 UTC até agora) e mesmo
// limite do plano Free. Uma consulta por ciclo, compartilhada entre a fonte
// de alertas e o medidor; erro é parada dura e nunca mostra o token.
import { triarMedicaoDeCota } from '../../core/domain/cotaMedida';
import type { AlertaTriado } from '../../core/domain/alertaEmail';
import type { FonteTriadaPort, MedidorPort } from '../../core/ports/alertaPort';
import type { FetchLike } from '../github/githubAdapter';

export const LIMITE_DIARIO_FREE = 100_000;

const CONSULTA = `query($a:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$a}){
w:workersInvocationsAdaptive(limit:200,filter:{datetime_geq:$s,datetime_leq:$e}){sum{requests} dimensions{scriptName}}
p:pagesFunctionsInvocationsAdaptiveGroups(limit:200,filter:{datetime_geq:$s,datetime_leq:$e}){sum{requests} dimensions{scriptName}}}}}`;

interface LinhaConsumo { sum?: { requests?: number }; dimensions?: { scriptName?: string } }

export function resumirConsumo(conta: { w?: LinhaConsumo[]; p?: LinhaConsumo[] } | undefined) {
  const porScript = new Map<string, number>();
  const somar = (tipo: string, linhas: LinhaConsumo[] = []) => {
    for (const l of linhas) {
      const chave = `${tipo}:${l.dimensions?.scriptName ?? '?'}`;
      porScript.set(chave, (porScript.get(chave) ?? 0) + Number(l.sum?.requests ?? 0));
    }
  };
  somar('worker', conta?.w);
  somar('pages', conta?.p);
  const maiores = [...porScript.entries()]
    .map(([chave, requisicoes]) => ({ chave, requisicoes }))
    .sort((a, b) => b.requisicoes - a.requisicoes);
  return { total: maiores.reduce((t, i) => t + i.requisicoes, 0), maiores };
}

export interface OpcoesMedidorCota { limite?: number; agora?: () => Date }

export class MedidorCotaCloudflare implements FonteTriadaPort, MedidorPort {
  private medicao: Promise<{ total: number; limite: number; medidoEm: string; maiores: Array<{ chave: string; requisicoes: number }> }> | undefined;

  constructor(
    private readonly token: string,
    private readonly accountId: string,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
    private readonly opcoes: OpcoesMedidorCota = {},
  ) {}

  /** Uma consulta por instância (um ciclo); falha fica memorizada, sem retry. */
  private medir_() {
    this.medicao ??= this.consultar();
    return this.medicao;
  }

  private async consultar() {
    const agora = (this.opcoes.agora ?? (() => new Date()))();
    const inicio = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()));
    const resposta = await this.fetchImpl('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: CONSULTA, variables: { a: this.accountId, s: inicio.toISOString(), e: agora.toISOString() } }),
      signal: AbortSignal.timeout(15_000),
    });
    let corpo: { data?: { viewer?: { accounts?: Array<{ w?: LinhaConsumo[]; p?: LinhaConsumo[] }> } }; errors?: Array<{ message?: string }> } = {};
    try { corpo = (await resposta.json()) as typeof corpo; } catch { /* corpo não JSON */ }
    if (!resposta.ok || corpo.errors?.length) {
      const detalhe = (corpo.errors ?? []).map((e) => String(e.message ?? '')).join('; ');
      const seguro = (this.token.length >= 8 ? detalhe.replaceAll(this.token, '***') : detalhe).slice(0, 300);
      throw new Error(`GraphQL da Cloudflare recusou a medição (HTTP ${resposta.status}${seguro ? `, ${seguro}` : ''}); sem retry neste ciclo.`);
    }
    const conta = corpo.data?.viewer?.accounts?.[0];
    // Sem a conta na resposta não há medição: zero aqui seria falso verde.
    if (!conta) throw new Error('GraphQL da Cloudflare: conta não encontrada na resposta; conferir CLOUDFLARE_ACCOUNT_ID e o escopo do token.');
    const { total, maiores } = resumirConsumo(conta);
    return { total, maiores, limite: this.opcoes.limite ?? LIMITE_DIARIO_FREE, medidoEm: agora.toISOString() };
  }

  async buscarAlertas(): Promise<AlertaTriado[]> {
    const alerta = triarMedicaoDeCota(await this.medir_());
    return alerta ? [alerta] : [];
  }

  async medir(): Promise<string> {
    const m = await this.medir_();
    const n = (x: number) => Math.round(x).toLocaleString('pt-BR');
    const topo = m.maiores.slice(0, 3).map((i) => `${i.chave}: ${n(i.requisicoes)}`).join(', ');
    return `${n(m.total)} de ${n(m.limite)} (${((m.total / m.limite) * 100).toFixed(1)}%) desde 00:00 UTC (API)` + (topo ? `; maiores: ${topo}` : '');
  }
}
