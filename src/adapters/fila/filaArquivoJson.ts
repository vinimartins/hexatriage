// Adaptador de fila baseado em arquivos. Serve para testes, demonstrações e
// integrações manuais. Entrada: JSON com { "pendentes": [{ ticketId, candidatePaths }] }.
// Saída: JSON Lines, um resultado por linha, anexado ao arquivo de resultados.
// Itens com resultado já registrado são pulados, então rodar de novo não repete trabalho.

import { readFile, appendFile } from 'node:fs/promises';
import { FilaPort, ItemDaFila, ResultadoDaFila } from '../../core/ports/filaPort';
import { caminhoSeguro } from '../sandbox/sandboxRunner';

export class FilaArquivoJson implements FilaPort {
  constructor(
    private readonly caminhoEntrada: string,
    private readonly caminhoResultados: string
  ) {}

  async pendentes(limite: number): Promise<ItemDaFila[]> {
    const itens = validarItens(JSON.parse(await readFile(this.caminhoEntrada, 'utf8')));
    const jaRegistrados = await this.registrados();
    return itens.filter((i) => !jaRegistrados.has(i.ticketId)).slice(0, limite);
  }

  async registrar(resultado: ResultadoDaFila): Promise<void> {
    await appendFile(this.caminhoResultados, JSON.stringify(resultado) + '\n', 'utf8');
  }

  private async registrados(): Promise<Set<string>> {
    let texto = '';
    try {
      texto = await readFile(this.caminhoResultados, 'utf8');
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
    }
    const ids = texto
      .split('\n')
      .filter((linha) => linha.trim().length > 0)
      .map((linha) => (JSON.parse(linha) as ResultadoDaFila).ticketId);
    return new Set(ids);
  }
}

/** Valida a entrada. Um item inválido interrompe a leitura: nada é processado às cegas. */
export function validarItens(dados: unknown): ItemDaFila[] {
  if (typeof dados !== 'object' || dados === null || !Array.isArray((dados as { pendentes?: unknown }).pendentes)) {
    throw new Error('Entrada inválida: esperado { "pendentes": [...] }.');
  }
  const pendentes = (dados as { pendentes: unknown[] }).pendentes;
  return pendentes.map((bruto, indice) => {
    const item = bruto as Partial<ItemDaFila> | null;
    if (!item || typeof item.ticketId !== 'string' || item.ticketId.trim() === '') {
      throw new Error(`Item ${indice}: ticketId ausente ou vazio.`);
    }
    if (!Array.isArray(item.candidatePaths) || !item.candidatePaths.every((p) => typeof p === 'string')) {
      throw new Error(`Item ${indice}: candidatePaths deve ser uma lista de textos.`);
    }
    for (const caminho of item.candidatePaths) {
      if (!caminhoSeguro(caminho)) throw new Error(`Item ${indice}: caminho inseguro recusado.`);
    }
    return { ticketId: item.ticketId, candidatePaths: item.candidatePaths };
  });
}
