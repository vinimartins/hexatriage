// Opt-in for a pre-registered private synthetic corpus. Not a general arbitrary dataset upload.
export const HOLDOUT_P1_SHA256 = 'a01722a1502655d03865e7bff5c2f4850e092bd0da28fc9fe094df8a3bd705e1';
export const HOLDOUT_P1_MODEL_DIGEST = 'sha256:dae161e27b0e90dd1856c8bb3209201fd6736d8eb66298e75ed87571486f4364';

export function assertHoldoutDataset(sha256: string, total: number, limit: number): void {
  if (sha256 !== HOLDOUT_P1_SHA256 || total !== 30 || limit !== total) {
    throw new Error('Holdout P1 exige corpus congelado completo.');
  }
}

export function assertHoldoutExecution(options: {
  structured: boolean; provider: string; model: string; baseUrl?: string; revision?: string;
  maxCalls: number; maxTotalTokens: number;
}): void {
  if (!options.structured || options.provider !== 'ollama' || options.model !== 'qwen2.5-coder:7b' ||
      !['http://127.0.0.1:11434', 'http://[::1]:11434'].includes(options.baseUrl ?? '') ||
      options.revision !== HOLDOUT_P1_MODEL_DIGEST ||
      options.maxCalls !== 30 || options.maxTotalTokens !== 60_000) {
    throw new Error('Holdout P1 exige modelo e orçamento pré-registrados, local estruturado.');
  }
}
