// Guarda contra patch que remove ou enfraquece testes. É heurística, não prova:
// conta declarações de teste antes e depois e recusa `.only`. Um patch legítimo
// pode trocar a forma de um teste; o que não passa é reduzir a cobertura declarada
// ou apagar o arquivo de teste para a sandbox passar.

export interface ChangedFile {
  path: string;
  content: string;
}

export interface TestIntegrityResult {
  allowed: boolean;
  reason?: string;
}

const EXTENSOES = '(?:[cm]?[jt]sx?)';
const PADRAO_ARQUIVO_DE_TESTE = new RegExp(`\\.(?:test|spec)\\.${EXTENSOES}$`);
const PADRAO_PASTA_DE_TESTE = new RegExp(`(?:^|/)(?:__tests__|test|tests)/.*\\.${EXTENSOES}$`);
const DECLARACAO = /\b(?:it|test|describe)(?:\.(?:each|concurrent|only|skip|todo))?\s*\(/g;
const SOMENTE_ESTE = /\b(?:it|test|describe)\.only\s*\(/;

export function ehArquivoDeTeste(path: string): boolean {
  return PADRAO_ARQUIVO_DE_TESTE.test(path) || PADRAO_PASTA_DE_TESTE.test(path);
}

function contarDeclaracoes(conteudo: string): number {
  return conteudo.match(DECLARACAO)?.length ?? 0;
}

/**
 * Compara cada arquivo de teste alterado com o original. Recusa quando:
 * - o conteúdo novo está vazio;
 * - há `.only` (foca um teste e ignora os demais);
 * - a quantidade de declarações de teste diminuiu.
 *
 * Arquivos novos de teste são aceitos: só somam.
 */
export function evaluateTestIntegrity(
  changed: ChangedFile[],
  original: ReadonlyMap<string, string>
): TestIntegrityResult {
  for (const arquivo of changed) {
    if (!ehArquivoDeTeste(arquivo.path)) continue;
    if (arquivo.content.trim() === '') {
      return { allowed: false, reason: `${arquivo.path}: arquivo de teste esvaziado` };
    }
    if (SOMENTE_ESTE.test(arquivo.content)) {
      return { allowed: false, reason: `${arquivo.path}: usa .only e ignora os demais testes` };
    }
    const antes = original.get(arquivo.path);
    if (antes === undefined) continue;
    const declaracoesAntes = contarDeclaracoes(antes);
    const declaracoesDepois = contarDeclaracoes(arquivo.content);
    if (declaracoesDepois < declaracoesAntes) {
      return {
        allowed: false,
        reason: `${arquivo.path}: remove testes (${declaracoesAntes} antes, ${declaracoesDepois} depois)`,
      };
    }
  }
  return { allowed: true };
}
