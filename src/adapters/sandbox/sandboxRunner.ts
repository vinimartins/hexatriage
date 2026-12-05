// Adaptador de sandbox para SandboxPort. Aplica o patch numa cópia descartável e roda os testes.
// As operações de disco e processo são injetadas: a implementação real (container/processo isolado)
// fica fora deste arquivo e precisa ser testada num ambiente com isolamento de verdade.
// Garantias deste adaptador, independentes da implementação das operações:
// - o workspace é sempre removido, mesmo quando algo falha;
// - caminhos de patch fora da raiz são recusados antes de qualquer escrita;
// - a saída de teste enviada de volta é limitada.

import type { FileChange, SandboxPort } from '../../core/ports/triagePorts';

export interface SandboxOps {
  /** Cria uma cópia descartável do projeto e devolve o diretório. Nunca o repositório original. */
  prepareWorkspace(): Promise<string>;
  writeFile(dir: string, path: string, content: string): Promise<void>;
  runTests(dir: string, command: string[], timeoutMs: number): Promise<{ exitCode: number; output: string; timedOut?: boolean }>;
  removeWorkspace(dir: string): Promise<void>;
}

export interface SandboxOptions {
  testCommand: string[];
  timeoutMs?: number;
  maxOutputChars?: number;
}

const TIMEOUT_PADRAO_MS = 300_000;
const SAIDA_PADRAO = 1500;

export function caminhoSeguro(path: string): boolean {
  return !path.startsWith('/') && !/^[a-zA-Z]:/.test(path) && !path.split('/').includes('..') && path.length > 0;
}

export class SandboxRunner implements SandboxPort {
  constructor(
    private readonly ops: SandboxOps,
    private readonly options: SandboxOptions
  ) {
    if (options.testCommand.length === 0) throw new Error('Comando de teste da sandbox ausente.');
  }

  async verify(patch: FileChange[]): Promise<{ passed: boolean; summary: string }> {
    for (const arquivo of patch) {
      if (!caminhoSeguro(arquivo.path)) throw new Error('Caminho inseguro recusado antes da escrita.');
    }

    const dir = await this.ops.prepareWorkspace();
    try {
      for (const arquivo of patch) {
        await this.ops.writeFile(dir, arquivo.path, arquivo.content);
      }
      const resultado = await this.ops.runTests(
        dir,
        this.options.testCommand,
        this.options.timeoutMs ?? TIMEOUT_PADRAO_MS
      );
      const passou = resultado.exitCode === 0 && !resultado.timedOut;
      const limite = this.options.maxOutputChars ?? SAIDA_PADRAO;
      const trecho = resultado.output.slice(-limite);
      const resumo = resultado.timedOut
        ? 'Testes excederam o tempo limite.'
        : passou
          ? 'Testes do projeto passaram.'
          : `Testes falharam (código ${resultado.exitCode}).`;
      return { passed: passou, summary: passou ? resumo : `${resumo}\n${trecho}` };
    } finally {
      await this.ops.removeWorkspace(dir);
    }
  }
}
