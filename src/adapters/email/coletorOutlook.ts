// Coletor autorizado: transforma a saída JSON do conector Outlook
// (`outlook-mail search`) em linhas de spool redigidas. Links são removidos,
// nenhum link é seguido, e só remetentes de alerta conhecidos entram. O
// Authentication-Results (cabeçalho Graph) segue para a triagem verificar
// o remetente; sem ele, o alerta entra como não verificado.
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

interface CabecalhoInternet { name?: unknown; value?: unknown }

export interface MensagemOutlook {
  from?: string; subject?: string; preview?: string;
  message_received_at?: { utc?: string };
  /** Microsoft Graph `internetMessageHeaders` (só vem com $select). */
  internetMessageHeaders?: CabecalhoInternet[];
  internet_message_headers?: CabecalhoInternet[];
}

/**
 * Primeiro Authentication-Results da mensagem: o do servidor que recebeu
 * (Exchange Online). Os de baixo vêm de saltos anteriores e podem ter sido
 * escritos por quem enviou; ARC-Authentication-Results não conta.
 */
export function autenticacaoDosCabecalhos(m: MensagemOutlook): string | undefined {
  const cabecalhos = m.internetMessageHeaders ?? m.internet_message_headers;
  if (!Array.isArray(cabecalhos)) return undefined;
  const achado = cabecalhos.find((c) =>
    typeof c?.name === 'string' && c.name.trim().toLowerCase() === 'authentication-results'
    && typeof c.value === 'string' && c.value.trim() !== '');
  return achado ? (achado.value as string).replace(/\s+/g, ' ').trim().slice(0, 2000) : undefined;
}

export function extrairAlertas(jsonConector: string): EmailDeAlerta[] {
  let parsed: { messages?: MensagemOutlook[] };
  try { parsed = JSON.parse(jsonConector) as typeof parsed; } catch { return []; }
  return extrairDeMensagens(parsed.messages ?? []);
}

/** Mesmo filtro/redação para qualquer origem (conector Outlook ou Graph). */
export function extrairDeMensagens(mensagens: MensagemOutlook[]): EmailDeAlerta[] {
  return mensagens
    // Sem data válida, descarta: inventar "agora" mudaria a chave de dedupe
    // a cada coleta (alerta repetido) e o spool recusaria a linha de todo jeito.
    .filter((m) => m.from && remetenteCloudflare(m.from)
      && typeof m.message_received_at?.utc === 'string' && !Number.isNaN(Date.parse(m.message_received_at.utc)))
    .map((m) => {
      const autenticacao = autenticacaoDosCabecalhos(m);
      return {
        remetente: (m.from!.match(/<([^>]+)>/)?.[1] ?? m.from!).trim(),
        assunto: redigir(m.subject ?? ''),
        corpoTexto: redigir(m.preview ?? ''),
        recebidoEm: m.message_received_at!.utc!,
        ...(autenticacao ? { autenticacao } : {}),
      };
    });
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
