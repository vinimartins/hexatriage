// Protocolo exclusivamente de avaliação: não altera diagnose() nem os contratos de produção.
import { buildDiagnosisPrompt, parseDiagnosis, SYSTEM_PROMPT } from '../src/adapters/llm/diagnosisProtocol';
import type { EvalCase, AvaliadoDiagnostico } from '../src/core/domain/diagnosisScoring';
import { redactSensitiveData } from '../src/oss/piiRedactor';

export const RANKING_PROMPT = SYSTEM_PROMPT.replace(
  'Responda somente com JSON no formato {"rootCause": string, "blastRadiusFiles": string[]}.',
  'Responda somente JSON {"hypotheses":[{"rootCause":string,"blastRadiusFiles":string[]}]}, com 1 a 3 hipóteses distintas em ordem decrescente de probabilidade.'
);

export function promptRanking(caso: EvalCase): string {
  return redactSensitiveData(buildDiagnosisPrompt(caso.chamado, caso.arquivos)).redactedText;
}

export function parseRanking(raw: string, paths: string[]): AvaliadoDiagnostico[] {
  // Limite e formato estrito, sem avaliação de texto como código.
  if (raw.length > 20_000) throw new Error('resposta acima do limite');
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('resposta inválida');
  const hypotheses = (parsed as { hypotheses?: unknown }).hypotheses;
  if (!Array.isArray(hypotheses) || hypotheses.length < 1 || hypotheses.length > 3) throw new Error('ranking exige 1 a 3 hipóteses');
  const ranking = hypotheses.map(h => {
    if (!h || typeof h !== 'object' || Array.isArray(h)) throw new Error('hipótese inválida');
    const result = parseDiagnosis(JSON.stringify(h), paths);
    if (!result.blastRadiusFiles.length) throw new Error('hipótese sem arquivo');
    return result;
  });
  const keys = ranking.map(h => JSON.stringify([h.rootCause.trim().toLowerCase(), [...h.blastRadiusFiles].sort()]));
  if (new Set(keys).size !== keys.length) throw new Error('hipóteses duplicadas');
  return ranking;
}
