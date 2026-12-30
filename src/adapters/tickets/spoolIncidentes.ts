// Escrita do spool JSONL a partir de outra inbox: só anexa, nunca altera nem apaga.
import { appendFile, readFile } from 'node:fs/promises';
import type { NormalizedIncident } from '../../engine/sentryWebhook';
import { lerIncidentes, parseIncidente } from './sentryIncidentTicketSource';

/** Anexa os incidentes ausentes e devolve só eles. Tudo é validado antes de gravar. */
export async function anexarAoSpool(caminho: string, incidentes: NormalizedIncident[]): Promise<NormalizedIncident[]> {
  let conteudo = '';
  try { conteudo = await readFile(caminho, 'utf8'); }
  catch (erro) { if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro; }
  const vistos = new Set(conteudo ? (await lerIncidentes(caminho)).map((i) => i.sourceEventId) : []);
  const novos: NormalizedIncident[] = [];
  for (const incidente of incidentes) {
    if (!parseIncidente(JSON.stringify(incidente))) throw new Error('Incidente do D1 fora do contrato hexaflow/incident/v1.');
    if (vistos.has(incidente.sourceEventId)) continue;
    vistos.add(incidente.sourceEventId);
    novos.push(incidente);
  }
  if (novos.length === 0) return [];
  const separador = conteudo && !conteudo.endsWith('\n') ? '\n' : '';
  await appendFile(caminho, separador + novos.map((i) => `${JSON.stringify(i)}\n`).join(''), { mode: 0o600 });
  return novos;
}
