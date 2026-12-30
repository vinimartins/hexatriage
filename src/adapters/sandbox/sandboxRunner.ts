// Adaptador de sandbox para SandboxPort. Aplica o patch numa cópia descartável e roda as verificações.
// As operações de disco e processo são injetadas: a implementação real (container/processo isolado)
// fica fora deste arquivo e precisa ser testada num ambiente com isolamento de verdade.
// Garantias deste adaptador, independentes da implementação das operações:
// - o workspace é sempre removido, mesmo quando algo falha;
// - caminhos de patch fora da raiz são recusados antes de qualquer escrita;
// - a saída de verificação enviada de volta é limitada;
// - a primeira verificação que falha interrompe as seguintes: lint quebrado não
//   esconde teste quebrado nem gasta tempo com o resto.

import { patchIdentity, sha256 } from '../../core/domain/patchIdentity';
import type { SnapshotBinding, VerificationEvidence, FileChange, SandboxPort } from '../../core/ports/triagePorts';

export interface SandboxOps {
  /** Cria uma cópia descartável do projeto e devolve o diretório. Nunca o repositório original. */
  prepareWorkspace(baseSha?: string): Promise<string>;
  readFile?(dir: string, path: string): Promise<string>;
  writeFile(dir: string, path: string, content: string): Promise<void>;
  runTests(dir: string, command: string[], timeoutMs: number): Promise<{ exitCode: number; output: string; timedOut?: boolean }>;
  removeWorkspace(dir: string): Promise<void>;
}

export interface SandboxCommand {
  /** Rótulo curto no resumo, ex.: "testes", "lint", "typecheck". */
  name: string;
  command: string[];
  /** Tempo limite só deste comando; sem valor, vale o `timeoutMs` geral. */
  timeoutMs?: number;
}

export interface SandboxOptions {
  /** Uma verificação só, chamada "testes". Mantido para configs antigas. */
  testCommand?: string[];
  /** Várias verificações, na ordem em que devem rodar. */
  commands?: SandboxCommand[];
  timeoutMs?: number;
  maxOutputChars?: number;
}

const TIMEOUT_PADRAO_MS = 300_000;
const SAIDA_PADRAO = 1500;
const MAXIMO_DE_COMANDOS = 10;

export function caminhoSeguro(path: string): boolean {
  return Boolean(path.length && !/[\\:\x00-\x1f\x7f]/.test(path) && path.split('/').every(p => p && p !== '.' && p !== '..' && p.toLowerCase() !== '.git'));
}

/** Resolve `commands`/`testCommand` numa lista validada de verificações. */
export function comandosDeVerificacao(options: SandboxOptions): SandboxCommand[] {
  const comandos =
    options.commands ??
    (options.testCommand && options.testCommand.length > 0 ? [{ name: 'testes', command: options.testCommand }] : []);
  if (comandos.length === 0) throw new Error('Comando de teste da sandbox ausente.');
  if (comandos.length > MAXIMO_DE_COMANDOS) {
    throw new Error(`A sandbox aceita no máximo ${MAXIMO_DE_COMANDOS} verificações.`);
  }
  const nomes = new Set<string>();
  for (const comando of comandos) {
    if (comando.name.trim() === '') throw new Error('Verificação da sandbox sem nome.');
    if (nomes.has(comando.name)) throw new Error(`Verificação repetida na sandbox: ${comando.name}.`);
    nomes.add(comando.name);
    if (comando.command.length === 0 || comando.command.some((parte) => parte.trim() === '')) {
      throw new Error(`Verificação ${comando.name} sem comando válido.`);
    }
    if (comando.timeoutMs !== undefined && (!Number.isInteger(comando.timeoutMs) || comando.timeoutMs < 1)) {
      throw new Error(`Tempo limite inválido na verificação ${comando.name}.`);
    }
  }
  return comandos;
}

function trechoLimitado(output: string, limite: number): string {
  return output.length <= limite ? output : `…${output.slice(-limite)}`;
}

export class SandboxRunner implements SandboxPort {
  private readonly comandos: SandboxCommand[];

  constructor(
    private readonly ops: SandboxOps,
    private readonly options: SandboxOptions
  ) {
    this.comandos = comandosDeVerificacao(options);
  }

  async verify(patch: FileChange[], binding?: SnapshotBinding): Promise<{ passed: boolean; summary: string; evidence?: VerificationEvidence }> {
    for (const arquivo of patch) {
      if (!caminhoSeguro(arquivo.path)) throw new Error('Caminho inseguro recusado antes da escrita.');
    }

    if (binding && (patchIdentity(patch) !== binding.patchSha256 || !this.ops.readFile)) throw new Error('Identidade do patch inválida.');
    const dir = await this.ops.prepareWorkspace(binding?.baseSha);
    const checks: VerificationEvidence['checks'] = [];
    try {
      if (binding) for (const file of binding.candidates) {
        if (await this.ops.readFile!(dir,file.path) !== file.content) throw new Error('Contexto não corresponde ao snapshot.');
      }
      for (const arquivo of patch) {
        await this.ops.writeFile(dir, arquivo.path, arquivo.content);
      }
      if (binding) for (const file of patch) {
        if (await this.ops.readFile!(dir,file.path) !== file.content) throw new Error('Patch aplicado diverge da identidade.');
      }
      const limite = this.options.maxOutputChars ?? SAIDA_PADRAO;
      const executadas: string[] = [];
      for (const comando of this.comandos) {
        const inicio = Date.now();
        const resultado = await this.ops.runTests(
          dir,
          comando.command,
          comando.timeoutMs ?? this.options.timeoutMs ?? TIMEOUT_PADRAO_MS
        );
        checks.push({name:comando.name,exitCode:resultado.exitCode,durationMs:Date.now()-inicio,outputSha256:sha256(resultado.output),timedOut:Boolean(resultado.timedOut)});
        if (resultado.timedOut) {
          return {
            passed: false,
            summary: `Verificação ${comando.name} excedeu o tempo limite.${
              !binding && resultado.output ? `\n${trechoLimitado(resultado.output, limite)}` : ''
            }`,
          };
        }
        if (resultado.exitCode !== 0) {
          return {
            passed: false,
            summary: `Verificação ${comando.name} falhou (código ${resultado.exitCode}).${binding ? "" : "\n" + trechoLimitado(resultado.output, limite)}`,
          };
        }
        executadas.push(comando.name);
      }
      if (binding) for (const file of patch) {
        if (await this.ops.readFile!(dir,file.path) !== file.content) throw new Error('Patch mudou durante a verificação.');
      }
      return {
        passed: true,
        summary: `Verificações passaram: ${executadas.join(', ')}.`,
        ...(binding ? { evidence: { baseSha: binding.baseSha, patchSha256: binding.patchSha256, checks } } : {}),
      };
    } finally {
      await this.ops.removeWorkspace(dir);
    }
  }
}
