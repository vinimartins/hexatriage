import test from 'node:test';
import assert from 'node:assert/strict';
import { runTriage } from '../../core/usecases/runTriage';
import { createLanguageModelPort } from '../llm/patchPort';
import { SandboxRunner, SandboxOps } from '../sandbox/sandboxRunner';
import { GitHubAdapter, FetchLike } from '../github/githubAdapter';
import { redatorDeDemonstracao } from '../../testing/fakesTriagem';

const CPF = '111.444.777-35';
const TOKEN = 'teste-'.repeat(5);
const conteudoOriginal = 'export const total = 0;';

/** GitHub de mentira com o mínimo para o fluxo: lê o arquivo, cria branch, grava e abre PR. */
function githubFalso() {
  const rotas: string[] = [];
  const fetch: FetchLike = async (url, init) => {
    const metodo = String(init.method);
    const caminho = new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    rotas.push(`${metodo} ${caminho}`);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (metodo === 'GET' && caminho.startsWith('/contents/')) {
      return json({ encoding: 'base64', content: Buffer.from(conteudoOriginal).toString('base64') });
    }
    if (metodo === 'GET' && caminho.startsWith('/git/ref/heads/')) return json({ object: { sha: 'c0' } });
    if (metodo === 'GET' && caminho.startsWith('/git/commits/')) return json({ tree: { sha: 't0' } });
    if (metodo === 'POST' && caminho === '/git/refs') return json({}, 201);
    if (metodo === 'POST' && caminho === '/git/blobs') return json({ sha: 'b1' }, 201);
    if (metodo === 'POST' && caminho === '/git/trees') return json({ sha: 't1' }, 201);
    if (metodo === 'POST' && caminho === '/git/commits') return json({ sha: 'c1' }, 201);
    if (metodo === 'PATCH' && caminho.startsWith('/git/refs/heads/')) return json({});
    if (metodo === 'POST' && caminho === '/pulls') {
      return json({ html_url: 'https://github.example/pull/9', draft: true }, 201);
    }
    return json({ message: 'rota desconhecida' }, 404);
  };
  return { rotas, fetch };
}

function sandboxFalsa(exitCode: number): SandboxOps {
  return {
    prepareWorkspace: async () => '/tmp/ws-integracao',
    writeFile: async () => {},
    runTests: async () => ({ exitCode, output: exitCode === 0 ? 'ok' : 'falhou' }),
    removeWorkspace: async () => {},
  };
}

function montarPipeline(options: { respostaPatch: string; exitCodeSandbox: number }) {
  const gh = githubFalso();
  const github = new GitHubAdapter({ owner: 'dono', repo: 'repo', token: TOKEN, fetch: gh.fetch, defaultRef: 'main' });
  const modelo = createLanguageModelPort({
    diagnoser: {
      async diagnose() {
        return { rootCause: 'soma com itens repetidos', blastRadiusFiles: ['src/totais.ts'] };
      },
    },
    complete: async () => options.respostaPatch,
    redact: redatorDeDemonstracao,
  });
  return {
    gh,
    deps: {
      tickets: {
        async fetchTicket() {
          return { id: 'INT-1', title: 'Total duplicado', description: `Cliente ${CPF} viu o dobro` };
        },
      },
      repository: github,
      model: modelo,
      sandbox: new SandboxRunner(sandboxFalsa(options.exitCodeSandbox), { testCommand: ['npm', 'test'] }),
      pullRequests: github,
      redact: redatorDeDemonstracao,
    },
  };
}

test('fluxo completo com adaptadores reais e dublês de rede abre rascunho de PR', async () => {
  const respostaPatch = JSON.stringify({ files: [{ path: 'src/totais.ts', content: 'export const total = 1;' }] });
  const { gh, deps } = montarPipeline({ respostaPatch, exitCodeSandbox: 0 });

  const resultado = await runTriage({ ticketId: 'INT-1', candidatePaths: ['src/totais.ts'] }, deps);

  assert.equal(resultado.status, 'pr_opened');
  if (resultado.status === 'pr_opened') {
    assert.equal(resultado.url, 'https://github.example/pull/9');
    assert.equal(resultado.draft.draft, true);
    assert.doesNotMatch(resultado.draft.body, /111\.444\.777-35/);
  }
  assert.ok(gh.rotas.includes('POST /pulls'));
  assert.ok(gh.rotas.every((r) => !/merge/i.test(r)), 'nenhuma rota de merge');
});

test('sandbox reprovando em todas as tentativas escala e não abre PR', async () => {
  const respostaPatch = JSON.stringify({ files: [{ path: 'src/totais.ts', content: 'x' }] });
  const { gh, deps } = montarPipeline({ respostaPatch, exitCodeSandbox: 1 });

  const resultado = await runTriage({ ticketId: 'INT-1', candidatePaths: ['src/totais.ts'] }, deps);

  assert.equal(resultado.status, 'escalated');
  assert.ok(!gh.rotas.includes('POST /pulls'));
  assert.ok(!gh.rotas.includes('POST /git/refs'), 'nenhuma branch criada');
});

test('token não aparece em nenhum erro do fluxo', async () => {
  const github = new GitHubAdapter({
    owner: 'dono',
    repo: 'repo',
    token: TOKEN,
    fetch: async () => new Response(JSON.stringify({ message: TOKEN }), { status: 500 }),
  });
  await assert.rejects(github.createBranch('b', 'main'), (error: unknown) => {
    assert.doesNotMatch(String((error as Error).message), new RegExp(TOKEN));
    return true;
  });
});
