export type OssModuleId =
  | 'boundary-guard'
  | 'dry-audit'
  | 'pii-redactor'
  | 'pr-evidence';

export interface OssModuleMeta {
  id: OssModuleId;
  sourcePath: string;
  shortName: string;
  cliCommand: string;
  tagline: string;
  problemSolved: string;
  standaloneBenefit: string;
  defaultEnabled: boolean;
}

export interface ArchitectureException {
  id: string;
  ruleId: string;
  filePattern: string;
  approvedBy: string;
  ticketRef: string;
  expiresAt: string; // YYYY-MM-DD
  justification: string;
}

export interface BoundaryViolation {
  line: number;
  importSpecifier: string;
  ruleId: string;
  severity: 'error' | 'warn';
  message: string;
  suggestion: string;
  waivedByException?: ArchitectureException;
}

export interface BoundaryAnalysisResult {
  filePath: string;
  layer: 'core-domain' | 'ports' | 'adapters' | 'application' | 'other';
  exitCode: 0 | 1;
  passed: boolean;
  checkedImportsCount: number;
  violations: BoundaryViolation[];
  waivedViolations: BoundaryViolation[];
}

export interface DryFinding {
  line: number;
  patternId: string;
  canonicalTarget: string;
  importExample: string;
  message: string;
  snippet: string;
}

export interface DryAuditResult {
  exitCode: 0 | 1;
  passed: boolean;
  findings: DryFinding[];
  canonicalImportsDetected: string[];
  reuseScoreLabel: string;
}

export type PiiCategory =
  | 'CPF'
  | 'CNPJ'
  | 'EMAIL'
  | 'JWT_BEARER'
  | 'API_KEY'
  | 'DB_URI'
  | 'AUTH_HEADER';

export interface PiiMatch {
  category: PiiCategory;
  replacement: string;
  line: number;
  previewMasked: string;
}

export interface PiiRedactionResult {
  redactedText: string;
  totalMatches: number;
  categoriesCount: Partial<Record<PiiCategory, number>>;
  matches: PiiMatch[];
  allDetectedMatchesRedacted: true;
  coverage: 'heuristic';
}

export interface PrEvidenceInput {
  ticketId: string;
  title: string;
  rootCause: string;
  changedFiles: string[];
  testsSummary: string;
  guardrailsPassed: string[];
  autoMerge: boolean;
  requiredReviewers: string[];
}

export interface PrEvidenceValidationError {
  field: string;
  ruleId: string;
  message: string;
}

export interface PrEvidenceReport {
  exitCode: 0 | 1;
  valid: boolean;
  blastRadiusTier: 'Baixo (1–2 arquivos)' | 'Moderado (3–5 arquivos)' | 'Alto (6+ arquivos)';
  errors: PrEvidenceValidationError[];
  markdown: string;
  jsonSummary: Record<string, unknown>;
}
