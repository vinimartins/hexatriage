// Política de evidência para Pull Requests gerados pelo HexaTriage.
// Espelha a seção 4 do AGENTS.md: RCA obrigatório, Blast Radius listado,
// revisão humana explícita e auto-merge sempre desligado.

export interface PullRequestEvidence {
  rootCauseAnalysis: string;
  blastRadiusFiles: string[];
  humanReviewRequired: boolean;
  autoMerge: boolean;
}

export type PullRequestPolicyViolation =
  | 'missing_rca'
  | 'missing_blast_radius'
  | 'human_review_disabled'
  | 'auto_merge_enabled';

export interface PullRequestPolicyResult {
  allowed: boolean;
  violations: PullRequestPolicyViolation[];
}

export function evaluatePullRequestEvidence(evidence: PullRequestEvidence): PullRequestPolicyResult {
  const violations: PullRequestPolicyViolation[] = [];

  if (evidence.rootCauseAnalysis.trim().length === 0) {
    violations.push('missing_rca');
  }
  if (evidence.blastRadiusFiles.length === 0) {
    violations.push('missing_blast_radius');
  }
  if (!evidence.humanReviewRequired) {
    violations.push('human_review_disabled');
  }
  if (evidence.autoMerge) {
    violations.push('auto_merge_enabled');
  }

  return { allowed: violations.length === 0, violations };
}
