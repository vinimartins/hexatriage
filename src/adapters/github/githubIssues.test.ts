import assert from 'node:assert/strict';
import test from 'node:test';
import { GitHubIssues, MARCADOR_DO_DOSSIE } from './githubIssues';

type Rota = (url: URL, init: RequestInit) => unknown;

function cliente(rota: Rota) {
  const chamadas: Array<{ metodo: string; caminho: string }> = [];
  const issues = new GitHubIssues('dono', 'repo', 'token-secreto', async (url, init) => {
    const destino = new URL(url);
    chamadas.push({ metodo: init.method ?? 'GET', caminho: destino.pathname });
    const corpo = rota(destino, init);
    return corpo === undefined ? new Response('token-secreto', { status: 403 }) : Response.json(corpo);
  });
  return { issues, chamadas };
}

const issue = (number: number, extra = {}) => ({
  number, title: `t${number}`, body: null, labels: [{ name: 'bug' }], created_at: '2026-12-01T00:00:00Z', html_url: 'u', ...extra,
});

test('lê todas as páginas, ignora pull requests e só faz GET', async () => {
  const { issues, chamadas } = cliente((url) =>
    url.searchParams.get('page') === '1'
      ? Array.from({ length: 100 }, (_, i) => issue(i + 1, i === 0 ? { pull_request: {} } : {}))
      : [issue(101)]
  );
  const abertos = await issues.abertos();
  assert.equal(abertos.length, 100);
  assert.equal(abertos[0].corpo, '');
  assert.ok(chamadas.every((c) => c.metodo === 'GET'));
});

test('erro da API não expõe o token nem a resposta', async () => {
  await assert.rejects(cliente(() => undefined).issues.abertos(), (e: Error) => /403/.test(e.message) && !/secreto/.test(e.message));
});

test('atualiza só o comentário da própria conta; o marcador copiado por outra pessoa não conta', async () => {
  const rota = (login: string): Rota => (url, init) => {
    if (url.pathname === '/user') return { login: 'robo' };
    if (init.method === 'GET') return [{ id: 5, body: `${MARCADOR_DO_DOSSIE}\nantigo`, html_url: 'u', user: { login } }];
    return { id: 5, html_url: 'u', user: { login: 'robo' } };
  };
  const proprio = cliente(rota('robo'));
  assert.equal((await proprio.issues.publicarDossie(1, 'novo')).atualizado, true);
  assert.deepEqual(proprio.chamadas.at(-1), { metodo: 'PATCH', caminho: '/repos/dono/repo/issues/comments/5' });
  const alheio = cliente(rota('outra'));
  assert.equal((await alheio.issues.publicarDossie(1, 'novo')).atualizado, false);
  assert.equal(alheio.chamadas.at(-1)?.metodo, 'POST');
});

test('comentários: marca quem é da equipe e ignora vazios e dossiês desta ferramenta', async () => {
  const comentario = (body: string | null, author_association: string) => ({
    id: 1, body, author_association, created_at: '2026-12-02T00:00:00Z', html_url: 'u', user: { login: 'x' },
  });
  const { issues, chamadas } = cliente(() => [
    comentario('Entregue no PR 7.', 'OWNER'),
    comentario('Também acontece comigo.', 'NONE'),
    comentario(`${MARCADOR_DO_DOSSIE}\n# dossiê`, 'OWNER'),
    comentario(null, 'OWNER'),
  ]);
  assert.deepEqual(await issues.comentarios(3), [
    { criadoEm: '2026-12-02T00:00:00Z', corpo: 'Entregue no PR 7.', daEquipe: true },
    { criadoEm: '2026-12-02T00:00:00Z', corpo: 'Também acontece comigo.', daEquipe: false },
  ]);
  assert.deepEqual(chamadas, [{ metodo: 'GET', caminho: '/repos/dono/repo/issues/3/comments' }]);
});

test('pull requests abertos saem da mesma leitura das issues', async () => {
  const { issues, chamadas } = cliente(() => [issue(1), issue(2, { pull_request: {}, draft: true, body: 'Refs #1' })]);
  assert.deepEqual((await issues.abertos()).map((i) => i.numero), [1]);
  assert.deepEqual(await issues.pullRequestsAbertos(), [{ numero: 2, titulo: 't2', corpo: 'Refs #1', rascunho: true }]);
  assert.equal(chamadas.length, 1);
});
