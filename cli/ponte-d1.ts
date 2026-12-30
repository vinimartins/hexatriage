// Ponte entre a inbox do Worker (D1) e o pipeline local: copia os incidentes novos
// para o spool JSONL, atualiza a fila e avisa no Telegram e no Slack. No D1, só lê.
// Não chama modelo nem acessa repositório.
//
// Uso:
//   npm run ponte:d1 -- --spool <incidents.jsonl> --fila <fila.json>
//
// Ambiente: CLOUDFLARE_D1_READ_TOKEN, CLOUDFLARE_ACCOUNT_ID e D1_DATABASE_ID.
// Avisos opcionais: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID; SLACK_WEBHOOK_URL.
// Saída: 0 ok; 1 leitura ou gravação falhou; 2 configuração; 3 aviso pendente.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { LeitorIncidentesD1 } from '../src/adapters/cloudflare/leitorIncidentesD1';
import { NotificadorSlack } from '../src/adapters/notificacao/notificadorSlack';
import { entregarCheckpoint, NotificadorTelegram, type Notificador } from '../src/adapters/notificacao/notificadorTelegram';
import { lerIncidentes } from '../src/adapters/tickets/sentryIncidentTicketSource';
import { anexarAoSpool } from '../src/adapters/tickets/spoolIncidentes';
import type { NormalizedIncident } from '../src/engine/sentryWebhook';
import { configTelegram, lerArgumento } from './args';
import { lerFilaExistente, mesclarFila } from './fila-do-sentry';

const MAXIMO_NO_AVISO = 5;

type Ambiente = Record<string, string | undefined>;
export interface Canal { nome: string; notificador: Notificador }
export interface DepsPonte { ler: () => Promise<NormalizedIncident[]>; spool: string; fila: string; canais: Canal[] }

export function configPonte(env: Ambiente) {
  const exigir = (nome: string) => {
    const valor = env[nome]?.trim();
    if (!valor) throw new Error(`defina ${nome}`);
    return valor;
  };
  const config = {
    token: exigir('CLOUDFLARE_D1_READ_TOKEN'),
    accountId: exigir('CLOUDFLARE_ACCOUNT_ID'),
    databaseId: exigir('D1_DATABASE_ID'),
  };
  if (!/^[a-f\d-]{36}$/i.test(config.databaseId)) throw new Error('D1_DATABASE_ID deve ser o UUID do banco');
  return config;
}

export function configCanais(env: Ambiente): Canal[] {
  const canais: Canal[] = [];
  const telegram = configTelegram(env);
  if (telegram) canais.push({ nome: 'telegram', notificador: new NotificadorTelegram(telegram.token, telegram.chatId) });
  const slack = env.SLACK_WEBHOOK_URL?.trim();
  if (slack) canais.push({ nome: 'slack', notificador: new NotificadorSlack(slack) });
  return canais;
}

export function avisoDeIncidentes(novos: NormalizedIncident[]): string | undefined {
  if (novos.length === 0) return undefined;
  const linhas = novos.slice(0, MAXIMO_NO_AVISO).map((i) => `- [${i.level}] ${i.title.slice(0, 200)} (${i.occurredAt})`);
  const resto = novos.length - linhas.length;
  return [
    novos.length === 1 ? '1 incidente novo do Sentry' : `${novos.length} incidentes novos do Sentry`,
    ...linhas,
    ...(resto > 0 ? [`e mais ${resto}`] : []),
  ].join('\n');
}

export async function executarPonte({ ler, spool, fila, canais }: DepsPonte) {
  const lidos = await ler();
  const novos = await anexarAoSpool(spool, lidos);
  // A fila sai do spool inteiro: se um ciclo parar no meio, o seguinte a completa.
  const existente = await lerFilaExistente(fila);
  const mesclada = mesclarFila(existente, lidos.length > 0 ? await lerIncidentes(spool) : []);
  if (mesclada.adicionados > 0) await writeFile(fila, `${JSON.stringify(mesclada.fila, null, 2)}\n`, { mode: 0o600 });

  const falhas: string[] = [];
  for (const { nome, notificador } of canais) {
    const entrega = await entregarCheckpoint(notificador, avisoDeIncidentes(novos), `${spool}.${nome}-pendente`);
    if (entrega.pendente) falhas.push(`${nome}: ${entrega.erro}`);
  }
  return { lidos: lidos.length, novos: novos.length, falhas };
}

async function main(): Promise<number> {
  let deps: DepsPonte;
  try {
    const spool = lerArgumento(process.argv, '--spool');
    const fila = lerArgumento(process.argv, '--fila');
    if (!spool || !fila) throw new Error('uso: ponte:d1 -- --spool <incidents.jsonl> --fila <fila.json>');
    const { token, accountId, databaseId } = configPonte(process.env);
    const leitor = new LeitorIncidentesD1(token, accountId, databaseId);
    deps = { ler: () => leitor.ler(), spool: resolve(spool), fila: resolve(fila), canais: configCanais(process.env) };
  } catch (erro) {
    console.error(`erro: ${(erro as Error).message}`);
    return 2;
  }
  try {
    const resultado = await executarPonte(deps);
    console.log(JSON.stringify(resultado));
    return resultado.falhas.length > 0 ? 3 : 0;
  } catch (erro) {
    console.error(`erro: ${(erro as Error).message}`);
    return 1;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().then((codigo) => { process.exitCode = codigo; });
}
