// Triagem de alertas recebidos por e-mail (domínio puro, sem I/O).
// Primeira fatia: cota diária de Workers/Pages Functions da Cloudflare.
// O alerta vira ação nomeada; nenhum link do e-mail é seguido e nenhuma
// sonda é disparada — medir é por API, com orçamento de requisições.

export interface EmailDeAlerta {
  remetente: string;
  assunto: string;
  corpoTexto: string;
  recebidoEm: string; // ISO 8601
  /**
   * Cabeçalho Authentication-Results (SPF/DKIM/DMARC) do servidor que
   * recebeu, quando o conector o entrega. O From sozinho pode ser forjado.
   */
  autenticacao?: string;
}

export type Severidade = 'info' | 'aviso' | 'critico';

export interface AlertaTriado {
  /** Chave de dedupe: mesmo serviço+métrica+limiar na mesma janela = um só. */
  chaveDedupe: string;
  servico: string;
  metrica: string;
  severidade: Severidade;
  /** Percentual do limite citado no alerta, quando houver. */
  percentualDoLimite?: number;
  limiteDiario?: number;
  acoes: string[];
  resumo: string;
  /** true só com DKIM ou DMARC aprovados no Authentication-Results. */
  remetenteVerificado: boolean;
}

const REMETENTE_CLOUDFLARE = /@(?:notify\.)?cloudflare\.com$/i;

/** Único critério de remetente confiável (domínio); adaptadores reusam. */
export function remetenteCloudflare(remetente: string): boolean {
  const endereco = remetente.match(/<([^>]+)>/)?.[1] ?? remetente;
  return REMETENTE_CLOUDFLARE.test(endereco.trim());
}

export type ResultadoAutenticacao = 'aprovada' | 'reprovada' | 'ausente';

/**
 * Lê o Authentication-Results: qualquer spf/dkim/dmarc reprovado
 * (fail/softfail/permerror) reprova; DKIM ou DMARC `pass` aprova; o resto
 * (sem cabeçalho, só SPF, `none`) fica ausente — sem prova do remetente.
 */
export function autenticacaoDoRemetente(cabecalho: string | undefined): ResultadoAutenticacao {
  if (!cabecalho?.trim()) return 'ausente';
  const texto = cabecalho.toLowerCase();
  if (/\b(?:spf|dkim|dmarc)\s*=\s*(?:fail|softfail|permerror)\b/.test(texto)) return 'reprovada';
  if (/\b(?:dkim|dmarc)\s*=\s*pass\b/.test(texto)) return 'aprovada';
  return 'ausente';
}

function percentual(texto: string): number | undefined {
  const m = texto.match(/(\d{1,3})\s*%/);
  if (!m) return undefined;
  const valor = Number(m[1]);
  return valor >= 0 && valor <= 1000 ? valor : undefined;
}

function limite(texto: string): number | undefined {
  const m = texto.match(/limite di[aá]rio de ([\d.,]+)\s*(mil)?/i);
  if (!m) return undefined;
  const base = Number(m[1].replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(base)) return undefined;
  return m[2] ? base * 1000 : base;
}

/** Ações da cota diária de Workers — as mesmas para e-mail e medição por API. */
export function acoesDaCotaWorkers(excedido: boolean): string[] {
  return excedido
    ? ['medir-invocacoes-por-api', 'nao-sondar-em-rajada', 'subir-contingencia-fora-da-cota', 'aguardar-reset-e-remedir']
    : ['medir-invocacoes-por-api', 'nao-sondar-em-rajada', 'identificar-maior-consumidor', 'preparar-contingencia'];
}

/** Classifica um e-mail; `undefined` quando não é alerta conhecido. */
export function triarEmailDeAlerta(email: EmailDeAlerta): AlertaTriado | undefined {
  const texto = `${email.assunto}\n${email.corpoTexto}`;
  const ehCloudflare = remetenteCloudflare(email.remetente);
  const ehCotaWorkers = /workers|pages functions/i.test(texto) && /limite|quota|cota/i.test(texto);
  if (!ehCloudflare || !ehCotaWorkers) return undefined;
  const autenticacao = autenticacaoDoRemetente(email.autenticacao);
  if (autenticacao === 'reprovada') return undefined; // From forjado: descarta
  const remetenteVerificado = autenticacao === 'aprovada';
  const aviso = remetenteVerificado ? '' : ' Remetente não verificado (sem DKIM/DMARC): confirmar no painel antes de agir.';

  const pct = percentual(texto);
  const excedido = /excedido|exceeded|atingiu o limite|reached.*limit/i.test(texto) || (pct !== undefined && pct >= 100);
  const severidade: Severidade = excedido ? 'critico' : pct !== undefined && pct >= 90 ? 'critico' : pct !== undefined && pct >= 75 ? 'aviso' : 'info';
  const limiar = excedido ? 'excedido' : pct !== undefined ? `${pct}%` : 'sem-percentual';
  const dia = email.recebidoEm.slice(0, 10);

  const acoes = acoesDaCotaWorkers(excedido);

  return {
    chaveDedupe: `cloudflare:workers-cota-diaria:${limiar}:${dia}`,
    servico: 'cloudflare-workers',
    metrica: 'cota-diaria-requisicoes',
    severidade,
    percentualDoLimite: excedido ? 100 : pct,
    limiteDiario: limite(texto),
    acoes,
    resumo: (excedido
      ? 'Cota diária de Workers excedida: Workers podem falhar até o reset. Medir por API, não sondar em rajada e subir contingência fora da cota.'
      : `Cota diária de Workers em ${pct ?? '?'}%: medir por API e identificar o maior consumidor antes do teto.`) + aviso,
    remetenteVerificado,
  };
}

/** Dedupe preservando o alerta mais severo de cada chave. */
export function deduplicarAlertas(alertas: AlertaTriado[]): AlertaTriado[] {
  const peso: Record<Severidade, number> = { info: 0, aviso: 1, critico: 2 };
  const porChave = new Map<string, AlertaTriado>();
  for (const alerta of alertas) {
    const atual = porChave.get(alerta.chaveDedupe);
    if (!atual || peso[alerta.severidade] > peso[atual.severidade]) porChave.set(alerta.chaveDedupe, alerta);
  }
  return [...porChave.values()];
}

export function triarCaixa(emails: EmailDeAlerta[]): AlertaTriado[] {
  return deduplicarAlertas(
    emails.map(triarEmailDeAlerta).filter((a): a is AlertaTriado => a !== undefined),
  );
}
