// Interpreta a resposta do modelo para um patch. Lógica pura: a resposta é dado não confiável.
// Regras: JSON com lista de arquivos; caminhos só dentro da lista permitida; sem caminho absoluto
// nem "..". Erros nunca ecoam o conteúdo recebido (pode conter código ou dados sensíveis).

import type { FileChange } from '../ports/triagePorts';

export const MAX_FILES_PER_PATCH = 20;
export const MAX_CHARS_PER_FILE = 200_000;

export function parsePatchOutput(raw: string, allowedPaths: string[]): FileChange[] {
  const limpo = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let dados: unknown;
  try {
    dados = JSON.parse(limpo);
  } catch {
    throw new Error('Resposta de patch não é JSON válido.');
  }
  const arquivos = (dados as { files?: unknown })?.files;
  if (!Array.isArray(arquivos)) throw new Error('Resposta de patch sem lista "files".');
  if (arquivos.length === 0) throw new Error('Resposta de patch sem arquivos.');
  if (arquivos.length > MAX_FILES_PER_PATCH) {
    throw new Error(`Patch com mais de ${MAX_FILES_PER_PATCH} arquivos.`);
  }

  const permitidos = new Set(allowedPaths);
  const vistos = new Set<string>();
  return arquivos.map((item, indice) => {
    const { path, content } = (item ?? {}) as { path?: unknown; content?: unknown };
    if (typeof path !== 'string' || typeof content !== 'string') {
      throw new Error(`Arquivo ${indice + 1} do patch sem "path" ou "content" em texto.`);
    }
    if (path.startsWith('/') || path.split('/').includes('..') || /^[a-zA-Z]:/.test(path)) {
      throw new Error(`Caminho de patch inválido no arquivo ${indice + 1}.`);
    }
    if (!permitidos.has(path)) {
      throw new Error(`Arquivo ${indice + 1} do patch está fora do contexto enviado.`);
    }
    if (vistos.has(path)) throw new Error(`Arquivo ${indice + 1} repetido no patch.`);
    if (content.length > MAX_CHARS_PER_FILE) {
      throw new Error(`Conteúdo do arquivo ${indice + 1} excede ${MAX_CHARS_PER_FILE} caracteres.`);
    }
    vistos.add(path);
    return { path, content };
  });
}
