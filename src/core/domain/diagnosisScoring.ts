// Rubrica sintética de diagnóstico (proxy de G2, não o gate real). Lógica pura.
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

/** Valida entrada desconhecida antes de acessar propriedades. */
export function validarCaso(raw: unknown): string[] {
  const texto = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
  const obj = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v));
  if (!obj(raw)) return ['caso inválido'];
  const problemas: string[] = [];
  if (!texto(raw.id)) problemas.push('caso sem id');
  if (!obj(raw.chamado) || !texto(raw.chamado.id) || !texto(raw.chamado.title) || !texto(raw.chamado.description)) problemas.push('chamado incompleto');
  if (!Array.isArray(raw.arquivos) || raw.arquivos.length < 2) problemas.push('precisa de arquivo com defeito e de distração');
  else {
    if (!raw.arquivos.every(f => obj(f) && texto(f.path) && typeof f.content === 'string')) problemas.push('arquivo inválido');
    else {
      const paths = raw.arquivos.map(f => f.path);
      if (new Set(paths).size !== paths.length) problemas.push('caminho duplicado');
      if (!texto(raw.arquivoEsperado) || !paths.includes(raw.arquivoEsperado)) problemas.push('arquivo esperado não está no contexto');
    }
  }
  if (!Array.isArray(raw.palavrasCausa) || !raw.palavrasCausa.length || !raw.palavrasCausa.every(texto)) problemas.push('sem palavras-chave de causa válidas');
  return problemas;
}

export function validarConjunto(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return ['conjunto vazio ou inválido'];
  const problemas = raw.flatMap((caso, i) => validarCaso(caso).map(p => `caso ${i + 1}: ${p}`));
  if (problemas.length) return problemas;
  const ids = raw.map((c: EvalCase) => c.id.trim());
  const chamados = raw.map((c: EvalCase) => c.chamado.id.trim());
  if (new Set(ids).size !== ids.length) problemas.push('IDs de caso duplicados');
  if (new Set(chamados).size !== chamados.length) problemas.push('IDs de chamado duplicados');
  return problemas;
}

export const RUBRICA_SINTETICA = 'top3-arquivo-palavra-v2';
export const LIMIAR_SINTETICO = 0.6;

/** Cada hipótese precisa ter causa e arquivo corretos JUNTOS. Não mistura posições. */
export function pontuarRanking(caso: EvalCase, hipoteses: AvaliadoDiagnostico[]): ResultadoCaso & { rank: number | null } {
  const avaliacoes = hipoteses.slice(0, 3).map(h => pontuarCaso(caso, h));
  const index = avaliacoes.findIndex(r => r.passou);
  return { id: caso.id, arquivoOk: avaliacoes.some(r => r.arquivoOk), causaOk: avaliacoes.some(r => r.causaOk), passou: index >= 0, rank: index >= 0 ? index + 1 : null };
}

export function parseLimite(raw: string | undefined, total: number): number {
  if (raw === undefined) return total;
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 1 || Number(raw) > total) throw new Error('limite deve ser inteiro entre 1 e o tamanho do conjunto');
  return Number(raw);
}
