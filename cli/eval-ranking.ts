// Protocolo exclusivamente de avaliação: não altera diagnose() nem os contratos de produção.
import { buildDiagnosisPrompt, parseDiagnosis, SYSTEM_PROMPT } from '../src/adapters/llm/diagnosisProtocol';
import type { EvalCase, AvaliadoDiagnostico } from '../src/core/domain/diagnosisScoring';
import { redactSensitiveData } from '../src/oss/piiRedactor';

export const RANKING_PROMPT = SYSTEM_PROMPT.replace(
  'Responda somente com JSON no formato {"rootCause": string, "blastRadiusFiles": string[]}.',
  'Responda somente JSON {"hypotheses":[{"rootCause":string,"blastRadiusFiles":string[]}]}, com 1 a 3 hipóteses distintas em ordem decrescente de probabilidade.'
);

export const STRUCTURED_RANKING_PROMPT = RANKING_PROMPT + '\nIdentifique o mecanismo concreto no código que explica o sintoma; cite apenas arquivos do contexto. Não invente hipóteses para preencher o ranking.';

export function rankingSchema(paths: string[]): Record<string, unknown> {
  const allowed = [...new Set(paths)];
  if (!allowed.length) throw new Error('Contexto sem arquivos.');
  return {
    type: 'object', additionalProperties: false, required: ['hypotheses'],
    properties: { hypotheses: { type: 'array', minItems: 1, maxItems: 3, items: {
      type: 'object', additionalProperties: false, required: ['rootCause', 'blastRadiusFiles'],
      properties: { rootCause: { type: 'string', minLength: 1, maxLength: 2000 },
        blastRadiusFiles: { type: 'array', minItems: 1, maxItems: allowed.length, items: { type: 'string', enum: allowed } } },
    } } },
  };
}

type RankingErrorCode = 'ranking_size' | 'ranking_json' | 'ranking_envelope' | 'ranking_count' |
  'ranking_hypothesis' | 'ranking_empty_paths' | 'ranking_out_of_scope' | 'ranking_duplicate';

export class RankingOutputError extends Error {
  constructor(readonly code: RankingErrorCode) { super(code); }
}

export function promptRanking(caso: EvalCase): string {
  return redactSensitiveData(buildDiagnosisPrompt(caso.chamado, caso.arquivos)).redactedText;
}

export function parseRanking(raw: string, paths: string[]): AvaliadoDiagnostico[] {
  // Limite e formato estrito, sem avaliação de texto como código.
  if (raw.length > 20_000) throw new RankingOutputError('ranking_size');
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new RankingOutputError('ranking_json'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new RankingOutputError('ranking_envelope');
  const hypotheses = (parsed as { hypotheses?: unknown }).hypotheses;
  if (!Array.isArray(hypotheses) || hypotheses.length < 1 || hypotheses.length > 3) throw new RankingOutputError('ranking_count');
  const ranking = hypotheses.map(h => {
    if (!h || typeof h !== 'object' || Array.isArray(h)) throw new RankingOutputError('ranking_hypothesis');
    const candidate = h as Record<string, unknown>;
    if (Array.isArray(candidate.blastRadiusFiles) && candidate.blastRadiusFiles.some(p => typeof p === 'string' && !paths.includes(p))) throw new RankingOutputError('ranking_out_of_scope');
    let result;
    try { result = parseDiagnosis(JSON.stringify(h), paths); } catch { throw new RankingOutputError('ranking_hypothesis'); }
    if (!result.blastRadiusFiles.length) throw new RankingOutputError('ranking_empty_paths');
    return result;
  });
  const keys = ranking.map(h => JSON.stringify([h.rootCause.trim().toLowerCase(), [...h.blastRadiusFiles].sort()]));
  if (new Set(keys).size !== keys.length) throw new RankingOutputError('ranking_duplicate');
  return ranking;
}
