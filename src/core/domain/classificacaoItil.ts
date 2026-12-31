// Vocabulário e regras ITIL da triagem: prática, matriz impacto × urgência, metas e vínculos.
// Domínio puro. A prioridade sai sempre da matriz: nem o modelo nem o texto do chamado a definem.

import type { TicketPriority } from './triageClassification';

export const PRATICAS = ['incidente', 'problema', 'mudanca', 'requisicao'] as const;
export type Pratica = (typeof PRATICAS)[number];
export const NIVEIS = ['alto', 'medio', 'baixo'] as const;
export type Nivel = (typeof NIVEIS)[number];

export interface ChamadoItil {
  numero: number;
  titulo: string;
  corpo: string;
  rotulos: string[];
  /** ISO 8601. */
  criadoEm: string;
  url: string;
}

export interface ComentarioItil {
  /** ISO 8601. */
  criadoEm: string;
  corpo: string;
  /** Escrito por quem tem acesso ao repositório. Só estes provam entrega ou decisão. */
  daEquipe: boolean;
}

/** Pull request aberto que cita o chamado: o trabalho já começou. */
export interface PullRequestAberto {
  numero: number;
  titulo: string;
  corpo: string;
  rascunho: boolean;
}

const VINCULO = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|refs?|references?)\b:?\s+(#\d+(?:(?:\s*,\s*|\s+(?:e|and)\s+)#\d+)*)/gi;

/** Vínculo declarado no corpo ("Closes #1", "Refs #1, #2") ou número no título. Menção solta no corpo não conta. */
export function pullRequestsPorChamado(prs: PullRequestAberto[]): Map<number, PullRequestAberto[]> {
  const mapa = new Map<number, PullRequestAberto[]>();
  for (const pr of prs) {
    const trechos = [pr.titulo, ...[...pr.corpo.matchAll(VINCULO)].map((m) => m[1])];
    const numeros = new Set(trechos.flatMap((t) => [...t.matchAll(/#(\d+)/g)].map((m) => Number(m[1]))));
    for (const n of numeros) if (n !== pr.numero) mapa.set(n, [...(mapa.get(n) ?? []), pr]);
  }
  return mapa;
}

/** Chamado pronto para os agentes. A fila por regras usa só `ChamadoItil`. */
export interface ChamadoComComentarios extends ChamadoItil {
  /** Do mais antigo ao mais novo, sem os dossiês publicados por esta ferramenta. */
  comentarios: ComentarioItil[];
}

export interface MetaDeAtendimento {
  respostaHoras: number;
  solucaoHoras: number;
}

/** Metas sugeridas, em horas corridas. Não são SLA contratado: o operador ajusta na configuração. */
export const METAS_PADRAO: Record<TicketPriority, MetaDeAtendimento> = {
  P0: { respostaHoras: 1, solucaoHoras: 8 },
  P1: { respostaHoras: 4, solucaoHoras: 72 },
  P2: { respostaHoras: 24, solucaoHoras: 240 },
  P3: { respostaHoras: 72, solucaoHoras: 720 },
};

const MATRIZ: Record<Nivel, Record<Nivel, TicketPriority>> = {
  alto: { alto: 'P0', medio: 'P1', baixo: 'P2' },
  medio: { alto: 'P1', medio: 'P2', baixo: 'P3' },
  baixo: { alto: 'P2', medio: 'P3', baixo: 'P3' },
};

/** Matriz ITIL: primeiro o impacto, depois a urgência. */
export function prioridadeDaMatriz(impacto: Nivel, urgencia: Nivel): TicketPriority {
  return MATRIZ[impacto][urgencia];
}

export interface TriagemN1 {
  pratica: Pratica;
  impacto: Nivel;
  urgencia: Nivel;
  prioridade: TicketPriority;
  /** Prioridade escrita por quem abriu o chamado, quando existe. Serve para mostrar divergência. */
  prioridadeDeclarada?: TicketPriority;
  motivos: string[];
}

const TAMANHO_DO_OBJETIVO = 1200;

/**
 * Parte do corpo que descreve o pedido. Chamados gerados por automação trazem o pedido em
 * "## Objetivo" e depois instruções de processo, que distorceriam a classificação.
 */
export function objetivoDoChamado(corpo: string): string {
  const secao = corpo.match(/^##\s+Objetivo\s*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
  return (secao ? secao[1] : corpo).replace(/<!--[\s\S]*?-->/g, '').trim();
}

interface Regra<T> {
  valor: T;
  rotulo: string;
  padrao: RegExp;
}

const REGRAS_PRATICA: Regra<Pratica>[] = [
  { valor: 'problema', rotulo: 'investigação de causa', padrao: /investig|causa raiz|diagn[oó]stico|recorrente|auditoria/i },
  { valor: 'incidente', rotulo: 'serviço com defeito', padrao: /incidente|fora do ar|indispon[ií]vel|regress[aã]o|quebra\b|\brecusa\b|\berros?\b|\bfalhas?\b|\bbug\b|n[aã]o cons[ei]gu|n[aã]o encontrad|em vez d[eo]|corrig|corre[cç][aã]o|duplicad[ao]|divergente/i },
  { valor: 'mudanca', rotulo: 'alteração do serviço', padrao: /implement|refactor|refator|migra[cç]|evolu[cç][aã]o|evoluir|unificar|integra[cç]|integrar|adicionar|isolar|criar|melhoria/i },
  { valor: 'requisicao', rotulo: 'pedido ou planejamento', padrao: /solicit|pedido|planejar|invent[aá]rio|registrar/i },
];

const REGRAS_IMPACTO: Regra<Nivel>[] = [
  { valor: 'alto', rotulo: 'afeta serviço essencial, dinheiro ou dado pessoal', padrao: /fora do ar|indispon[ií]vel|vazamento|perda de dados|privacidade|pagament|cobran[cç]a|\blogin\b|n[aã]o cons[ei]gue? acessar|todos os (clientes|usu[aá]rios)/i },
  { valor: 'baixo', rotulo: 'efeito visual ou documental', padrao: /cosm[eé]tic|achados? visuais? menor|polimento|documenta[cç][aã]o|formata[cç][aã]o/i },
];

const REGRAS_URGENCIA: Regra<Nivel>[] = [
  { valor: 'alto', rotulo: 'impede o uso agora', padrao: /fora do ar|indispon[ií]vel|urgente|incidente|\bimpede|impedindo|\bbloqueia\b|\brecusa\b|quebra\b|n[aã]o cons[ei]gu/i },
  { valor: 'baixo', rotulo: 'pode ser agendado', padrao: /planejar|futur[ao]|invent[aá]rio|avaliar|evolu[cç][aã]o|melhoria|refactor|refator|padroniz/i },
];

function aplicar<T>(regras: Regra<T>[], textos: string[]): Regra<T> | undefined {
  for (const texto of textos) {
    const regra = regras.find((r) => r.padrao.test(texto));
    if (regra) return regra;
  }
  return undefined;
}

export function prioridadeDeclarada(chamado: Pick<ChamadoItil, 'titulo' | 'rotulos'>): TicketPriority | undefined {
  const texto = [chamado.titulo, ...chamado.rotulos].join(' ');
  return texto.match(/\bP[0-3]\b/)?.[0] as TicketPriority | undefined;
}

/** Triagem N1 sem modelo: regras auditáveis, com o motivo de cada decisão. O título vale mais que o corpo. */
export function triarPorRegras(chamado: ChamadoItil): TriagemN1 {
  const textos = [chamado.titulo, objetivoDoChamado(chamado.corpo).slice(0, TAMANHO_DO_OBJETIVO)];
  const pratica = aplicar(REGRAS_PRATICA, textos);
  const impacto = aplicar(REGRAS_IMPACTO, textos);
  // Só um incidente é urgente pelo que o corpo conta; nos demais, palavras como "falha" e "bloqueia"
  // costumam descrever regras e critérios de aceite. Mudança e requisição são sempre agendáveis.
  const pratico = pratica?.valor ?? 'requisicao';
  const achada = aplicar(REGRAS_URGENCIA, pratico === 'incidente' ? textos : [chamado.titulo]);
  const agendavel = pratico === 'mudanca' || pratico === 'requisicao';
  const urgencia = agendavel && achada?.valor === 'alto' ? undefined : achada;
  const nivelImpacto = impacto?.valor ?? 'medio';
  const nivelUrgencia = urgencia?.valor ?? 'medio';
  return {
    pratica: pratico,
    impacto: nivelImpacto,
    urgencia: nivelUrgencia,
    prioridade: prioridadeDaMatriz(nivelImpacto, nivelUrgencia),
    prioridadeDeclarada: prioridadeDeclarada(chamado),
    motivos: [
      `prática: ${pratica?.rotulo ?? 'nenhuma regra casou, padrão requisição'}`,
      `impacto: ${impacto?.rotulo ?? 'nenhuma regra casou, padrão médio'}`,
      `urgência: ${urgencia?.rotulo ?? 'nenhuma regra casou, padrão média'}`,
    ],
  };
}

export interface SituacaoDaMeta extends MetaDeAtendimento {
  idadeHoras: number;
  vencida: boolean;
}

export function situacaoDaMeta(criadoEm: string, meta: MetaDeAtendimento, agora: Date): SituacaoDaMeta {
  const idadeHoras = Math.max(0, Math.round((agora.getTime() - Date.parse(criadoEm)) / 3_600_000));
  return { ...meta, idadeHoras, vencida: idadeHoras > meta.solucaoHoras };
}

const CONTINUIDADE = /\b(?:retomar|retomada|recupera[cç][aã]o|continua[cç][aã]o|continuidade|continuar|residual|complement\w*|existente|aceite|executar a issue|completar)\b/i;

/** Issue de origem quando o chamado declara ser continuação ou recuperação de outra. */
export function chamadoDeOrigem(chamado: ChamadoItil): number | undefined {
  const texto = `${chamado.titulo}\n${objetivoDoChamado(chamado.corpo).slice(0, 600)}`;
  if (!CONTINUIDADE.test(texto)) return undefined;
  const citadas = [...texto.matchAll(/\bissue[^#\n]{0,60}#(\d+)/gi)].map((m) => Number(m[1]));
  return citadas.find((n) => n !== chamado.numero);
}

const VAZIAS = new Set(['para', 'como', 'mais', 'quando', 'antes', 'depois', 'sobre', 'entre', 'issue', 'existente', 'smith', 'missao', 'pela', 'pelo', 'cada', 'esta', 'este', 'todo', 'toda', 'nunca']);

function palavras(texto: string): Set<string> {
  const normal = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return new Set(normal.split(/[^a-z0-9]+/).filter((p) => p.length > 3 && !VAZIAS.has(p)));
}

/** Chamados com assunto parecido, para o N1 avaliar. Semelhança de texto sozinha não decreta duplicata. */
export function chamadosParecidos(alvo: ChamadoItil, outros: ChamadoItil[], maximo = 6): ChamadoItil[] {
  const doAlvo = palavras(alvo.titulo);
  return outros
    .filter((o) => o.numero !== alvo.numero)
    .map((o) => {
      const doOutro = palavras(o.titulo);
      const comuns = [...doAlvo].filter((p) => doOutro.has(p)).length;
      return { o, nota: comuns / (doAlvo.size + doOutro.size - comuns || 1), comuns };
    })
    .filter((x) => x.comuns >= 2 && x.nota >= 0.12)
    .sort((a, b) => b.nota - a.nota || a.o.numero - b.o.numero)
    .slice(0, maximo)
    .map((x) => x.o);
}

export interface GatilhoDeAprovacao {
  /** Prefixo ou trecho de caminho, comparado sem diferenciar maiúsculas. */
  caminhoContem: string;
  motivo: string;
}

/** Aprovações humanas exigidas pelos arquivos tocados. O modelo não consegue dispensar nenhuma. */
export function aprovacoesExigidas(caminhos: string[], gatilhos: GatilhoDeAprovacao[]): string[] {
  const minusculos = caminhos.map((c) => c.toLowerCase());
  const motivos = gatilhos
    .filter((g) => minusculos.some((c) => c.includes(g.caminhoContem.toLowerCase())))
    .map((g) => g.motivo);
  return [...new Set(motivos)];
}
