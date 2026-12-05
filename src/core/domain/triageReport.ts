// Relatório de triagem em Markdown, ordenado por prioridade, com o motivo de cada classificação.
// Puro: recebe os dados prontos e devolve texto. Não grava arquivos nem acessa rede.

import type { Ticket } from '../ports/triagePorts';
import { sortByPriority, TicketClassification } from './triageClassification';

export interface TriagedTicket {
  ticket: Ticket;
  classification: TicketClassification;
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function renderTriageReport(items: TriagedTicket[], generatedAt: string): string {
  const sorted = sortByPriority(items);

  const lines: string[] = [
    '# Relatório de triagem',
    '',
    `Gerado em ${generatedAt} · ${items.length} chamado(s)`,
    '',
    'Classificação determinística por regras listadas em `src/core/domain/triageClassification.ts`. Revise antes de agir.',
    '',
    '| Prioridade | Tipo | Chamado | Título | Motivos |',
    '| :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const { ticket, classification } of sorted) {
    lines.push(
      `| ${classification.priority} | ${classification.kind} | ${escapeCell(ticket.id)} | ${escapeCell(ticket.title)} | ${escapeCell(classification.reasons.join('; '))} |`
    );
  }

  if (sorted.length === 0) {
    lines.push('| — | — | — | Nenhum chamado para triagem | — |');
  }
  return `${lines.join('\n')}\n`;
}
