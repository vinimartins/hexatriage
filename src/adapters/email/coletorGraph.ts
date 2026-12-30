// Coletor próprio pelo Microsoft Graph (leitura): busca as mensagens da
// janela pedindo os cabeçalhos (internetMessageHeaders só vêm com $select),
// para a triagem verificar o remetente pelo Authentication-Results. Mesmo
// filtro e redação do coletor do conector Outlook. Parada dura em 429/erro,
// teto de páginas por ciclo e token só enviado a graph.microsoft.com.
import type { EmailDeAlerta } from '../../core/ports/alertaPort';
import type { FetchLike } from '../github/githubAdapter';
import { extrairDeMensagens, type MensagemOutlook } from './coletorOutlook';

const GRAPH = 'https://graph.microsoft.com/';
const CAMPOS = 'from,subject,bodyPreview,receivedDateTime,internetMessageHeaders';

interface MensagemGraph {
  from?: { emailAddress?: { name?: string; address?: string } };
  subject?: string;
  bodyPreview?: string;
  receivedDateTime?: string;
  internetMessageHeaders?: Array<{ name?: unknown; value?: unknown }>;
}

export function mensagemGraphParaOutlook(m: MensagemGraph): MensagemOutlook {
  const endereco = m.from?.emailAddress?.address;
  return {
    from: endereco,
    subject: m.subject,
    preview: m.bodyPreview,
    message_received_at: { utc: m.receivedDateTime },
    internetMessageHeaders: m.internetMessageHeaders,
  };
}

export interface OpcoesColetorGraph {
  /** Teto de páginas (50 mensagens cada) por ciclo: orçamento de requisições. */
  maxPaginas?: number;
  agora?: () => Date;
}

export class ColetorGraph {
  constructor(
    private readonly obterToken: () => Promise<string>,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
    private readonly opcoes: OpcoesColetorGraph = {},
  ) {}

  async coletar(desdeHoras = 48): Promise<EmailDeAlerta[]> {
    const agora = (this.opcoes.agora ?? (() => new Date()))();
    const desde = new Date(agora.getTime() - desdeHoras * 3_600_000).toISOString();
    const parametros = new URLSearchParams({
      $select: CAMPOS,
      $filter: `receivedDateTime ge ${desde}`,
      $orderby: 'receivedDateTime desc',
      $top: '50',
    });
    let url: string | undefined = `${GRAPH}v1.0/me/messages?${parametros.toString()}`;
    const token = await this.obterToken();
    const mensagens: MensagemGraph[] = [];
    for (let pagina = 0; url && pagina < (this.opcoes.maxPaginas ?? 3); pagina++) {
      if (!url.startsWith(GRAPH)) throw new Error('nextLink fora do Graph: o token não sai de graph.microsoft.com.');
      const resposta = await this.fetchImpl(url, {
        method: 'GET',
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      });
      if (!resposta.ok) {
        let codigo = 'sem_codigo';
        try {
          const corpo = (await resposta.json()) as { error?: { code?: unknown } };
          if (typeof corpo.error?.code === 'string') codigo = corpo.error.code.replace(/[^a-z_]/gi, '').slice(0, 60);
        } catch { /* corpo não JSON */ }
        throw new Error(`Graph recusou a leitura (HTTP ${resposta.status}, ${codigo}); sem retry neste ciclo.`);
      }
      const dados = (await resposta.json()) as { value?: MensagemGraph[]; '@odata.nextLink'?: string };
      mensagens.push(...(dados.value ?? []));
      url = dados['@odata.nextLink'];
    }
    return extrairDeMensagens(mensagens.map(mensagemGraphParaOutlook));
  }
}
