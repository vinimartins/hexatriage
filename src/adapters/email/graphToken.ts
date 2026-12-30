// Token do Microsoft Graph para o coletor próprio (leitura da caixa).
// Fluxo delegado de cliente público: login único por código de dispositivo
// (`cli/graph-login.ts`) grava só o refresh token, em arquivo 600 fora do
// repositório; cada ciclo troca o refresh por um access token de 1 h e grava
// o refresh rotacionado. Nenhum token aparece em erro ou log.
import { mkdir, readFile, rename, writeFile, chmod } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { FetchLike } from '../github/githubAdapter';

export const ESCOPO_GRAPH = 'offline_access https://graph.microsoft.com/Mail.Read';

const urlLogin = (tenant: string, caminho: 'token' | 'devicecode') =>
  `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/${caminho}`;

const fetchPadrao: FetchLike = (url, init) => fetch(url, init);

async function postForm(fetchImpl: FetchLike, url: string, campos: Record<string, string>) {
  const resposta = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(campos).toString(),
  });
  let corpo: Record<string, unknown> = {};
  try { corpo = (await resposta.json()) as Record<string, unknown>; } catch { /* corpo não JSON */ }
  return { status: resposta.status, ok: resposta.ok, corpo };
}

/** Só o código do erro OAuth (ex.: invalid_grant); a descrição pode ecoar dados. */
const codigoErro = (corpo: Record<string, unknown>) =>
  typeof corpo.error === 'string' ? corpo.error.replace(/[^a-z_]/gi, '').slice(0, 60) : 'sem_codigo';

async function gravarRefresh(caminho: string, refreshToken: string): Promise<void> {
  await mkdir(dirname(caminho), { recursive: true, mode: 0o700 });
  const temporario = `${caminho}.tmp`;
  await writeFile(temporario, JSON.stringify({ refresh_token: refreshToken }), { mode: 0o600 });
  await chmod(temporario, 0o600);
  await rename(temporario, caminho); // escrita atômica
}

export class TokenGraphArquivo {
  constructor(
    private readonly caminho: string,
    private readonly clientId: string,
    private readonly tenant: string = 'common',
    private readonly fetchImpl: FetchLike = fetchPadrao,
  ) {}

  async obter(): Promise<string> {
    let refresh: unknown;
    try { refresh = (JSON.parse(await readFile(this.caminho, 'utf8')) as { refresh_token?: unknown }).refresh_token; }
    catch { refresh = undefined; }
    if (typeof refresh !== 'string' || !refresh) {
      throw new Error(`Sem token do Graph em ${this.caminho}: rode "npx tsx cli/graph-login.ts" uma vez.`);
    }
    const { ok, status, corpo } = await postForm(this.fetchImpl, urlLogin(this.tenant, 'token'), {
      grant_type: 'refresh_token', client_id: this.clientId, refresh_token: refresh, scope: ESCOPO_GRAPH,
    });
    if (!ok || typeof corpo.access_token !== 'string') {
      throw new Error(`Token do Graph recusado (HTTP ${status}, ${codigoErro(corpo)}); invalid_grant pede novo graph-login.`);
    }
    if (typeof corpo.refresh_token === 'string' && corpo.refresh_token !== refresh) {
      await gravarRefresh(this.caminho, corpo.refresh_token);
    }
    return corpo.access_token;
  }
}

export interface OpcoesLogin {
  clientId: string;
  tenant: string;
  caminho: string;
  fetchImpl?: FetchLike;
  avisar?: (mensagem: string) => void;
  esperar?: (ms: number) => Promise<void>;
}

/** Login único por código de dispositivo (RFC 8628): sem senha no terminal. */
export async function loginPorCodigoDeDispositivo(opcoes: OpcoesLogin): Promise<void> {
  const fetchImpl = opcoes.fetchImpl ?? fetchPadrao;
  const avisar = opcoes.avisar ?? ((m: string) => console.error(m));
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const inicio = await postForm(fetchImpl, urlLogin(opcoes.tenant, 'devicecode'), {
    client_id: opcoes.clientId, scope: ESCOPO_GRAPH,
  });
  if (!inicio.ok || typeof inicio.corpo.device_code !== 'string') {
    throw new Error(`Código de dispositivo recusado (HTTP ${inicio.status}, ${codigoErro(inicio.corpo)}).`);
  }
  avisar(String(inicio.corpo.message ?? 'Abra https://microsoft.com/devicelogin e digite o código.'));
  let intervalo = (typeof inicio.corpo.interval === 'number' ? inicio.corpo.interval : 5) * 1000;
  const prazo = Date.now() + (typeof inicio.corpo.expires_in === 'number' ? inicio.corpo.expires_in : 900) * 1000;
  for (;;) {
    await esperar(intervalo);
    const { ok, status, corpo } = await postForm(fetchImpl, urlLogin(opcoes.tenant, 'token'), {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      client_id: opcoes.clientId, device_code: inicio.corpo.device_code,
    });
    if (ok && typeof corpo.refresh_token === 'string') {
      await gravarRefresh(opcoes.caminho, corpo.refresh_token);
      return;
    }
    const erro = codigoErro(corpo);
    if (erro === 'authorization_pending' && Date.now() < prazo) continue;
    if (erro === 'slow_down' && Date.now() < prazo) { intervalo += 5000; continue; }
    throw new Error(`Login do Graph não concluído (HTTP ${status}, ${erro}).`);
  }
}
