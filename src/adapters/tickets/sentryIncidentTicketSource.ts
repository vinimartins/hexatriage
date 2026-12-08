// Fonte de chamados a partir do spool JSONL da inbox Sentry (servidor Node).
// Cada incidente vira um chamado com id `sentry:<sourceEventId>` e caminhos
// candidatos derivados dos stack frames. O conteúdo já entrou redigido no spool;
// ainda assim, o adaptador valida a forma e recusa registros fora do contrato.

import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Ticket, TicketSourcePort } from '../../core/ports/triagePorts';

export const PREFIXO_DO_CHAMADO = 'sentry:';
const MAXIMO_DE_INCIDENTES = 100_000;
const MAXIMO_DE_FRAMES = 100;
const MAXIMO_DE_CANDIDATOS = 10;
const MAXIMO_DE_DESCRICAO = 4000;

export interface FrameDeIncidente {
  file?: string;
  function?: string;
  line?: number;
  inApp?: boolean;
}

export interface IncidenteDaInbox {
  sourceEventId: string;
  title: string;
  level: string;
  occurredAt: string;
  stackFrames: FrameDeIncidente[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Lê uma linha do spool e devolve só os campos usados pelo pipeline. */
export function parseIncidente(json: string): IncidenteDaInbox | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (
    !isRecord(parsed) ||
    parsed.schema !== 'hexaflow/incident/v1' ||
    parsed.source !== 'sentry' ||
    typeof parsed.sourceEventId !== 'string' ||
    !/^[a-f\d]{32}$/i.test(parsed.sourceEventId) ||
    typeof parsed.title !== 'string' ||
    typeof parsed.level !== 'string' ||
    typeof parsed.occurredAt !== 'string' ||
    Number.isNaN(Date.parse(parsed.occurredAt)) ||
    !Array.isArray(parsed.stackFrames)
  ) {
    return undefined;
  }
  const stackFrames: FrameDeIncidente[] = [];
  for (const frame of parsed.stackFrames.slice(0, MAXIMO_DE_FRAMES)) {
    if (!isRecord(frame)) continue;
    const limpo: FrameDeIncidente = {};
    if (typeof frame.file === 'string') limpo.file = frame.file;
    if (typeof frame.function === 'string') limpo.function = frame.function.slice(0, 256);
    if (typeof frame.line === 'number' && Number.isSafeInteger(frame.line)) limpo.line = frame.line;
    if (typeof frame.inApp === 'boolean') limpo.inApp = frame.inApp;
    if (Object.keys(limpo).length > 0) stackFrames.push(limpo);
  }
  return {
    sourceEventId: parsed.sourceEventId,
    title: parsed.title,
    level: parsed.level,
    occurredAt: parsed.occurredAt,
    stackFrames,
  };
}

const EXTENSOES_DE_CODIGO = /\.(?:[cm]?[jt]sx?|py|go|rb|java|kt|php|cs|rs)$/i;

/**
 * Normaliza o caminho de um frame para um caminho relativo seguro.
 * Aceita `webpack:///./src/x.ts`, `file:///app/src/x.ts` e `/app/src/x.ts`.
 * Recusa URL desconhecida, caminho absoluto sem raiz conhecida, `node_modules`,
 * `node:` e qualquer segmento `..` ou vazio.
 */
export function caminhoDeFrame(file: unknown): string | undefined {
  if (typeof file !== 'string') return undefined;
  let caminho = file.trim();
  if (!caminho) return undefined;
  if (/^https?:\/\//i.test(caminho)) {
    try {
      caminho = new URL(caminho).pathname;
    } catch {
      return undefined;
    }
  }
  caminho = caminho
    .replace(/^webpack:\/\/\/?/, '')
    .replace(/^file:\/\//, '')
    .split('?')[0]
    .split('#')[0]
    .replace(/\\/g, '/');
  if (caminho.startsWith('node:') || caminho.includes('/node_modules/') || caminho.startsWith('node_modules/')) {
    return undefined;
  }
  if (caminho.startsWith('/')) {
    // Fica com a última raiz conhecida: /home/app/src/a.ts vira src/a.ts e
    // /app/lib/a.ts vira lib/a.ts. Sem raiz conhecida, não há como saber o repo.
    const raizes = [...caminho.matchAll(/\/(src|app|lib|packages|frontend|backend|services|api)(?=\/)/g)];
    const raiz = raizes[raizes.length - 1];
    if (!raiz || raiz.index === undefined) return undefined;
    caminho = caminho.slice(raiz.index + 1);
  }
  caminho = caminho.replace(/^\.\//, '');
  if (!EXTENSOES_DE_CODIGO.test(caminho)) return undefined;
  const partes = caminho.split('/');
  if (partes.some((parte) => parte === '' || parte === '.' || parte === '..')) return undefined;
  return caminho;
}

/** Caminhos candidatos únicos, em ordem de aparição, limitados a 10. */
export function candidatosDoIncidente(incidente: IncidenteDaInbox): string[] {
  const vistos = new Set<string>();
  const candidatos: string[] = [];
  for (const frame of incidente.stackFrames) {
    const caminho = caminhoDeFrame(frame.file);
    if (!caminho || vistos.has(caminho)) continue;
    vistos.add(caminho);
    candidatos.push(caminho);
    if (candidatos.length >= MAXIMO_DE_CANDIDATOS) break;
  }
  return candidatos;
}

export function idDoChamado(sourceEventId: string): string {
  return `${PREFIXO_DO_CHAMADO}${sourceEventId}`;
}

export function incidenteParaChamado(incidente: IncidenteDaInbox): Ticket {
  const frames = incidente.stackFrames
    .slice(-MAXIMO_DE_FRAMES)
    .map((frame) => {
      const local = frame.file ?? '(sem arquivo)';
      const linha = frame.line === undefined ? '' : `:${frame.line}`;
      const funcao = frame.function ? ` ${frame.function}` : '';
      return `- ${local}${linha}${funcao}`;
    })
    .join('\n');
  const descricao = [
    `Incidente Sentry ${incidente.level} em ${incidente.occurredAt}.`,
    frames ? `Stack frames:\n${frames}` : 'Sem stack frames.',
  ]
    .join('\n\n')
    .slice(0, MAXIMO_DE_DESCRICAO);
  return {
    id: idDoChamado(incidente.sourceEventId),
    title: incidente.title,
    description: descricao,
  };
}

/** Carrega o spool inteiro em memória, com o mesmo teto do store da inbox. */
export async function lerIncidentes(caminho: string): Promise<IncidenteDaInbox[]> {
  const incidentes: IncidenteDaInbox[] = [];
  const input = createReadStream(caminho, { encoding: 'utf8' });
  const linhas = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const linha of linhas) {
      if (!linha.trim()) continue;
      const incidente = parseIncidente(linha);
      if (!incidente) throw new Error('Registro de incidente inválido no spool.');
      incidentes.push(incidente);
      if (incidentes.length > MAXIMO_DE_INCIDENTES) {
        throw new Error(`O spool excede ${MAXIMO_DE_INCIDENTES} incidentes.`);
      }
    }
  } finally {
    linhas.close();
    input.destroy();
  }
  return incidentes;
}

export class SentryIncidentTicketSource implements TicketSourcePort {
  private readonly porId = new Map<string, Ticket>();

  constructor(private readonly caminhoSpool: string) {}

  private async carregar(): Promise<void> {
    if (this.porId.size > 0) return;
    for (const incidente of await lerIncidentes(this.caminhoSpool)) {
      this.porId.set(idDoChamado(incidente.sourceEventId), incidenteParaChamado(incidente));
    }
  }

  async fetchTicket(ticketId: string): Promise<Ticket> {
    await this.carregar();
    const chamado = this.porId.get(ticketId);
    if (!chamado) throw new Error(`Chamado ${ticketId} não encontrado no spool Sentry.`);
    return chamado;
  }
}
