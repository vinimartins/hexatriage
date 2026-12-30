// Sandbox real com Docker para os testes do projeto aplicados a um patch.
// Garantias:
// - roda em cópia descartável do projeto, nunca no diretório original;
// - arquivos de segredo (.env*, .dev.vars, chaves) não são copiados;
// - container sem rede, sem capacidades Linux, sem privilégio extra, com limite de memória e processos;
// - timeout mata o container; o workspace é apagado mesmo em falha.
// Só o executável "docker" é chamado, com argumentos em lista (sem shell).

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cp, mkdir, mkdtemp, rm, writeFile, readFile, realpath, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, relative, resolve, sep, basename } from 'node:path';
import { materializarSnapshot } from './gitSnapshot';
import { caminhoSeguro, SandboxOps } from './sandboxRunner';

// Imagem fixada por digest (node:22-bookworm-slim em 2026-12-07). Trocar exige
// revisão explícita: uma tag móvel permitiria que o conteúdo da imagem mudasse sozinho.
export const IMAGEM_PADRAO =
  'node@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb';
// A cópia descartável pertence ao usuário do host (mkdtemp: 0700).
// Igualar a identidade numérica evita EACCES em runners cujo UID não é 1000.
// Nunca execute o container como root, mesmo quando o host é root.
export function usuarioSandbox(uid = process.getuid?.(), gid = process.getgid?.()): string {
  return uid && uid > 0 && gid && gid > 0 ? `${uid}:${gid}` : '1000:1000';
}
const SAIDA_MAXIMA = 200_000;

export interface DockerRunResult {
  exitCode: number;
  output: string;
  timedOut: boolean;
}

export type DockerRunner = (args: string[], timeoutMs: number, containerName: string) => Promise<DockerRunResult>;

export function ehSegredo(nome: string): boolean {
  if (nome === '.env.example') return false;
  return (
    nome === '.env' ||
    nome.startsWith('.env.') ||
    nome === '.dev.vars' ||
    nome.startsWith('.dev.vars.') ||
    nome === '.npmrc' ||
    nome === '.netrc' ||
    nome === '.git-credentials' ||
    nome === '.pypirc' ||
    nome === '.yarnrc.yml' ||
    nome === '.htpasswd' ||
    nome === 'id_rsa' ||
    nome === 'id_ed25519' ||
    nome.endsWith('.pem') ||
    nome.endsWith('.key') ||
    nome.endsWith('.p12') ||
    nome.endsWith('.pfx') ||
    nome.endsWith('.jks') ||
    nome.endsWith('.keystore') ||
    nome === 'auth.json'
  );
}

const EXCLUIDOS_DA_COPIA = new Set(['.git', '.wrangler', 'dist']);

/** Executa docker de verdade, com ambiente mínimo (sem segredos do operador). */
export function executarDocker(): DockerRunner {
  return (args, timeoutMs, containerName) =>
    new Promise((resolver) => {
      const ambiente: NodeJS.ProcessEnv = {};
      for (const chave of ['PATH', 'HOME', 'DOCKER_HOST', 'XDG_RUNTIME_DIR']) {
        if (process.env[chave]) ambiente[chave] = process.env[chave];
      }
      const processo = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'], env: ambiente });
      let saida = '';
      const acumular = (dados: Buffer) => {
        saida = (saida + dados.toString('utf8')).slice(-SAIDA_MAXIMA);
      };
      processo.stdout.on('data', acumular);
      processo.stderr.on('data', acumular);
      let expirou = false;
      // Remove o container mesmo quando o docker run morreu antes de iniciá-lo
      // (estado "Created"), caso em que o --rm não atua.
      const removerContainer = () =>
        new Promise<void>((concluir) => {
          const rm = spawn('docker', ['rm', '-f', containerName], { stdio: 'ignore', env: ambiente });
          rm.on('error', () => concluir());
          rm.on('close', () => concluir());
        });
      const temporizador = setTimeout(() => {
        expirou = true;
        processo.kill('SIGKILL');
      }, timeoutMs);
      processo.on('error', () => {
        clearTimeout(temporizador);
        void removerContainer().then(() =>
          resolver({ exitCode: 1, output: 'docker indisponível', timedOut: false })
        );
      });
      processo.on('close', (codigo) => {
        clearTimeout(temporizador);
        void removerContainer().then(() =>
          resolver({ exitCode: codigo ?? 1, output: saida, timedOut: expirou })
        );
      });
    });
}

