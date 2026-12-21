import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

const SHA = /^[0-9a-f]{40}$/;
const MAX_TOTAL = 100_000_000;
export function caminhoSnapshotSeguro(path: string): boolean {
  return Boolean(path && path.length <= 1024 && !/[\\:\x00-\x1f\x7f]/.test(path) && path.split('/').every(p => p && p !== '.' && p !== '..' && p.toLowerCase() !== '.git'));
}

export async function materializarSnapshot(repo: string, dir: string, sha: string, forbidden: (name: string) => boolean): Promise<void> {
  if (!SHA.test(sha)) throw new Error('SHA de snapshot inválido.');
  const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args], { maxBuffer: MAX_TOTAL, timeout: 30_000, stdio: ['ignore','pipe','ignore'] });
  if (git('rev-parse','--verify',sha + '^{commit}').toString().trim() !== sha) throw new Error('Snapshot não encontrado no Git local.');
  const rows = git('ls-tree','-r','-z',sha).toString('utf8').split('\0').filter(Boolean);
  let bytes = 0;
  for (const row of rows) {
    const tab = row.indexOf('\t');
    const [mode,type,oid] = row.slice(0,tab).split(' ');
    const path = row.slice(tab+1);
    if (!caminhoSnapshotSeguro(path) || path.split('/').some(forbidden) || type !== 'blob' || !['100644','100755'].includes(mode) || !SHA.test(oid)) throw new Error('Snapshot contém entrada não permitida.');
    const dest = resolve(dir,path);
    if (!dest.startsWith(resolve(dir)+sep)) throw new Error('Entrada fora do snapshot.');
    const size = Number(git('cat-file','-s',oid).toString());
    if (!Number.isSafeInteger(size) || size < 0 || bytes + size > MAX_TOTAL) throw new Error('Snapshot acima do limite.');
    const body = git('cat-file','blob',oid);
    if (body.length !== size) throw new Error('Snapshot inconsistente.');
    bytes += size;
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, body, { flag:'wx',mode: mode==='100755'?0o755:0o644 });
  }
}
