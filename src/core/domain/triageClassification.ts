// Classificação determinística de chamados: prioridade e tipo, com o motivo de cada decisão.
// Regras explícitas e auditáveis. O texto do chamado é tratado como dado: nenhuma frase dele
// altera a classificação além do casamento de palavras-chave listadas aqui.

import type { Ticket } from '../ports/triagePorts';

export type TicketPriority = 'P0' | 'P1' | 'P2' | 'P3';
export type TicketKind = 'incidente' | 'bug' | 'pedido' | 'indefinido';

export interface TicketClassification {
  priority: TicketPriority;
  kind: TicketKind;
  /** Termos e regras que justificam a decisão. Sempre preenchido, para revisão humana. */
  reasons: string[];
}

interface Rule {
  label: string;
  pattern: RegExp;
}

/** Ordem de prioridade: a primeira regra que casa define a prioridade. */
const PRIORITY_RULES: Array<{ priority: TicketPriority; rules: Rule[] }> = [
  {
    priority: 'P0',
    rules: [
      { label: 'indisponibilidade em produção', pattern: /produ[çc][aã]o.{0,40}(parad|fora do ar|indispon)|fora do ar/i },
      { label: 'perda ou vazamento de dados', pattern: /perda de dados|vazamento|vazou/i },
    ],
  },
  {
    priority: 'P1',
    rules: [
      { label: 'erro de servidor', pattern: /erro 5\d\d|exception|stack ?trace/i },
      { label: 'impedimento de uso', pattern: /n[ãa]o consigo|bloquead|impede/i },
    ],
  },
  {
    priority: 'P2',
    rules: [
      { label: 'falha funcional', pattern: /\bbug\b|\berro\b|\bfalha\b/i },
      { label: 'degradação de desempenho', pattern: /lent[oa]|lentid[ãa]o|demora/i },
    ],
  },
];

const KIND_RULES: Array<{ kind: TicketKind; rules: Rule[] }> = [
  {
    kind: 'incidente',
    rules: [{ label: 'incidente operacional', pattern: /incidente|fora do ar|parad[oa]/i }],
  },
  {
    kind: 'bug',
    rules: [{ label: 'comportamento inesperado', pattern: /\bbug\b|\berro\b|\bfalha\b|exception/i }],
  },
  {
    kind: 'pedido',
    rules: [{ label: 'solicitação de funcionalidade', pattern: /gostaria|solicit|melhoria|adicionar|criar|implementar/i }],
  },
];

export function classifyTicket(ticket: Ticket): TicketClassification {
  const text = `${ticket.title}\n${ticket.description}`;
  const reasons: string[] = [];

  let priority: TicketPriority = 'P3';
  for (const group of PRIORITY_RULES) {
    const matched = group.rules.filter((rule) => rule.pattern.test(text));
    if (matched.length > 0) {
      priority = group.priority;
      reasons.push(...matched.map((rule) => `prioridade ${group.priority}: ${rule.label}`));
      break;
    }
  }

  let kind: TicketKind = 'indefinido';
  for (const group of KIND_RULES) {
    const matched = group.rules.filter((rule) => rule.pattern.test(text));
    if (matched.length > 0) {
      kind = group.kind;
      reasons.push(...matched.map((rule) => `tipo ${group.kind}: ${rule.label}`));
      break;
    }
  }

  if (reasons.length === 0) {
    reasons.push('nenhuma regra casou: prioridade padrão, tipo indefinido');
  }
  return { priority, kind, reasons };
}

const PRIORITY_ORDER: Record<TicketPriority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

export function sortByPriority<T extends { classification: TicketClassification }>(items: T[]): T[] {
  return [...items].sort((a, b) => PRIORITY_ORDER[a.classification.priority] - PRIORITY_ORDER[b.classification.priority]);
}
