export type PipelineChannelId = 'core-main' | 'sandbox-n3';

export interface CicdCheckItem {
  id: string;
  workflow: string;
  title: string;
  status: 'passed' | 'enforced';
  statusLabel: string;
  duration: string;
  summary: string;
  command: string;
  artifact: string;
}

export interface PipelineChannelStatus {
  id: PipelineChannelId;
  label: string;
  branch: string;
  commitSha: string;
  updatedLabel: string;
  overallLabel: string;
  repoSlug: string;
  repoHref: string;
  licenseLabel: string;
  checks: CicdCheckItem[];
}

export const CORE_OPEN_SOURCE_REPO = {
  slug: 'vinimartins/hexatriage',
  href: 'https://github.com/vinimartins/hexatriage',
  license: 'Apache-2.0 · CLI e verificadores heurísticos',
} as const;

export const PIPELINE_STATUS_CHANNELS: PipelineChannelStatus[] = [
  {
    id: 'core-main',
    label: 'main · Core OSS',
    branch: 'main',
    commitSha: '9d4e21a',
    updatedLabel: 'Último run há 6 min',
    overallLabel: 'CI/CD Verde · 4/4 Checks Aprovados',
    repoSlug: CORE_OPEN_SOURCE_REPO.slug,
    repoHref: CORE_OPEN_SOURCE_REPO.href,
    licenseLabel: CORE_OPEN_SOURCE_REPO.license,
    checks: [
      {
        id: 'hexagonal-lint',
        workflow: '.github/workflows/hexagonal-guard.yml',
        title: 'Boundary & Typecheck',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '14s',
        summary: 'Core Domain livre de imports de framework, ORM ou HTTP clients.',
        command: 'pnpm run verify:boundaries && tsc --noEmit',
        artifact: '0 violações hexagonais',
      },
      {
        id: 'dry-contract',
        workflow: '.github/workflows/contract-dry-suite.yml',
        title: 'Suite Hexagonal & DRY',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '38s',
        summary: '148 testes de contrato e auditoria contra helpers paralelos aprovados.',
        command: 'pnpm test --filter=@hexaflow/core --contracts',
        artifact: '148/148 contratos válidos',
      },
      {
        id: 'sandbox-pii',
        workflow: '.github/workflows/sandbox-pii-audit.yml',
        title: 'Sandbox & PII Sanitizer',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '46s',
        summary: 'Execução determinística em container isolado sem vazamento de credenciais.',
        command: 'hexaflow-core audit --pii-mask --isolated-runner',
        artifact: '0 segredos expostos no diff',
      },
      {
        id: 'human-gate',
        workflow: '.github/workflows/policy-zero-automerge.yml',
        title: 'Policy Zero Auto-Merge',
        status: 'enforced',
        statusLabel: 'Ativo',
        duration: 'Obrigatório',
        summary: 'Bloqueio nativo de merge sem CODEOWNERS e revisão humana aprovada.',
        command: 'hexaflow-policy check --require-human-review',
        artifact: 'Human-in-the-Loop ativo',
      },
    ],
  },
  {
    id: 'sandbox-n3',
    label: 'sandbox/n3 · Runner Isolado',
    branch: 'sandbox/ops-422-verify',
    commitSha: 'c71b8f0',
    updatedLabel: 'Execução N3 determinística',
    overallLabel: 'Runner Isolado · 4/4 Guardrails Verdes',
    repoSlug: CORE_OPEN_SOURCE_REPO.slug,
    repoHref: CORE_OPEN_SOURCE_REPO.href,
    licenseLabel: CORE_OPEN_SOURCE_REPO.license,
    checks: [
      {
        id: 'hexagonal-lint',
        workflow: '.github/workflows/hexagonal-guard.yml',
        title: 'Blast Radius & Port Reuse',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '11s',
        summary: 'Alteração contida em 1 Adapter e 1 Port canônico sem tocar no domínio.',
        command: 'hexaflow-core rca --verify-blast-radius=OPS-422',
        artifact: 'Blast Radius: 2 arquivos',
      },
      {
        id: 'dry-contract',
        workflow: '.github/workflows/contract-dry-suite.yml',
        title: 'Reprodução & E2E Sandbox',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '42s',
        summary: 'Webhook duplicado reproduzido antes do patch e bloqueado após correção.',
        command: 'pnpm test:e2e --scenario=ops-422-idempotency',
        artifact: '24/24 cenários E2E verdes',
      },
      {
        id: 'sandbox-pii',
        workflow: '.github/workflows/sandbox-pii-audit.yml',
        title: 'Egress & Secret Isolation',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '19s',
        summary: 'Runner efêmero sem acesso à rede externa nem leitura de .env produtivo.',
        command: 'docker run --network=none hexaflow/n3-runner verify',
        artifact: 'Isolamento efêmero ativo',
      },
      {
        id: 'human-gate',
        workflow: '.github/workflows/policy-zero-automerge.yml',
        title: 'Aprovação Code Owners',
        status: 'enforced',
        statusLabel: 'Ativo',
        duration: 'Obrigatório',
        summary: 'PR #1084 aguardando revisão explícita de Tech Lead ou CTO.',
        command: 'gh pr checks 1084 --watch --require-codeowners',
        artifact: 'Pronto para review humano',
      },
    ],
  },
];

export function getPipelineChannel(channelId: PipelineChannelId): PipelineChannelStatus {
  return (
    PIPELINE_STATUS_CHANNELS.find((channel) => channel.id === channelId) ??
    PIPELINE_STATUS_CHANNELS[0]
  );
}

export function getCicdCheckById(
  channel: PipelineChannelStatus,
  checkId: string
): CicdCheckItem {
  return channel.checks.find((item) => item.id === checkId) ?? channel.checks[0];
}

export function countHealthyChecks(channel: PipelineChannelStatus): {
  healthy: number;
  total: number;
} {
  const healthy = channel.checks.filter(
    (item) => item.status === 'passed' || item.status === 'enforced'
  ).length;
  return {
    healthy,
    total: channel.checks.length,
  };
}
