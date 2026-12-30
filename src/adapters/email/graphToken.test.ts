import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loginPorCodigoDeDispositivo, TokenGraphArquivo } from './graphToken';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

test('troca o refresh token, devolve o access token e grava o refresh rotacionado com permissão 600', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'graph-'));
  const caminho = join(dir, 'token.json');
  await writeFile(caminho, JSON.stringify({ refresh_token: 'r1' }));
  const corpos: string[] = [];
  const token = new TokenGraphArquivo(caminho, 'cliente-1', 'consumers', async (url, init) => {
    assert.equal(url, 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token');
    corpos.push(String(init?.body));
    return json({ access_token: 'a1', refresh_token: 'r2', expires_in: 3600 });
  });
  assert.equal(await token.obter(), 'a1');
  const corpo = new URLSearchParams(corpos[0]);
  assert.equal(corpo.get('grant_type'), 'refresh_token');
  assert.equal(corpo.get('refresh_token'), 'r1');
  assert.equal(corpo.get('client_id'), 'cliente-1');
  assert.match(corpo.get('scope') ?? '', /Mail\.Read/);
  assert.equal(JSON.parse(await readFile(caminho, 'utf8')).refresh_token, 'r2');
  assert.equal((await stat(caminho)).mode & 0o777, 0o600);
});

test('sem arquivo de token, pede o login; recusa do servidor não vaza o refresh token', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'graph-'));
  const ausente = new TokenGraphArquivo(join(dir, 'nao-existe.json'), 'c', 'common', async () => json({}));
  await assert.rejects(() => ausente.obter(), /graph-login/);
  const caminho = join(dir, 'token.json');
  await writeFile(caminho, JSON.stringify({ refresh_token: 'segredo-r' }));
  const recusado = new TokenGraphArquivo(caminho, 'c', 'common', async () => json({ error: 'invalid_grant', error_description: 'expirou segredo-r' }, 400));
  await assert.rejects(() => recusado.obter(), (e: Error) => /invalid_grant/.test(e.message) && /HTTP 400/.test(e.message) && !e.message.includes('segredo-r'));
});

test('login por código de dispositivo: mostra a instrução, espera a autorização e grava o refresh token', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'graph-'));
  const caminho = join(dir, 'sub', 'token.json');
  const respostasToken = [
    json({ error: 'authorization_pending' }, 400),
    json({ error: 'slow_down' }, 400),
    json({ access_token: 'a', refresh_token: 'r-login' }),
  ];
  const avisos: string[] = [];
  const esperas: number[] = [];
  await loginPorCodigoDeDispositivo({
    clientId: 'c', tenant: 'consumers', caminho,
    fetchImpl: async (url) => url.endsWith('/devicecode')
      ? json({ device_code: 'dc', message: 'Acesse https://microsoft.com/devicelogin e digite ABC', interval: 5, expires_in: 900 })
      : respostasToken.shift()!,
    avisar: (m) => avisos.push(m),
    esperar: async (ms) => { esperas.push(ms); },
  });
  assert.deepEqual(avisos, ['Acesse https://microsoft.com/devicelogin e digite ABC']);
  assert.deepEqual(esperas, [5000, 5000, 10000]); // slow_down soma 5 s
  assert.equal(JSON.parse(await readFile(caminho, 'utf8')).refresh_token, 'r-login');
  assert.equal((await stat(caminho)).mode & 0o777, 0o600);
});

test('login recusado ou expirado falha sem gravar nada', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'graph-'));
  const caminho = join(dir, 'token.json');
  await assert.rejects(() => loginPorCodigoDeDispositivo({
    clientId: 'c', tenant: 'consumers', caminho,
    fetchImpl: async (url) => url.endsWith('/devicecode')
      ? json({ device_code: 'dc', message: 'm', interval: 1, expires_in: 900 })
      : json({ error: 'authorization_declined' }, 400),
    avisar: () => {}, esperar: async () => {},
  }), /authorization_declined/);
  await assert.rejects(() => stat(caminho));
});
