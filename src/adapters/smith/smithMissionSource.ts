// Adaptador de fonte de chamados: missões do SMITH (sistema-piloto) viram Tickets da triagem ITIL.
// O transporte (HTTP do API Gateway ou MCP) é injetado via SmithMissionClient; este módulo não conhece URLs nem credenciais.

import type { Ticket, TicketSourcePort } from '../../core/ports/triagePorts';
import type { ItilTier } from '../../core/domain/itilTriage';

/** Campos da missão que a triagem usa. Formato de `ver_missao` do MCP piloto. */
export interface SmithMissionRecord {
  id: string;
  idCurto: string;
  status: string;
  titulo: string;
  objetivo?: string;
  modo?: string;
  kind?: string;
  priority?: string;
  itilStage?: string;
  dueAt?: string;
  issue?: number;
  url?: string;
}

export interface SmithMissionClient {
  getMission(id: string): Promise<SmithMissionRecord>;
}

/** Etapas ITIL conhecidas do SMITH e seu equivalente no fluxo HexaTriage. Etapas desconhecidas retornam null. */
const SMITH_STAGE_TO_TIER: Record<string, ItilTier> = {
  n1_triage: 'N1',
  n2_rca: 'N2',
  n3_sandbox: 'N3',
  pr: 'PR',
};

export function smithStageToTier(itilStage: string | undefined): ItilTier | null {
  if (!itilStage) return null;
  return SMITH_STAGE_TO_TIER[itilStage] ?? null;
}

export function mapSmithMissionToTicket(mission: SmithMissionRecord): Ticket {
  if (!mission.id || !mission.titulo) {
    throw new Error('Missão SMITH inválida: id e titulo são obrigatórios.');
  }
  const description = [
    mission.objetivo ?? mission.titulo,
    mission.url ? `Issue: ${mission.url}` : null,
    mission.priority ? `Prioridade: ${mission.priority}` : null,
    mission.dueAt ? `Prazo: ${mission.dueAt}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  return { id: mission.id, title: mission.titulo, description };
}

export class SmithMissionSource implements TicketSourcePort {
  constructor(private readonly client: SmithMissionClient) {}

  async fetchTicket(ticketId: string): Promise<Ticket> {
    const mission = await this.client.getMission(ticketId);
    return mapSmithMissionToTicket(mission);
  }
}
