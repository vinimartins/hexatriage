// Entrega de avisos ao Slack por Incoming Webhook. O endereço do webhook já é a
// credencial: não aparece em erro. O canal é escolhido ao criar o webhook.
import type { FetchLike } from '../github/githubAdapter';
import type { Notificador } from './notificadorTelegram';

const LIMITE_SLACK = 4000;

export class NotificadorSlack implements Notificador {
  constructor(
    private readonly webhookUrl: string,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
  ) {
    if (!webhookUrl.startsWith('https://hooks.slack.com/services/')) {
      throw new Error('SLACK_WEBHOOK_URL deve começar com https://hooks.slack.com/services/');
    }
  }

  async enviar(mensagem: string): Promise<void> {
    // Escapar &, < e > impede que um título de erro vire menção (<!channel>) ou link.
    const texto = `HexaTriage · alerta\n${mensagem}`.slice(0, LIMITE_SLACK)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let resposta: Response;
    try {
      resposta = await this.fetchImpl(this.webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: texto, unfurl_links: false, unfurl_media: false }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new Error('Slack: falha de rede no envio.');
    }
    if (!resposta.ok) throw new Error(`Slack recusou o envio (HTTP ${resposta.status}).`);
  }
}
