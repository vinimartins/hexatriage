import { execFileSync } from 'node:child_process';
import { mkdir, realpath, symlink, writeFile } from 'node:fs/promises';
import { dirname, posix, resolve, sep } from 'node:path';

const SHA = /^[0-9a-f]{40}$/;
export const LIMITE_SNAPSHOT_PADRAO = 100_000_000;
/** Conteúdo lido por chamada ao Git; um arquivo maior que isto vai sozinho. */
const LOTE_MAXIMO = 32_000_000;
const TEMPO_GIT_MS = 60_000;

interface Entrada {
  mode: string;
  oid: string;
  size: number;
  path: string;
}

export interface SnapshotOptions {
  /** Nome de arquivo ou pasta que nunca entra no workspace (segredos, build). */
  excluir: (nome: string) => boolean;
  maxBytes?: number;
}

export function caminhoSnapshotSeguro(path: string): boolean {
  return Boolean(path && path.length <= 1024 && !/[\\\x00-\x1f\x7f]/.test(path) && path.split('/').every(p => p && p !== '.' && p !== '..' && p.toLowerCase() !== '.git'));
}

function emMb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function executarGit(repo: string, args: string[], maxBuffer: number, input?: string): Buffer {
  return execFileSync('git', ['-C', repo, ...args], {
    maxBuffer,
    timeout: TEMPO_GIT_MS,
    input: input ?? '',
    stdio: ['pipe', 'pipe', 'ignore'],
  });
}

function listarEntradas(repo: string, sha: string, excluir: SnapshotOptions['excluir']): Entrada[] {
  const linhas = executarGit(repo, ['ls-tree', '-r', '-l', '-z', sha], 100_000_000).toString('utf8').split('\0').filter(Boolean);
  const entradas: Entrada[] = [];
  for (const linha of linhas) {
    const tab = linha.indexOf('\t');
    const [mode, type, oid, tamanho] = linha.slice(0, tab).split(/ +/);
    const path = linha.slice(tab + 1);
    const size = Number(tamanho);
    if (!caminhoSnapshotSeguro(path) || type !== 'blob' || !['100644', '100755', '120000'].includes(mode) || !SHA.test(oid)) {
      throw new Error('Snapshot contém entrada não permitida.');
    }
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('Snapshot inconsistente.');
    if (path.split('/').some(excluir)) continue;
    entradas.push({ mode, oid, size, path });
  }
  return entradas;
}

/** Lê os blobs em lotes, com um processo do Git por lote, e confere identidade e tamanho. */
function* lerBlobs(repo: string, entradas: Entrada[]): Generator<[Entrada, Buffer]> {
  let inicio = 0;
  while (inicio < entradas.length) {
    let fim = inicio;
    let bytes = 0;
    while (fim < entradas.length && (fim === inicio || bytes + entradas[fim].size <= LOTE_MAXIMO)) bytes += entradas[fim++].size;
    const lote = entradas.slice(inicio, fim);
    const saida = executarGit(repo, ['cat-file', '--batch'], bytes + lote.length * 128, lote.map(e => `${e.oid}\n`).join(''));
    let pos = 0;
    for (const entrada of lote) {
      const quebra = saida.indexOf(10, pos);
      const conteudo = quebra + 1;
      const final = conteudo + entrada.size;
      if (quebra < 0 || saida.toString('utf8', pos, quebra) !== `${entrada.oid} blob ${entrada.size}` || saida[final] !== 10) {
        throw new Error('Snapshot inconsistente.');
      }
      yield [entrada, saida.subarray(conteudo, final)];
      pos = final + 1;
    }
    inicio = fim;
  }
}

function destinoNoSnapshot(raiz: string, path: string): string {
  const destino = resolve(raiz, path);
  if (!destino.startsWith(raiz + sep)) throw new Error('Entrada fora do snapshot.');
  return destino;
}

/**
 * Copia para `dir` os arquivos do commit, lidos dos objetos Git locais.
 * Links são criados por último, para nenhuma escrita passar por eles, e só valem
 * se o destino final existir dentro do snapshot.
 */
export async function materializarSnapshot(repo: string, dir: string, sha: string, options: SnapshotOptions): Promise<void> {
  if (!SHA.test(sha)) throw new Error('SHA de snapshot inválido.');
  if (executarGit(repo, ['rev-parse', '--verify', `${sha}^{commit}`], 1_000).toString().trim() !== sha) throw new Error('Snapshot não encontrado no Git local.');

  const maximo = options.maxBytes ?? LIMITE_SNAPSHOT_PADRAO;
  const entradas = listarEntradas(repo, sha, options.excluir);
  const total = entradas.reduce((soma, e) => soma + e.size, 0);
  if (total > maximo) throw new Error(`Snapshot acima do limite: ${emMb(total)}, máximo ${emMb(maximo)} (sandbox.maxSnapshotMb).`);

  const raiz = await realpath(dir);
  const links: { path: string; destino: string; alvo: string }[] = [];
  for (const [entrada, conteudo] of lerBlobs(repo, entradas)) {
    const destino = destinoNoSnapshot(raiz, entrada.path);
    if (entrada.mode === '120000') {
      links.push({ path: entrada.path, destino, alvo: conteudo.toString('utf8') });
      continue;
    }
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, conteudo, { flag: 'wx', mode: entrada.mode === '100755' ? 0o755 : 0o644 });
  }

  for (const { path, destino, alvo } of links) {
    if (!alvo || posix.isAbsolute(alvo) || /[\\\x00-\x1f\x7f]/.test(alvo)) throw new Error(`Link do snapshot não permitido: ${path}.`);
    await mkdir(dirname(destino), { recursive: true });
    await symlink(alvo, destino);
  }
  // Só com todos os links criados dá para seguir as cadeias até o destino real.
  for (const { path, destino } of links) {
    const real = await realpath(destino).catch(() => undefined);
    if (!real?.startsWith(raiz + sep)) throw new Error(`Link do snapshot não permitido: ${path}.`);
  }
}
