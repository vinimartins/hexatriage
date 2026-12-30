// Adaptador de spool JSONL de e-mails de alerta, no mesmo padrão da inbox
// Sentry: um processo autorizado (conector da caixa) deposita linhas
// redigidas {remetente, assunto, corpoTexto, recebidoEm}; o HexaTriage só
// lê o spool. Nenhuma credencial de caixa vive aqui e nenhum link do corpo
// é seguido.

import { mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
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
    ...(typeof r.autenticacao === 'string' ? { autenticacao: r.autenticacao.slice(0, 2000) } : {}),
  };
}

export class SpoolEmailAlertSource implements FonteDeAlertasPort {
  private pendente: { offset: number; tamanho: number; mtimeMs: number } | undefined;
  constructor(
    private readonly caminho: string,
    private readonly caminhoCursor: string = `${caminho}.cursor`,
    private readonly maximo: number = MAXIMO,
  ) {}

  private async cursorConfirmado(): Promise<{ offset: number; mtimeMs: number }> {
    try {
      const c = JSON.parse(await readFile(this.caminhoCursor, 'utf8')) as { offset?: unknown; mtimeMs?: unknown };
      return {
        offset: Number.isInteger(c.offset) && (c.offset as number) > 0 ? (c.offset as number) : 0,
        mtimeMs: typeof c.mtimeMs === 'number' ? c.mtimeMs : 0,
      };
    } catch { return { offset: 0, mtimeMs: 0 }; }
  }

  /**
   * Cursor por offset de bytes: ciclo sem linha nova não reparseia o spool
   * inteiro. Só lê até a última linha completa; o cursor só avança em
   * `confirmar()` (ciclo concluído) — falha relê e o dedupe protege.
   */
  async buscarNovos(): Promise<EmailDeAlerta[]> {
    let info: { size: number; mtimeMs: number };
    try { info = await stat(this.caminho); } catch { return []; }
    const tamanho = info.size;
    const cursor = await this.cursorConfirmado();
    let offset = cursor.offset;
    // Rotação/truncamento: menor que o cursor, ou mesmo tamanho com mtime
    // novo (reescrito) — relê do início; dedupe protege repetidos.
    if (offset > tamanho || (offset === tamanho && offset > 0 && info.mtimeMs !== cursor.mtimeMs)) offset = 0;
    if (offset === tamanho) { this.pendente = { offset, tamanho, mtimeMs: info.mtimeMs }; return []; }
    const arquivo = await open(this.caminho, 'r');
    try {
      const buffer = Buffer.alloc(tamanho - offset);
      await arquivo.read(buffer, 0, buffer.length, offset);
      const texto = buffer.toString('utf8');
      const ultimoFim = texto.lastIndexOf('\n');
      if (ultimoFim < 0) { this.pendente = { offset, tamanho, mtimeMs: info.mtimeMs }; return []; }
      // Até `maximo` linhas completas por ciclo; o cursor avança só até a
      // última linha lida — o excedente fica para o próximo ciclo.
      const linhas = texto.slice(0, ultimoFim).split('\n').slice(0, this.maximo);
      const bytesLidos = linhas.reduce((total, linha) => total + Buffer.byteLength(linha, 'utf8') + 1, 0);
      this.pendente = { offset: offset + bytesLidos, tamanho, mtimeMs: info.mtimeMs };
      return linhas
        .map((linha) => parseEmailDeAlerta(linha.trim()))
        .filter((e): e is EmailDeAlerta => e !== undefined);
    } finally { await arquivo.close(); }
  }

  async confirmar(): Promise<void> {
    if (this.pendente === undefined) return;
    await mkdir(dirname(this.caminhoCursor), { recursive: true });
    const temporario = `${this.caminhoCursor}.tmp`;
    await writeFile(temporario, JSON.stringify(this.pendente));
    await rename(temporario, this.caminhoCursor); // escrita atômica
    this.pendente = undefined;
  }
}
