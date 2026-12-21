import type { VerificationEvidence } from './triagePorts';
// Porta da fila de chamados. Genérica: cada sistema cliente implementa o seu adaptador.

export interface ItemDaFila {
  ticketId: string;
  /** Arquivos que o chamado declara como escopo. Sem eles, a célula escala para humano. */
  candidatePaths: string[];
}

export type StatusDaFila = 'pr_aberto' | 'planejado' | 'escalado' | 'erro';

export interface ResultadoDaFila {
  ticketId: string;
  status: StatusDaFila;
  detalhe: string;
  evidence?: VerificationEvidence;
}

export interface FilaPort {
  /** Itens ainda não processados, no máximo `limite`. */
  pendentes(limite: number): Promise<ItemDaFila[]>;
  /** Registra o desfecho. Chamar de novo com o mesmo ticketId não pode duplicar o trabalho. */
  registrar(resultado: ResultadoDaFila): Promise<void>;
}
