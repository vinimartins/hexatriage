// Triagem de alertas recebidos por e-mail (domínio puro, sem I/O).
// Primeira fatia: cota diária de Workers/Pages Functions da Cloudflare.
// O alerta vira ação nomeada; nenhum link do e-mail é seguido e nenhuma
// sonda é disparada — medir é por API, com orçamento de requisições.

export interface EmailDeAlerta {
  remetente: string;
  assunto: string;
  corpoTexto: string;
  recebidoEm: string; // ISO 8601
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
}

const REMETENTE_CLOUDFLARE = /@(?:notify\.)?cloudflare\.com$/i;

/** Único critério de remetente confiável (domínio); adaptadores reusam. */
export function remetenteCloudflare(remetente: string): boolean {
  const endereco = remetente.match(/<([^>]+)>/)?.[1] ?? remetente;
  return REMETENTE_CLOUDFLARE.test(endereco.trim());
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

/** Classifica um e-mail; `undefined` quando não é alerta conhecido. */
export function triarEmailDeAlerta(email: EmailDeAlerta): AlertaTriado | undefined {
  const texto = `${email.assunto}\n${email.corpoTexto}`;
  const ehCloudflare = remetenteCloudflare(email.remetente);
  const ehCotaWorkers = /workers|pages functions/i.test(texto) && /limite|quota|cota/i.test(texto);
  if (!ehCloudflare || !ehCotaWorkers) return undefined;

  const pct = percentual(texto);
  const excedido = /excedido|exceeded|atingiu o limite|reached.*limit/i.test(texto) || (pct !== undefined && pct >= 100);
  const severidade: Severidade = excedido ? 'critico' : pct !== undefined && pct >= 90 ? 'critico' : pct !== undefined && pct >= 75 ? 'aviso' : 'info';
  const limiar = excedido ? 'excedido' : pct !== undefined ? `${pct}%` : 'sem-percentual';
  const dia = email.recebidoEm.slice(0, 10);

  const acoes = excedido
    ? [
        'medir-invocacoes-por-api',
        'nao-sondar-em-rajada',
        'subir-contingencia-fora-da-cota',
        'aguardar-reset-e-remedir',
      ]
    : [
        'medir-invocacoes-por-api',
        'nao-sondar-em-rajada',
        'identificar-maior-consumidor',
        'preparar-contingencia',
      ];

  return {
    chaveDedupe: `cloudflare:workers-cota-diaria:${limiar}:${dia}`,
    servico: 'cloudflare-workers',
    metrica: 'cota-diaria-requisicoes',
    severidade,
    percentualDoLimite: excedido ? 100 : pct,
    limiteDiario: limite(texto),
    acoes,
    resumo: excedido
      ? 'Cota diária de Workers excedida: Workers podem falhar até o reset. Medir por API, não sondar em rajada e subir contingência fora da cota.'
      : `Cota diária de Workers em ${pct ?? '?'}%: medir por API e identificar o maior consumidor antes do teto.`,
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
