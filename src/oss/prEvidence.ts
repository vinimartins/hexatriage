import {
  PrEvidenceInput,
  PrEvidenceReport,
  PrEvidenceValidationError,
} from './types';

function computeBlastRadiusTier(
  fileCount: number
): PrEvidenceReport['blastRadiusTier'] {
  if (fileCount <= 2) return 'Baixo (1–2 arquivos)';
  if (fileCount <= 5) return 'Moderado (3–5 arquivos)';
  return 'Alto (6+ arquivos)';
}

export function buildPrEvidenceReport(
  input: PrEvidenceInput
): PrEvidenceReport {
  const errors: PrEvidenceValidationError[] = [];
  const cleanedFiles = Array.from(new Set(input.changedFiles
    .map((f) => f.trim())
    .filter(Boolean)));

  if (input.autoMerge !== false) {
    errors.push({
      field: 'autoMerge',
      ruleId: 'policy/zero-auto-merge',
      message: 'Violação crítica: autoMerge precisa ser explicitamente false (Human-in-the-Loop obrigatório).',
    });
  }

  if (!input.ticketId.trim()) {
    errors.push({
      field: 'ticketId',
      ruleId: 'itil/require-ticket-ref',
      message: 'Informe o identificador do incidente ou tarefa (ex.: OPS-422).',
    });
  }

  if (input.rootCause.trim().length < 12) {
    errors.push({
      field: 'rootCause',
      ruleId: 'rca/require-root-cause',
      message: 'Descreva a causa raiz (RCA) com pelo menos 12 caracteres.',
    });
  }

  if (cleanedFiles.length === 0) {
    errors.push({
      field: 'changedFiles',
      ruleId: 'blast-radius/require-files',
      message: 'Liste ao menos 1 arquivo afetado para delimitar o Blast Radius.',
    });
  }

  if (!input.testsSummary.trim()) {
    errors.push({
      field: 'testsSummary',
      ruleId: 'evidence/require-test-proof',
      message: 'Informe a evidência dos testes executados (unitários / contrato / E2E).',
    });
  }

  const blastRadiusTier = computeBlastRadiusTier(cleanedFiles.length);
  const reviewers =
    input.requiredReviewers.length > 0
      ? input.requiredReviewers
      : ['@tech-lead', '@codeowners-core'];

  const markdown = [
    `## [${input.ticketId.trim() || 'SEM-TICKET'}] ${input.title.trim() || 'Laudo de Correção N3'}`,
    '',
    '### 1. Análise de Causa Raiz (RCA)',
    input.rootCause.trim() || '_Pendente_',
    '',
    `### 2. Blast Radius — ${blastRadiusTier}`,
    ...cleanedFiles.map((file) => `- \`${file}\``),
    '',
    '### 3. Evidência de Testes & Guardrails',
    `- **Suíte executada:** ${input.testsSummary.trim() || 'Não informado'}`,
    ...input.guardrailsPassed.map((g) => `- [x] ${g}`),
    '',
    '### 4. Política Human-in-the-Loop',
    `- \`auto_merge\`: \`${input.autoMerge ? 'true (BLOQUEADO)' : 'false'}\``,
    `- **Revisores obrigatórios:** ${reviewers.join(', ')}`,
    '- [ ] Aprovação humana explícita antes do merge em `main`',
    '',
    '> Os dados acima foram fornecidos ao gerador; este comando não executa testes nem verifica guardrails.',
  ].join('\n');

  const valid = errors.length === 0;
  return {
    exitCode: valid ? 0 : 1,
    valid,
    blastRadiusTier,
    errors,
    markdown,
    jsonSummary: {
      ticketId: input.ticketId.trim(),
      blastRadiusCount: cleanedFiles.length,
      blastRadiusTier,
      autoMerge: input.autoMerge,
      humanApprovalRequired: true,
      valid,
    },
  };
}
