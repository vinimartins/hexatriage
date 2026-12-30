import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubAdapter, GitHubError, FetchLike, caminhoDeRepositorioSeguro, refSegura } from './githubAdapter';

const TOKEN = 'teste-'.repeat(5);

type Chamada = { metodo: string; url: string; corpo?: unknown };

/** Dublê de GitHub: responde por rota e registra cada chamada. */
function dublê(respostas: Record<string, { status?: number; body?: unknown }>) {
  const chamadas: Chamada[] = [];
  const fetch: FetchLike = async (url, init) => {
    const metodo = String(init.method);
    const corpo = init.body ? JSON.parse(String(init.body)) : undefined;
    chamadas.push({ metodo, url, corpo });
    const chave = `${metodo} ${new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '')}`;
    const resposta = respostas[chave] ?? respostas[`${metodo} *`];
    if (!resposta) return new Response('{}', { status: 599 });
    return new Response(JSON.stringify(resposta.body ?? {}), { status: resposta.status ?? 200 });
  };
  return { chamadas, fetch };
}

function adaptador(fetch: FetchLike) {
  return new GitHubAdapter({ owner: 'dono', repo: 'repo', token: TOKEN, fetch, defaultRef: 'main' });
}

test('readFile decodifica o conteúdo base64 do arquivo', async () => {
  const conteudo = 'export const a = 1;';
  const { fetch, chamadas } = dublê({
    'GET /contents/src/a.ts': { body: { encoding: 'base64', content: Buffer.from(conteudo).toString('base64') } },
  });
  assert.equal(await adaptador(fetch).readFile('src/a.ts'), conteudo);
  assert.match(chamadas[0].url, /ref=main$/);
});

test('createBranch cria a referência a partir do SHA da base', async () => {
  const { fetch, chamadas } = dublê({
    'GET /git/ref/heads/main': { body: { object: { sha: 'abc123' } } },
    'POST /git/refs': { status: 201, body: {} },
  });
  await adaptador(fetch).createBranch('hexatriage/ch-1', 'main');
  const criacao = chamadas.find((c) => c.metodo === 'POST');
  assert.deepEqual(criacao?.corpo, { ref: 'refs/heads/hexatriage/ch-1', sha: 'abc123' });
});

test('commitFiles cria blobs, árvore, commit e atualiza a referência sem force', async () => {
  const { fetch, chamadas } = dublê({
    'GET /git/ref/heads/hexatriage/ch-1': { body: { object: { sha: 'c0' } } },
    'GET /git/commits/c0': { body: { tree: { sha: 't0' } } },
    'POST /git/blobs': { body: { sha: 'b1' } },
    'POST /git/trees': { body: { sha: 't1' } },
    'POST /git/commits': { body: { sha: 'c1' } },
    'PATCH /git/refs/heads/hexatriage/ch-1': { body: {} },
  });
  await adaptador(fetch).commitFiles('hexatriage/ch-1', [{ path: 'src/a.ts', content: 'x' }], 'fix: teste');

  const arvore = chamadas.find((c) => c.url.endsWith('/git/trees'));
  assert.deepEqual(arvore?.corpo, {
    base_tree: 't0',
    tree: [{ path: 'src/a.ts', mode: '100644', type: 'blob', sha: 'b1' }],
  });
  const ref = chamadas.find((c) => c.metodo === 'PATCH');
  assert.deepEqual(ref?.corpo, { sha: 'c1', force: false });
});

test('openPullRequest envia rascunho e recusa resposta que não seja rascunho', async () => {
  const ok = dublê({ 'POST /pulls': { status: 201, body: { html_url: 'https://github.com/x/pull/1', draft: true } } });
  const resultado = await adaptador(ok.fetch).openPullRequest({
    branch: 'hexatriage/ch-1',
    baseRef: 'main',
    title: 't',
    body: 'b',
    draft: true,
  });
  assert.equal(resultado.url, 'https://github.com/x/pull/1');
  assert.equal((ok.chamadas[0].corpo as { draft: boolean }).draft, true);

  const naoRascunho = dublê({ 'POST /pulls': { status: 201, body: { html_url: 'u', draft: false } } });
  await assert.rejects(
    adaptador(naoRascunho.fetch).openPullRequest({ branch: 'b', baseRef: 'main', title: 't', body: 'b', draft: true }),
    /não criou o PR como rascunho/
  );
});

test('recusa tentar abrir PR que não seja rascunho, antes de qualquer chamada', async () => {
  const { fetch, chamadas } = dublê({});
  await assert.rejects(
    adaptador(fetch).openPullRequest({ branch: 'b', baseRef: 'main', title: 't', body: 'b', draft: false as never }),
    /Somente rascunho/
  );
  assert.equal(chamadas.length, 0);
});

