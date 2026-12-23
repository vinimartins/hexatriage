// Alerta de cota diária de Workers a partir da MEDIÇÃO pela API da
// Cloudflare (domínio puro). Diferente do e-mail, a fonte é autenticada
// pelo token da API (nada a forjar) e avisa antes do teto: 75% e 90%.
// Mesma chave de dedupe do alerta por e-mail (limiar + dia UTC), então
// e-mail e medição do mesmo limiar no mesmo dia viram um alerta só.
import { acoesDaCotaWorkers, type AlertaTriado, type Severidade } from './alertaEmail';

export interface MedicaoCota {
  /** Requisições de Workers + Pages Functions desde 00:00 UTC. */
  total: number;
  limite: number;
  /** ISO 8601 do instante da medição. */
  medidoEm: string;
  maiores: Array<{ chave: string; requisicoes: number }>;
}

const numero = (n: number) => Math.round(n).toLocaleString('pt-BR');

export function triarMedicaoDeCota(m: MedicaoCota): AlertaTriado | undefined {
  if (!Number.isFinite(m.total) || !Number.isFinite(m.limite) || m.limite <= 0) return undefined;
  const instante = Date.parse(m.medidoEm);
  if (Number.isNaN(instante)) return undefined;
  const pct = (m.total / m.limite) * 100;
  if (pct < 75) return undefined;

  const excedido = pct >= 100;
  const severidade: Severidade = pct >= 90 ? 'critico' : 'aviso';
  const limiar = excedido ? 'excedido' : pct >= 90 ? '90%' : '75%';
  const dia = new Date(instante).toISOString().slice(0, 10); // a cota renova às 00:00 UTC
  const maior = m.maiores[0];
  const consumo = `Medição pela API: ${numero(m.total)} de ${numero(m.limite)} requisições hoje (UTC), ${pct.toFixed(1)}%.` +
    (maior ? ` Maior consumidor: ${maior.chave} (${numero(maior.requisicoes)}).` : '');

  return {
    chaveDedupe: `cloudflare:workers-cota-diaria:${limiar}:${dia}`,
    servico: 'cloudflare-workers',
    metrica: 'cota-diaria-requisicoes',
    severidade,
    percentualDoLimite: excedido ? 100 : Math.floor(pct),
    limiteDiario: m.limite,
    acoes: acoesDaCotaWorkers(excedido),
    resumo: `${consumo} ` + (excedido
      ? 'Cota excedida: Workers podem falhar até o reset. Não sondar em rajada e subir contingência fora da cota.'
      : 'Identificar o maior consumidor e preparar a contingência antes do teto.'),
    // Fonte autenticada (token da API), não um remetente de e-mail.
    remetenteVerificado: true,
  };
}
