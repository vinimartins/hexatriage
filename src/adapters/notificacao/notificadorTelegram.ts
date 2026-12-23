// Entrega do checkpoint à dona pelo Telegram (mesmo bot e chat da AEEPET AI
// Bridge, via sendMessage). Só o checkpoint (crítico/aprovação pendente) sai;
// o resto fica no journal. Falha de entrega não perde o aviso: fica pendente
// em arquivo 600 e vai junto no próximo ciclo. O token nunca aparece em erro.
import { chmod, readFile, rm, writeFile } from 'node:fs/promises';
import type { FetchLike } from '../github/githubAdapter';

const LIMITE_TELEGRAM = 4096;

export interface Notificador {
  enviar(mensagem: string): Promise<void>;
}

export class NotificadorTelegram implements Notificador {
  constructor(
    private readonly token: string,
    private readonly chatId: string,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
  ) {}

  async enviar(mensagem: string): Promise<void> {
    const resposta = await this.fetchImpl(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: this.chatId,
        text: `HexaTriage · alerta\n${mensagem}`.slice(0, LIMITE_TELEGRAM),
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    let corpo: { ok?: boolean; description?: unknown } = {};
    try { corpo = (await resposta.json()) as typeof corpo; } catch { /* corpo não JSON */ }
    if (!resposta.ok || corpo.ok !== true) {
      const descricao = typeof corpo.description === 'string' ? corpo.description.split(this.token).join('***').slice(0, 200) : '';
      throw new Error(`Telegram recusou o envio (HTTP ${resposta.status}${descricao ? `, ${descricao}` : ''}).`);
    }
  }
}

export interface ResultadoEntrega { enviado: boolean; pendente: boolean; erro?: string }

/** Envia pendente + checkpoint novo numa mensagem; em falha, guarda tudo como pendente. */
export async function entregarCheckpoint(
  notificador: Notificador,
  checkpoint: string | undefined,
  caminhoPendente: string,
): Promise<ResultadoEntrega> {
  let anterior = '';
  try { anterior = (await readFile(caminhoPendente, 'utf8')).trim(); } catch { /* sem pendente */ }
  const mensagem = [anterior, checkpoint?.trim() ?? ''].filter(Boolean).join('\n');
  if (!mensagem) return { enviado: false, pendente: false };
  try {
    await notificador.enviar(mensagem);
  } catch (erro) {
    await writeFile(caminhoPendente, mensagem, { mode: 0o600 });
    await chmod(caminhoPendente, 0o600);
    return { enviado: false, pendente: true, erro: (erro as Error).message };
  }
  await rm(caminhoPendente, { force: true });
  return { enviado: true, pendente: false };
}