export interface DockerSandboxOptions {
  /** Diretório do projeto. Só é lido, nunca alterado. */
  projectDir: string;
  image?: string;
  /** Onde criar os workspaces descartáveis. Padrão: diretório temporário do sistema. */
  workRoot?: string;
  runner?: DockerRunner;
  /** Tamanho máximo do snapshot fixado por commit. Padrão: 100 MB. */
  maxSnapshotBytes?: number;
}

export class DockerSandboxOps implements SandboxOps {
  private readonly projectDir: string;
  private readonly image: string;
  private readonly workRoot: string;
  private readonly runner: DockerRunner;
  private readonly maxSnapshotBytes?: number;
  private readonly snapshots = new Set<string>();

  constructor(options: DockerSandboxOptions) {
    this.projectDir = resolve(options.projectDir);
    this.image = options.image ?? IMAGEM_PADRAO;
    this.workRoot = resolve(options.workRoot ?? tmpdir());
    this.runner = options.runner ?? executarDocker();
    this.maxSnapshotBytes = options.maxSnapshotBytes;
  }

  async prepareWorkspace(baseSha?: string): Promise<string> {
    const dir = await mkdtemp(resolve(this.workRoot, 'hexa-sbx-'));
    try {
      if (baseSha) {
        await materializarSnapshot(this.projectDir, dir, baseSha, {
          excluir: nome => EXCLUIDOS_DA_COPIA.has(nome) || ehSegredo(nome),
          maxBytes: this.maxSnapshotBytes,
        });
        this.snapshots.add(dir);
        return dir;
      }
      await cp(this.projectDir, dir, {
      recursive: true,
      filter: (origem) => {
        const nome = basename(origem);
        if (EXCLUIDOS_DA_COPIA.has(nome) || ehSegredo(nome)) return false;
        return true;
      },
    });
      return dir;
    } catch (error) {
      await rm(dir,{recursive:true,force:true});
      throw error;
    }
  }

  async readFile(dir: string, path: string): Promise<string> {
    if (!caminhoSeguro(path)) throw new Error('Caminho inseguro recusado.');
    const dest = resolve(dir,path);
    const st = await lstat(dest);
    if (!st.isFile() || st.isSymbolicLink()) throw new Error('Arquivo não regular.');
    await this.recusarPastaPorLink(dir,dest);
    return readFile(dest,'utf8');
  }

  /** O lstat só enxerga o último trecho do caminho; aqui a pasta inteira é conferida. */
  private async recusarPastaPorLink(dir: string, destino: string): Promise<void> {
    const esperado = resolve(await realpath(dir), relative(resolve(dir), dirname(destino)));
    if (await realpath(dirname(destino)) !== esperado) throw new Error('Caminho passa por link simbólico.');
  }

  async writeFile(dir: string, path: string, content: string): Promise<void> {
    if (!caminhoSeguro(path)) throw new Error('Caminho inseguro recusado antes da escrita.');
    const raiz = resolve(dir);
    const destino = resolve(raiz, path);
    if (!destino.startsWith(raiz + sep)) throw new Error('Caminho fora do workspace recusado.');
    if (this.snapshots.has(dir)) {
      const st = await lstat(destino);
      if (!st.isFile() || st.isSymbolicLink()) throw new Error('Patch exige arquivo regular existente.');
      await this.recusarPastaPorLink(raiz, destino);
    }
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, content, 'utf8');
  }

  async runTests(dir: string, command: string[], timeoutMs: number) {
    if (command.length === 0) throw new Error('Comando de teste vazio.');
    const nome = `hexa-sbx-${randomBytes(6).toString('hex')}`;
    const args = [
      'run',
      '--rm',
      '--name',
      nome,
      '--network',
      'none',
      '--read-only',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges',
      '--memory',
      '1g',
      '--cpus',
      '1',
      '--pids-limit',
      '256',
      '--user',
      usuarioSandbox(),
      '--tmpfs',
      '/tmp:rw,size=256m',
      '-e',
      'HOME=/tmp',
      '-e',
      'npm_config_cache=/tmp/.npm',
      '-v',
      `${dir}:/work${this.snapshots.has(dir) ? ":ro" : ""}`,
      '-w',
      '/work',
      this.image,
      ...command,
    ];
    return this.runner(args, timeoutMs, nome);
  }

  async removeWorkspace(dir: string): Promise<void> {
    const raiz = resolve(this.workRoot);
    const alvo = resolve(dir);
    // Nunca apaga fora do diretório de workspaces criado por este adaptador.
    if (!alvo.startsWith(raiz + sep) || !basename(alvo).startsWith('hexa-sbx-')) {
      throw new Error('Remoção recusada: caminho fora dos workspaces da sandbox.');
    }
    await rm(alvo, { recursive: true, force: true });
    this.snapshots.delete(dir);
  }
}
