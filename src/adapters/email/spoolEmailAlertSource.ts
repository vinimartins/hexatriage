// Adaptador de spool JSONL de e-mails de alerta, no mesmo padrão da inbox
// Sentry: um processo autorizado (conector da caixa) deposita linhas
// redigidas {remetente, assunto, corpoTexto, recebidoEm}; o HexaTriage só
// lê o spool. Nenhuma credencial de caixa vive aqui e nenhum link do corpo
// é seguido.

import { readFile } from 'node:fs/promises';
import type { EmailDeAlerta, FonteDeAlertasPort } from '../../core/ports/alertaPort';

const MAXIMO = 10_000;

export function parseEmailDeAlerta(json: string): EmailDeAlerta | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  const r = parsed as Record<string, unknown>;
  if (
    typeof r.remetente !== 'string' ||
    typeof r.assunto !== 'string' ||
    typeof r.corpoTexto !== 'string' ||
    typeof r.recebidoEm !== 'string' ||
    Number.isNaN(Date.parse(r.recebidoEm))
  ) {
    return undefined;
  }
  return {
    remetente: r.remetente.slice(0, 320),
    assunto: r.assunto.slice(0, 500),
    corpoTexto: r.corpoTexto.slice(0, 20_000),
    recebidoEm: r.recebidoEm,
  };
}

export class SpoolEmailAlertSource implements FonteDeAlertasPort {
  constructor(private readonly caminho: string) {}

  async buscarNovos(): Promise<EmailDeAlerta[]> {
    let conteudo: string;
    try {
      conteudo = await readFile(this.caminho, 'utf8');
    } catch {
      return [];
    }
    return conteudo
      .split('\n')
      .slice(0, MAXIMO)
      .map((linha) => parseEmailDeAlerta(linha.trim()))
      .filter((e): e is EmailDeAlerta => e !== undefined);
  }
}
