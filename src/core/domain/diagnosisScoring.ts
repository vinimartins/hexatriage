// Pontuação de avaliação de diagnóstico (Gate 2). Lógica pura: sem rede, sem arquivo, sem provedor.
// Critério de aprovação de um caso: o arquivo com o defeito aparece no escopo E a causa cita uma palavra-chave.

export interface EvalFile {
  path: string;
  content: string;
}

export interface EvalCase {
  id: string;
  chamado: { id: string; title: string; description: string };
  arquivos: EvalFile[];
  arquivoEsperado: string;
  palavrasCausa: string[];
}

export interface AvaliadoDiagnostico {
  rootCause: string;
  blastRadiusFiles: string[];
}

export interface ResultadoCaso {
  id: string;
  arquivoOk: boolean;
  causaOk: boolean;
  passou: boolean;
  erro?: string;
}

export interface ResumoAvaliacao {
  total: number;
  aprovados: number;
  taxa: number;
}

/** Minúsculas e sem acentos, para comparar palavras-chave com texto livre do modelo. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function pontuarCaso(caso: EvalCase, diagnostico: AvaliadoDiagnostico): ResultadoCaso {
  const arquivoOk = diagnostico.blastRadiusFiles.includes(caso.arquivoEsperado);
  const causa = normalizarTexto(diagnostico.rootCause);
  const causaOk = caso.palavrasCausa.some((palavra) => causa.includes(normalizarTexto(palavra)));
  return { id: caso.id, arquivoOk, causaOk, passou: arquivoOk && causaOk };
}

export function resultadoComErro(caso: EvalCase, mensagem: string): ResultadoCaso {
  return { id: caso.id, arquivoOk: false, causaOk: false, passou: false, erro: mensagem };
}

export function resumirAvaliacao(resultados: ResultadoCaso[]): ResumoAvaliacao {
  const total = resultados.length;
  const aprovados = resultados.filter((r) => r.passou).length;
  return { total, aprovados, taxa: total === 0 ? 0 : aprovados / total };
}

/** Verifica se um caso do conjunto está bem formado. Devolve a lista de problemas (vazia se ok). */
export function validarCaso(caso: EvalCase): string[] {
  const problemas: string[] = [];
  if (!caso.id.trim()) problemas.push('caso sem id');
  if (!caso.chamado.title.trim() || !caso.chamado.description.trim()) problemas.push(`${caso.id}: chamado incompleto`);
  if (caso.arquivos.length < 2) problemas.push(`${caso.id}: precisa de arquivo com defeito e de distração`);
  if (!caso.arquivos.some((f) => f.path === caso.arquivoEsperado)) {
    problemas.push(`${caso.id}: arquivo esperado não está no contexto`);
  }
  if (caso.palavrasCausa.length === 0) problemas.push(`${caso.id}: sem palavras-chave de causa`);
  return problemas;
}
