import { ArchitectureException, OssModuleId, OssModuleMeta } from './types';

export const OSS_MODULES: OssModuleMeta[] = [
  {
    id: 'boundary-guard',
    packageName: '@hexaflow/boundary-guard',
    shortName: 'boundary-guard',
    cliCommand: 'npx tsx cli/hexaflow.ts check --only=boundary-guard src/',
    tagline: 'Valida isolamento entre Core Domain, Ports e Adapters',
    problemSolved:
      'Impede que ORM, SDKs externos ou chamadas HTTP vazem para dentro da regra de negócio.',
    standaloneBenefit: 'Adote apenas no pre-commit ou CI sem instalar orquestrador nem agentes.',
    defaultEnabled: true,
  },
  {
    id: 'dry-audit',
    packageName: '@hexaflow/dry-audit',
    shortName: 'dry-audit',
    cliCommand: 'npx tsx cli/hexaflow.ts check --only=dry-audit src/',
    tagline: 'Detecta helpers paralelos e exige reuso de contratos canônicos',
    problemSolved:
      'Sinaliza reimplementação inline de HMAC, backoff manual, locks ou validação repetida.',
    standaloneBenefit: 'Funciona como gate leve de code review e linter arquitetural.',
    defaultEnabled: true,
  },
  {
    id: 'pii-redactor',
    packageName: '@hexaflow/pii-redactor',
    shortName: 'pii-redactor',
    cliCommand: 'npx tsx cli/hexaflow.ts redact logs/incidente.log',
    tagline: 'Sanitiza CPF, CNPJ, JWT, chaves AWS/API e URIs antes de logs ou prompts',
    problemSolved:
      'Bloqueia exposição acidental de dados sensíveis ao enviar contexto de incidentes ou diffs.',
    standaloneBenefit: 'Útil imediatamente em qualquer pipe Unix, CI ou triagem de logs.',
    defaultEnabled: true,
  },
  {
    id: 'pr-evidence',
    packageName: '@hexaflow/pr-evidence',
    shortName: 'pr-evidence',
    cliCommand: 'npx tsx cli/hexaflow.ts evidence --ticket OPS-422',
    tagline: 'Gera e valida laudo de RCA, Blast Radius e trava auto_merge: false',
    problemSolved:
      'Garante que todo PR traga causa raiz, lista exata de arquivos afetados e checklist humano.',
    standaloneBenefit: 'Padroniza revisão humana em GitHub/GitLab sem mudar sua esteira atual.',
    defaultEnabled: false,
  },
];

export type FeedbackRuleActionId =
  | 'new-boundary-rule'
  | 'dry-canonical-port'
  | 'waived-exception';

export interface FeedbackLoopArtifactBundle {
  id: FeedbackRuleActionId;
  label: string;
  reviewComment: string;
  targetFile: string;
  gitDiffPreview: string[];
  resultingArtifact: string;
}

export const INITIAL_ARCH_EXCEPTIONS: ArchitectureException[] = [
  {
    id: 'EXC-2026-01',
    ruleId: 'hexagonal/no-infra-in-core',
    filePattern: 'src/core/domain/LegacyBillingShim.ts',
    approvedBy: '@tech-lead-core',
    ticketRef: 'OPS-389',
    expiresAt: '2026-12-31',
    justification: 'Migração gradual do módulo de cobrança legado para BillingPort.',
  },
];

export function buildModularQuickstart(selectedModules: OssModuleId[]): {
  modules: OssModuleId[];
  cliCommand: string;
  ciWorkflowYaml: string;
  rulesJson: string;
} {
  const safeModules: OssModuleId[] =
    selectedModules.length > 0 ? selectedModules : ['boundary-guard'];
  const onlyArg =
    safeModules.length === OSS_MODULES.length
      ? 'all'
      : safeModules.join(',');

  const cliCommand =
    safeModules.length === 1 && safeModules[0] === 'pii-redactor'
      ? 'npx tsx cli/hexaflow.ts redact logs/incidente.log'
      : safeModules.length === 1 && safeModules[0] === 'pr-evidence'
      ? 'npx tsx cli/hexaflow.ts evidence --ticket OPS-422 --files src/adapters/WebhookAdapter.ts'
      : `npx tsx cli/hexaflow.ts check --only=${onlyArg} src/`;

  const steps: string[] = [];
  if (safeModules.includes('boundary-guard')) {
    steps.push(
      '      - name: HexaFlow Boundary Guard',
      '        run: npx tsx cli/hexaflow.ts check --only=boundary-guard src/'
    );
  }
  if (safeModules.includes('dry-audit')) {
    steps.push(
      '      - name: HexaFlow DRY Audit',
      '        run: npx tsx cli/hexaflow.ts check --only=dry-audit src/'
    );
  }
  if (safeModules.includes('pii-redactor')) {
    steps.push(
      '      - name: HexaFlow PII Redactor Gate',
      '        run: npx tsx cli/hexaflow.ts redact --verify-clean logs/'
    );
  }
  if (safeModules.includes('pr-evidence')) {
    steps.push(
      '      - name: HexaFlow PR Evidence Policy (auto_merge=false)',
      '        run: npx tsx cli/hexaflow.ts evidence --verify-policy'
    );
  }

  const ciWorkflowYaml = [
    'name: HexaFlow OSS Guardrails',
    'on: [pull_request]',
    'jobs:',
    '  governance:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    "          node-version: '22'",
    '      - run: npm ci',
    ...steps,
  ].join('\n');

  const rulesJson = JSON.stringify(
    {
      schema: 'hexaflow/rules/v1',
      autoMerge: false,
      enabledModules: safeModules,
      boundaryGuard: {
        enabled: safeModules.includes('boundary-guard'),
        coreDomainPaths: ['src/core/domain', 'src/domain'],
        forbiddenInCore: ['@prisma/client', 'drizzle-orm', 'axios', 'fetch'],
      },
      dryAudit: {
        enabled: safeModules.includes('dry-audit'),
        canonicalPorts: ['IdempotencyPort', 'WebhookSignatureVerifier', 'RetryPolicy'],
      },
      piiRedactor: {
        enabled: safeModules.includes('pii-redactor'),
        categories: ['CPF', 'CNPJ', 'EMAIL', 'JWT_BEARER', 'API_KEY', 'DB_URI'],
      },
      prEvidence: {
        enabled: safeModules.includes('pr-evidence'),
        requireRca: true,
        requireHumanReview: true,
      },
    },
    null,
    2
  );

  return {
    modules: safeModules,
    cliCommand,
    ciWorkflowYaml,
    rulesJson,
  };
}