test('erro do GitHub não ecoa o token', async () => {
  const { fetch } = dublê({ 'GET /git/ref/heads/main': { status: 401, body: { message: `token ${TOKEN} inválido` } } });
  await assert.rejects(adaptador(fetch).createBranch('b', 'main'), (error: unknown) => {
    assert.ok(error instanceof GitHubError);
    assert.equal(error.status, 401);
    assert.doesNotMatch(error.message, new RegExp(TOKEN));
    return true;
  });
});

test('nenhuma rota de merge é chamada pelo adaptador', async () => {
  const { fetch, chamadas } = dublê({
    'GET /git/ref/heads/main': { body: { object: { sha: 'x' } } },
    'POST /git/refs': { status: 201, body: {} },
    'POST /pulls': { status: 201, body: { html_url: 'u', draft: true } },
  });
  const a = adaptador(fetch);
  await a.createBranch('b', 'main');
  await a.openPullRequest({ branch: 'b', baseRef: 'main', title: 't', body: 'b', draft: true });
  assert.ok(chamadas.every((c) => !/merge/i.test(c.url) && c.metodo !== 'PUT'));
});

test('readFile recusa traversal antes de qualquer chamada de rede', async () => {
  const { fetch, chamadas } = dublê({});
  for (const path of ['../../user/repos', '/etc/passwd', 'src/../segredo.ts', 'src//a.ts', 'C:/x']) {
    await assert.rejects(adaptador(fetch).readFile(path), /inseguro/);
  }
  assert.equal(chamadas.length, 0);
});

test('readFile recusa arquivo acima de 1 MB', async () => {
  const grande = Buffer.alloc(1_000_001, 'a').toString('base64');
  const { fetch } = dublê({
    'GET /contents/src/grande.bin': { body: { encoding: 'base64', content: grande } },
  });
  await assert.rejects(adaptador(fetch).readFile('src/grande.bin'), /1 MB/);
});

test('commitFiles valida caminhos e branch antes de qualquer chamada', async () => {
  const { fetch, chamadas } = dublê({});
  await assert.rejects(
    adaptador(fetch).commitFiles('b', [{ path: '../fora.ts', content: 'x' }], 'msg'),
    /inseguro/
  );
  await assert.rejects(
    adaptador(fetch).commitFiles('b..x', [{ path: 'src/a.ts', content: 'x' }], 'msg'),
    /referência insegur/i
  );
  assert.equal(chamadas.length, 0);
});

test('createBranch e openPullRequest recusam referência inválida sem rede', async () => {
  const { fetch, chamadas } = dublê({});
  await assert.rejects(adaptador(fetch).createBranch('feat~1', 'main'), /referência insegur/i);
  await assert.rejects(
    adaptador(fetch).openPullRequest({ branch: 'feat..x', baseRef: 'main', title: 't', body: 'b', draft: true }),
    /Referência insegura/
  );
  assert.equal(chamadas.length, 0);
});

test('helpers de caminho e ref recusam as formas perigosas', () => {
  assert.equal(caminhoDeRepositorioSeguro('src/a.ts'), true);
  assert.equal(caminhoDeRepositorioSeguro('src/../a.ts'), false);
  assert.equal(caminhoDeRepositorioSeguro('src//a.ts'), false);
  assert.equal(caminhoDeRepositorioSeguro('/a.ts'), false);
  assert.equal(refSegura('hexatriage/ch-1'), true);
  assert.equal(refSegura('feat~1'), false);
  assert.equal(refSegura('a..b'), false);
  assert.equal(refSegura('a.lock'), false);
  assert.equal(refSegura('/a'), false);
});

test('base fixada usa SHA na leitura e recusa branch se base mudou', async () => {
  const base='a'.repeat(40), changed='b'.repeat(40);
  const {fetch,chamadas}=dublê({
    'GET /contents/src/a.ts':{body:{encoding:'base64',content:'eA=='}},
    'GET /git/ref/heads/main':{body:{object:{sha:changed}}}
  });
  const adapter=new GitHubAdapter({owner:'dono',repo:'repo',token:TOKEN,fetch,pinnedSha:base});
  assert.equal(await adapter.readFile('src/a.ts'),'x');
  assert.match(chamadas[0].url,new RegExp('ref='+base+'$'));
  await assert.rejects(adapter.createBranch('hexatriage/ch-1','main'),/Base mudou/);
  assert.ok(chamadas.every(c=>c.metodo==='GET'));
});
