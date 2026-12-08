// Converte o spool JSONL da inbox Sentry na fila do pipeline de triagem.
// Não chama modelo, não acessa repositório e não escreve no spool.
//
// Uso:
//   npm run fila:do-sentry -- <incidents.jsonl> <fila.json>
//
// Itens já presentes na fila são preservados; novos incidentes são anexados.

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  candidatosDoIncidente,
  idDoChamado,
  lerIncidentes,
} from '../src/adapters/tickets/sentryIncidentTicketSource';

export interface ItemDaFilaGerada {
  ticketId: string;
  candidatePaths: string[];
}

export interface FilaGerada {
  pendentes: ItemDaFilaGerada[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Lê a fila existente sem confiar na forma: arquivo ausente vira fila vazia. */
export async function lerFilaExistente(caminho: string): Promise<ItemDaFilaGerada[]> {
  let texto: string;
  try {
    texto = await readFile(caminho, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const dados: unknown = JSON.parse(texto);
  if (!isRecord(dados) || !Array.isArray(dados.pendentes)) {
    throw new Error('Fila existente inválida: esperado { "pendentes": [...] }.');
  }
  return dados.pendentes.map((item, indice) => {
    if (
      !isRecord(item) ||
      typeof item.ticketId !== 'string' ||
      item.ticketId.trim() === '' ||
      !Array.isArray(item.candidatePaths) ||
      !item.candidatePaths.every((p) => typeof p === 'string')
    ) {
      throw new Error(`Fila existente inválida no item ${indice}.`);
    }
    return { ticketId: item.ticketId, candidatePaths: item.candidatePaths as string[] };
  });
}

/** Anexa incidentes novos, mantendo a ordem e sem duplicar ticketId. */
export function mesclarFila(
  existente: ItemDaFilaGerada[],
  incidentes: Awaited<ReturnType<typeof lerIncidentes>>
): { fila: FilaGerada; adicionados: number } {
  const porId = new Map<string, ItemDaFilaGerada>();
  for (const item of existente) porId.set(item.ticketId, item);
  let adicionados = 0;
  for (const incidente of incidentes) {
    const ticketId = idDoChamado(incidente.sourceEventId);
    if (porId.has(ticketId)) continue;
    porId.set(ticketId, {
      ticketId,
      candidatePaths: candidatosDoIncidente(incidente),
    });
    adicionados += 1;
  }
  return { fila: { pendentes: [...porId.values()] }, adicionados };
}

async function main(): Promise<number> {
  const [spoolArg, saidaArg] = process.argv.slice(2);
  if (!spoolArg || !saidaArg) {
    console.error('Uso: fila:do-sentry <incidents.jsonl> <fila.json>');
    return 2;
  }
  const spool = resolve(spoolArg);
  const saida = resolve(saidaArg);

  let incidentes;
  try {
    incidentes = await lerIncidentes(spool);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Não foi possível ler o spool.');
    return 1;
  }

  let existente: ItemDaFilaGerada[];
  try {
    existente = await lerFilaExistente(saida);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Não foi possível ler a fila.');
    return 1;
  }

  const { fila, adicionados } = mesclarFila(existente, incidentes);
  await writeFile(saida, `${JSON.stringify(fila, null, 2)}\n`, 'utf8');

  const semCandidatos = fila.pendentes.filter((item) => item.candidatePaths.length === 0).length;
  console.log(
    `${adicionados} incidente(s) novo(s); ${fila.pendentes.length} na fila; ${semCandidatos} sem arquivos candidatos.`
  );
  return 0;
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename);

if (isDirectExecution) {
  main().then((code) => process.exit(code));
}
