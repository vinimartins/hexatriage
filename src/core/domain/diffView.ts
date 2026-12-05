// Montagem de visão lado a lado de um diff unificado. Puro: sem React e sem I/O.

export interface PrDiffLine {
  type: 'context' | 'remove' | 'add';
  oldLine?: number;
  newLine?: number;
  code: string;
}

export interface PrSplitRow {
  left: PrDiffLine | null;
  right: PrDiffLine | null;
}

/**
 * Agrupa blocos de remoções e adições em pares de linhas para a visão dividida.
 * Linhas de contexto aparecem nos dois lados; blocos desbalanceados geram células vazias.
 */
export function buildSplitDiffRows(lines: PrDiffLine[]): PrSplitRow[] {
  const rows: PrSplitRow[] = [];
  let i = 0;

  while (i < lines.length) {
    const current = lines[i];

    if (current.type === 'context') {
      rows.push({ left: current, right: current });
      i += 1;
      continue;
    }

    const removes: PrDiffLine[] = [];
    while (i < lines.length && lines[i].type === 'remove') {
      removes.push(lines[i]);
      i += 1;
    }

    const adds: PrDiffLine[] = [];
    while (i < lines.length && lines[i].type === 'add') {
      adds.push(lines[i]);
      i += 1;
    }

    const pairCount = Math.max(removes.length, adds.length);
    for (let p = 0; p < pairCount; p += 1) {
      rows.push({
        left: removes[p] ?? null,
        right: adds[p] ?? null,
      });
    }
  }

  return rows;
}
