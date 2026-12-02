import { PiiCategory, PiiMatch, PiiRedactionResult } from './types';

interface RedactorPattern {
  category: PiiCategory;
  replacement: string;
  regex: RegExp;
}

const REDACTOR_PATTERNS: RedactorPattern[] = [
  {
    category: 'DB_URI',
    replacement: '[REDACTED:DB_URI]',
    regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s'"`]+/gi,
  },
  {
    category: 'JWT_BEARER',
    replacement: '[REDACTED:JWT]',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\b/g,
  },
  {
    category: 'AUTH_HEADER',
    replacement: 'Authorization: [REDACTED:BEARER]',
    regex: /\bAuthorization\s*:\s*Bearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  },
  {
    category: 'API_KEY',
    replacement: '[REDACTED:API_KEY]',
    regex: /\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|npm_[A-Za-z0-9]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|sk_(?:live|test)_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,})\b/g,
  },
  {
    category: 'CPF',
    replacement: '[REDACTED:CPF]',
    regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,
  },
  {
    category: 'CNPJ',
    replacement: '[REDACTED:CNPJ]',
    regex: /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g,
  },
  {
    category: 'EMAIL',
    replacement: '[REDACTED:EMAIL]',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
];

function maskPreview(raw: string): string {
  if (raw.length <= 6) return '***';
  return `${raw.slice(0, 3)}…${raw.slice(-2)}`;
}

export function redactSensitiveData(
  input: string,
  enabledCategories: readonly PiiCategory[] = REDACTOR_PATTERNS.map((pattern) => pattern.category)
): PiiRedactionResult {
  const lines = input.split(/\r?\n/);
  const matches: PiiMatch[] = [];
  const categoriesCount: Partial<Record<PiiCategory, number>> = {};
  const enabled = new Set(enabledCategories);

  const redactedLines = lines.map((line, lineIdx) => {
    let current = line;

    for (const pattern of REDACTOR_PATTERNS) {
      if (!enabled.has(pattern.category)) continue;
      pattern.regex.lastIndex = 0;
      current = current.replace(pattern.regex, (found) => {
        categoriesCount[pattern.category] =
          (categoriesCount[pattern.category] ?? 0) + 1;
        matches.push({
          category: pattern.category,
          replacement: pattern.replacement,
          line: lineIdx + 1,
          previewMasked: maskPreview(found),
        });
        return pattern.replacement;
      });
    }

    return current;
  });

  return {
    redactedText: redactedLines.join('\n'),
    totalMatches: matches.length,
    categoriesCount,
    matches,
    allDetectedMatchesRedacted: true,
    coverage: 'heuristic',
  };
}
