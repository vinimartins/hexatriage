// Coletor autorizado: transforma a saída JSON do conector Outlook
// (`outlook-mail search`) em linhas de spool redigidas. Links são removidos,
// nenhum link é seguido, e só remetentes de alerta conhecidos entram.
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { EmailDeAlerta } from '../../core/ports/alertaPort';
import { remetenteCloudflare } from '../../core/domain/alertaEmail';



export function redigir(texto: string): string {
  return texto
    .replace(/https?:\/\/\S+/gi, '[link removido]')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2000);
}

interface MensagemOutlook {
  from?: string; subject?: string; preview?: string;
  message_received_at?: { utc?: string };
}

export function extrairAlertas(jsonConector: string): EmailDeAlerta[] {
  let parsed: { messages?: MensagemOutlook[] };
  try { parsed = JSON.parse(jsonConector) as typeof parsed; } catch { return []; }
  return (parsed.messages ?? [])
    // Sem data válida, descarta: inventar "agora" mudaria a chave de dedupe
    // a cada coleta (alerta repetido) e o spool recusaria a linha de todo jeito.
    .filter((m) => m.from && remetenteCloudflare(m.from)
      && typeof m.message_received_at?.utc === 'string' && !Number.isNaN(Date.parse(m.message_received_at.utc)))
    .map((m) => ({
      remetente: (m.from!.match(/<([^>]+)>/)?.[1] ?? m.from!).trim(),
      assunto: redigir(m.subject ?? ''),
      corpoTexto: redigir(m.preview ?? ''),
      recebidoEm: m.message_received_at!.utc!,
    }));
}

/** Acrescenta ao spool só linhas ainda não presentes (dedupe por conteúdo). */
export async function depositarNoSpool(caminho: string, emails: EmailDeAlerta[]): Promise<number> {
  let existentes = new Set<string>();
  try { existentes = new Set((await readFile(caminho, 'utf8')).split('\n').filter(Boolean)); } catch { /* spool novo */ }
  const novas = emails.map((e) => JSON.stringify(e)).filter((l) => !existentes.has(l));
  if (novas.length) {
    await mkdir(dirname(caminho), { recursive: true });
    await appendFile(caminho, novas.join('\n') + '\n');
  }
  return novas.length;
}
