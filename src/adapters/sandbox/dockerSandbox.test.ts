import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DockerRunner, DockerSandboxOps, ehSegredo, IMAGEM_PADRAO } from './dockerSandbox';
import { SandboxRunner } from './sandboxRunner';

async function projetoDeExemplo(): Promise<string> {
  const raiz = await mkdtemp(join(tmpdir(), 'hexa-projeto-'));
  await mkdir(join(raiz, 'src'), { recursive: true });
  await writeFile(join(raiz, 'package.json'), JSON.stringify({ name: 'x', private: true, scripts: { test: 'node --test' } }));
  await writeFile(join(raiz, 'src', 'a.test.js'), "const t=require('node:test');const a=require('node:assert');t('ok',()=>a.equal(1,1));\n");
  await writeFile(join(raiz, '.env'), 'SEGREDO=nao-copiar\n');
  await writeFile(join(raiz, '.env.example'), 'EXEMPLO=sim\n');
  await writeFile(join(raiz, '.npmrc'), '//registry.example/:_authToken=nao-copiar\n');
  await mkdir(join(raiz, '.git'), { recursive: true });
  await writeFile(join(raiz, '.git', 'HEAD'), 'ref');
  return raiz;
}

test('classificação de segredos: .env e chaves são segredos, .env.example não', () => {
  assert.equal(ehSegredo('.env'), true);
  assert.equal(ehSegredo('.env.production'), true);
  assert.equal(ehSegredo('.dev.vars'), true);
  assert.equal(ehSegredo('server.key'), true);
  assert.equal(ehSegredo('.npmrc'), true);
  assert.equal(ehSegredo('.netrc'), true);
  assert.equal(ehSegredo('.git-credentials'), true);
  assert.equal(ehSegredo('.yarnrc.yml'), true);
  assert.equal(ehSegredo('id_ed25519'), true);
  assert.equal(ehSegredo('release.jks'), true);
  assert.equal(ehSegredo('.env.example'), false);
  assert.equal(ehSegredo('index.ts'), false);
});

test('argumentos do docker: sem rede, sem capacidades, limites e só o workspace montado', async () => {
  const chamadas: string[][] = [];
  const runner: DockerRunner = async (args) => {
    chamadas.push(args);
    return { exitCode: 0, output: 'ok', timedOut: false };
  };
  const projeto = await projetoDeExemplo();
  const ops = new DockerSandboxOps({ projectDir: projeto, runner, workRoot: tmpdir() });
  const dir = await ops.prepareWorkspace();
  try {
    await ops.runTests(dir, ['npm', 'test'], 60_000);
    const args = chamadas[0];
    const par = (flag: string, valor: string) => args[args.indexOf(flag) + 1] === valor;
    assert.equal(par('--network', 'none'), true);
    assert.ok(args.includes('--read-only'));
    assert.equal(par('--cap-drop', 'ALL'), true);
    assert.equal(par('--security-opt', 'no-new-privileges'), true);
    assert.equal(par('--memory', '1g'), true);
    assert.equal(par('--cpus', '1'), true);
    assert.equal(par('--pids-limit', '256'), true);
    assert.equal(par('--user', '1000:1000'), true);
    assert.ok(args.some((a) => a.startsWith('/tmp:rw')));
    assert.equal(par('--tmpfs', '/tmp:rw,size=256m'), true);
    assert.ok(args.includes(IMAGEM_PADRAO));
    assert.ok(args.includes(`${dir}:/work`));
    assert.ok(!args.some((a) => a.includes(projeto)), 'projeto original não é montado');
    assert.deepEqual(args.slice(-2), ['npm', 'test']);
  } finally {
    await ops.removeWorkspace(dir);
    await rm(projeto, { recursive: true, force: true });
  }
});

test('cópia do workspace não leva .env, .git nem o original é alterado', async () => {
  const projeto = await projetoDeExemplo();
  const ops = new DockerSandboxOps({ projectDir: projeto, runner: async () => ({ exitCode: 0, output: '', timedOut: false }), workRoot: tmpdir() });
  const dir = await ops.prepareWorkspace();
  try {
    await access(join(dir, 'package.json'));
    await assert.rejects(access(join(dir, '.env')));
    await assert.rejects(access(join(dir, '.npmrc')));
    await assert.rejects(access(join(dir, '.git')));
    await access(join(dir, '.env.example'));
    await ops.writeFile(dir, 'src/a.test.js', 'alterado');
    assert.equal(await readFile(join(projeto, 'src', 'a.test.js'), 'utf8').then((t) => t.includes('alterado')), false);
  } finally {
    await ops.removeWorkspace(dir);
    await rm(projeto, { recursive: true, force: true });
  }
});

test('escrita fora do workspace e remoção fora da área da sandbox são recusadas', async () => {
  const projeto = await projetoDeExemplo();
  const ops = new DockerSandboxOps({ projectDir: projeto, runner: async () => ({ exitCode: 0, output: '', timedOut: false }), workRoot: tmpdir() });
  const dir = await ops.prepareWorkspace();
  try {
    await assert.rejects(ops.writeFile(dir, '../escapa.txt', 'x'), /inseguro/);
    await assert.rejects(ops.removeWorkspace(projeto), /recusada/);
  } finally {
    await ops.removeWorkspace(dir);
    await rm(projeto, { recursive: true, force: true });
  }
});

test('timeout é repassado como falha ao SandboxRunner', async () => {
  const projeto = await projetoDeExemplo();
  const runner: DockerRunner = async () => ({ exitCode: 137, output: '', timedOut: true });
  const ops = new DockerSandboxOps({ projectDir: projeto, runner, workRoot: tmpdir() });
  try {
    const r = await new SandboxRunner(ops, { testCommand: ['npm', 'test'], timeoutMs: 1000 }).verify([
      { path: 'src/a.test.js', content: 'x' },
    ]);
    assert.equal(r.passed, false);
    assert.match(r.summary, /tempo limite/);
  } finally {
    await rm(projeto, { recursive: true, force: true });
  }
});

function dockerDisponivel(): boolean {
  try {
    execFileSync('docker', ['image', 'inspect', IMAGEM_PADRAO], { stdio: 'ignore', timeout: 15_000 });
    return true;
  } catch {
    return false;
  }
}

// Smoke real: só roda com HEXATRIAGE_SMOKE_DOCKER=1 (o CI define). Depende de um host com disco
// saudável; em máquina sobrecarregada o container leva minutos e o teste não diz nada sobre o código.
const smokeHabilitado = process.env.HEXATRIAGE_SMOKE_DOCKER === '1';
test('smoke real: testes do projeto passam dentro do container', { skip: !smokeHabilitado && 'defina HEXATRIAGE_SMOKE_DOCKER=1' || (!dockerDisponivel() && 'docker ou imagem ausentes') }, async () => {
  const projeto = await projetoDeExemplo();
  const ops = new DockerSandboxOps({ projectDir: projeto, workRoot: tmpdir() });
  try {
    const r = await new SandboxRunner(ops, { testCommand: ['npm', 'test'], timeoutMs: 120_000 }).verify([
      { path: 'src/a.test.js', content: "const t=require('node:test');const a=require('node:assert');t('novo',()=>a.equal(2,2));\n" },
    ]);
    assert.equal(r.passed, true, r.summary);
  } finally {
    await rm(projeto, { recursive: true, force: true });
  }
});
