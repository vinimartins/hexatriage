// Correlação alerta ↔ missão/issue antiga + veredito de problema.
// Domínio puro: recebe candidatas já buscadas (porta) e decide pertinência
// por termos do serviço/métrica — anti-duplicação: se já existe missão
// aberta pertinente, reativa/comenta nela em vez de abrir outra.
import type { AlertaTriado } from './alertaEmail';

export interface MissaoCandidata {
  numero: number;
  titulo: string;
  estado: 'aberta' | 'fechada';
  rotulos: string[];
  url: string;
}

export interface Correlacao {
  missao: MissaoCandidata;
  /** 0..1, por termos casados. */
  confianca: number;
  termosCasados: string[];
}

const TERMOS: Record<string, string[]> = {
  'cloudflare-workers': ['cloudflare', 'workers', 'cota', 'quota', '1027', 'limite', 'pages functions', 'gateway'],
};

export function termosDoServico(servico: string): string[] {
  return TERMOS[servico] ?? [servico];
}

export function correlacionar(alerta: AlertaTriado, candidatas: MissaoCandidata[]): Correlacao[] {
  const termos = termosDoServico(alerta.servico);
  return candidatas
    .map((missao) => {
      const texto = `${missao.titulo} ${missao.rotulos.join(' ')}`.toLowerCase();
      const termosCasados = termos.filter((t) => texto.includes(t));
      return { missao, confianca: termosCasados.length / termos.length, termosCasados };
    })
    .filter((c) => c.termosCasados.length >= 2)
    .sort((a, b) => b.confianca - a.confianca || a.missao.numero - b.missao.numero);
}

export interface Veredito {
  /** Há problema de verdade ou é ruído/aviso sem ação? */
  problema: boolean;
  evidencia: string[];
  /** Missão aberta pertinente para reativar, se houver. */
  missaoExistente?: Correlacao;
  /** Pertinente conectar no SMITH para solução? */
  conectarSmith: boolean;
  /** 'reativar-existente' | 'abrir-nova' | 'nao-conectar' */
  rotaSmith: 'reativar-existente' | 'abrir-nova' | 'nao-conectar';
  motivo: string;
}

export function avaliar(alerta: AlertaTriado, candidatas: MissaoCandidata[]): Veredito {
  const correlacoes = correlacionar(alerta, candidatas);
  const aberta = correlacoes.find((c) => c.missao.estado === 'aberta');
  const problema = alerta.severidade !== 'info';
  const evidencia = [
    `severidade ${alerta.severidade}${alerta.percentualDoLimite !== undefined ? ` (${alerta.percentualDoLimite}% do limite)` : ''}`,
    alerta.resumo,
    ...correlacoes.slice(0, 3).map(
      (c) => `#${c.missao.numero} ${c.missao.estado}: "${c.missao.titulo}" (termos: ${c.termosCasados.join(', ')})`,
    ),
  ];
  if (!problema) {
    return { problema, evidencia, missaoExistente: aberta, conectarSmith: false, rotaSmith: 'nao-conectar', motivo: 'sem problema acionável: só registrar e medir' };
  }
  if (aberta) {
    return {
      problema, evidencia, missaoExistente: aberta, conectarSmith: true, rotaSmith: 'reativar-existente',
      motivo: `problema real já tem missão aberta pertinente (#${aberta.missao.numero}): reativar/comentar nela, não duplicar`,
    };
  }
  return {
    problema, evidencia, conectarSmith: true, rotaSmith: 'abrir-nova',
    motivo: 'problema real sem missão aberta pertinente: abrir missão nova no SMITH (escrita com aprovação)',
  };
}
