import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BuscaGit, gitNoDiretorio } from './buscaGit';

function repositorio(): string {
  const raiz = mkdtempSync(join(tmpdir(), 'hexatriage-busca-'));
  const git = (...args: string[]) => execFileSync('git', ['-C', raiz, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args], { stdio: 'ignore' });
  mkdirSync(join(raiz, 'src'));
  mkdirSync(join(raiz, 'docs'));
  writeFileSync(join(raiz, 'src/reserva.ts'), 'export const valorDaDiaria = 1;\n');
  writeFileSync(join(raiz, 'src/cliente_cadastro.sql'), 'select current_date;\n');
  writeFileSync(join(raiz, 'docs/nota.json'), '{"x":"valorDaDiaria"}\n');
  git('init', '-q', '-b', 'main');
  git('add', '.');
  git('commit', '-q', '-m', 'inicial');
  writeFileSync(join(raiz, '.env.json'), '{"segredo":"valorDaDiaria"}\n');
  return raiz;
}

test('busca no commit: acha por conteúdo, por nome e por caminho; ignora pasta excluída e arquivo não versionado', async () => {
  const raiz = repositorio();
  try {
    const busca = new BuscaGit(gitNoDiretorio(raiz), { ref: 'main', ignorar: ['docs'] });
    assert.deepEqual(await busca.localizar(['valordadiaria']), ['src/reserva.ts']);
    assert.deepEqual(await busca.localizar(['cadastro cliente']), ['src/cliente_cadastro.sql']);
    assert.equal((await busca.localizar(['valorDaDiaria', 'src/cliente_cadastro.sql']))[0], 'src/cliente_cadastro.sql');
    assert.deepEqual(await busca.localizar(['--open-files-in-pager=x']), []);
    assert.equal(await busca.existe('.env.json'), false);
    assert.equal(await busca.existe('src'), false);
    assert.deepEqual(await busca.existentes(['src', 'src/reserva.ts', 'sr', 'nada/aqui']), ['src', 'src/reserva.ts']);
    assert.deepEqual(await busca.ler(['src/reserva.ts', 'nao/existe.ts']), [
      { path: 'src/reserva.ts', content: 'export const valorDaDiaria = 1;\n' },
    ]);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('referência que pareça opção é recusada', () => {
  assert.throws(() => new BuscaGit(async () => ({ codigo: 0, saida: '' }), { ref: '--output=x' }), /inválida/);
});