export const FEEDBACK_LOOP_BUNDLES: FeedbackLoopArtifactBundle[] = [
  {
    id: 'new-boundary-rule',
    label: 'Nova regra de fronteira no AGENTS.md',
    reviewComment:
      'Review humano no PR #1084: "Não usar fetch() direto dentro de src/core/domain; usar CalendarPort."',
    targetFile: 'AGENTS.md',
    gitDiffPreview: [
      '@@ -14,3 +14,6 @@',
      ' - Core Domain deve permanecer livre de ORM e clientes HTTP.',
      '+- [REGRA PR #1084] Proibido uso de `globalThis.fetch()` em `src/core/domain/**`.',
      '+  Utilize o contrato `CalendarPort` via injeção de dependência.',
      '+  Regra vinculada em `.hexaflow/rules.json` (boundaryGuard.forbidFetchInCore=true).',
    ],
    resultingArtifact: `# AGENTS.md — Memória Arquitetural Versionada

## Guardrails Obrigatórios
- Arquitetura Hexagonal: \`src/core/domain/\` não importa adapters, ORM ou HTTP.
- [REGRA PR #1084] Proibido \`fetch()\` em \`src/core/domain/\`; usar \`CalendarPort\`.
- DRY: reutilizar \`IdempotencyPort\`, \`WebhookSignatureVerifier\` e \`RetryPolicy\`.
- Human-in-the-Loop: \`autoMerge: false\` em todas as configurações.`,
  },
  {
    id: 'dry-canonical-port',
    label: 'Registrar contrato canônico em rules.json',
    reviewComment:
      'Review humano no PR #1089: "Webhook HMAC já existe em WebhookSignatureVerifier — bloquear helpers paralelos."',
    targetFile: '.hexaflow/rules.json',
    gitDiffPreview: [
      '@@ -9,4 +9,6 @@',
      '   "dryAudit": {',
      '     "enabled": true,',
      '-    "canonicalPorts": ["IdempotencyPort"]',
      '+    "canonicalPorts": ["IdempotencyPort", "WebhookSignatureVerifier"],',
      '+    "forbidInlinePatterns": ["createHmac"] // Gravado via Feedback Loop PR #1089',
      '   }',
    ],
    resultingArtifact: JSON.stringify(
      {
        schema: 'hexaflow/rules/v1',
        autoMerge: false,
        dryAudit: {
          enabled: true,
          canonicalPorts: ['IdempotencyPort', 'WebhookSignatureVerifier'],
          forbidInlinePatterns: ['createHmac'],
          recordedFromPr: '#1089',
        },
      },
      null,
      2
    ),
  },
  {
    id: 'waived-exception',
    label: 'Aprovar exceção temporária auditável',
    reviewComment:
      'Tech Lead aprovou exceção com prazo para o módulo legado `LegacyBillingShim.ts` até concluir migração.',
    targetFile: '.hexaflow/exceptions.json',
    gitDiffPreview: [
      '@@ -1,2 +1,11 @@',
      ' [',
      '+  {',
      '+    "id": "EXC-2026-01",',
      '+    "ruleId": "hexagonal/no-infra-in-core",',
      '+    "filePattern": "src/core/domain/LegacyBillingShim.ts",',
      '+    "approvedBy": "@tech-lead-core",',
      '+    "ticketRef": "OPS-389",',
      '+    "expiresAt": "2026-12-31"',
      '+  }',
      ' ]',
    ],
    resultingArtifact: JSON.stringify(INITIAL_ARCH_EXCEPTIONS, null, 2),
  },
];
