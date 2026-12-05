// Cenários de regras de arquitetura e DRY (fixtures para testes e documentação).
export type HookScenarioId = 'clean' | 'violation';

export interface GitHookRule {
  id: string;
  tool: 'Husky · pre-commit' | 'lint-staged' | 'Husky · commit-msg';
  name: string;
  targetGlob: string;
  cleanCodeRule: string;
  status: 'passed' | 'blocked';
  statusLabel: string;
  duration: string;
  detail: string;
  terminalLine: string;
}

export interface GitHookScenario {
  id: HookScenarioId;
  label: string;
  badgeText: string;
  exitCode: 0 | 1;
  commitCommand: string;
  stagedFiles: string[];
  summary: string;
  hooks: GitHookRule[];
}

export const GIT_HOOK_SCENARIOS: Record<HookScenarioId, GitHookScenario> = {
  clean: {
    id: 'clean',
    label: 'Patch N3 Limpo (Aprovado)',
    badgeText: 'Hooks Ativos · Commit Liberado (exit 0)',
    exitCode: 0,
    commitCommand: 'git commit -m "fix(ops-422): aplicar Clean Code e IdempotencyPort"',
    stagedFiles: [
      'src/domain/entities/AppointmentSlot.ts',
      'src/application/use-cases/SyncCalendarUseCase.ts',
      'src/adapters/inbound/WhatsAppWebhookAdapter.ts',
    ],
    summary:
      'Husky e lint-staged validaram automaticamente complexidade, fronteiras hexagonais, DRY e sanitização de segredos antes do commit.',
    hooks: [
      {
        id: 'lint-staged-clean-code',
        tool: 'lint-staged',
        name: 'ESLint Clean Code & Prettier',
        targetGlob: 'src/**/*.ts',
        cleanCodeRule: 'complexity <= 6 · depth <= 2',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '1.2s',
        detail: '3 arquivos staged validados com Early Return, tipagem estrita e zero code smells.',
        terminalLine: '✔ eslint --max-warnings=0 --rule "complexity:[error,6]" (3 files)',
      },
      {
        id: 'husky-hexagonal',
        tool: 'Husky · pre-commit',
        name: 'Hexagonal Boundary Cruiser',
        targetGlob: 'src/domain/**/*.ts',
        cleanCodeRule: 'no-infra-in-core-domain',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '0.8s',
        detail: 'Core Domain sem imports de Supabase, HTTP clients ou SDKs de terceiros.',
        terminalLine: '✔ depcruise src/domain --config .dependency-cruiser.cjs (0 violations)',
      },
      {
        id: 'husky-dry-pii',
        tool: 'Husky · pre-commit',
        name: 'Auditoria DRY & Secret Scan',
        targetGlob: 'staged diff',
        cleanCodeRule: 'dry-reuse · zero-pii',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '1.1s',
        detail: 'Reuso de IdempotencyPort confirmado; nenhum token ou dado pessoal no diff.',
        terminalLine: '✔ hexaflow-hooks dry-and-secret-check --staged (clean)',
      },
      {
        id: 'commitlint-itil',
        tool: 'Husky · commit-msg',
        name: 'Commitlint ITIL & Rastreio',
        targetGlob: '.git/COMMIT_EDITMSG',
        cleanCodeRule: 'require-itil-ticket-ref',
        status: 'passed',
        statusLabel: 'Passou',
        duration: '0.2s',
        detail: 'Mensagem padronizada vinculada ao ticket OPS-422 pronta para abrir PR.',
        terminalLine: '✔ commitlint --edit .git/COMMIT_EDITMSG (OPS-422 linked)',
      },
    ],
  },
  violation: {
    id: 'violation',
    label: 'Simular Violação (Bloqueado)',
    badgeText: 'Bloqueio Preventivo · Commit Abortado (exit 1)',
    exitCode: 1,
    commitCommand: 'git commit -m "wip: quick hotfix"',
    stagedFiles: [
      'src/domain/entities/AppointmentSlot.ts',
      'src/workers/whatsapp-webhook.ts',
    ],
    summary:
      'Commit bloqueado localmente antes mesmo de chegar ao repositório remoto: código acoplado, complexo ou sem vínculo ITIL não entra no histórico.',
    hooks: [
      {
        id: 'lint-staged-clean-code',
        tool: 'lint-staged',
        name: 'ESLint Clean Code & Prettier',
        targetGlob: 'src/**/*.ts',
        cleanCodeRule: 'complexity <= 6 · depth <= 2',
        status: 'blocked',
        statusLabel: 'Bloqueado',
        duration: '0.9s',
        detail: 'Aninhamento excessivo (4 níveis de if) e complexidade 11/6 em confirmSlot().',
        terminalLine: '✖ eslint: Function confirmSlot has complexity 11 (max allowed 6)',
      },
      {
        id: 'husky-hexagonal',
        tool: 'Husky · pre-commit',
        name: 'Hexagonal Boundary Cruiser',
        targetGlob: 'src/domain/**/*.ts',
        cleanCodeRule: 'no-infra-in-core-domain',
        status: 'blocked',
        statusLabel: 'Bloqueado',
        duration: '0.7s',
        detail: 'Import direto de @supabase/supabase-js detectado dentro da entidade de domínio.',
        terminalLine: '✖ depcruise: forbidden domain -> @supabase/supabase-js dependency',
      },
      {
        id: 'husky-dry-pii',
        tool: 'Husky · pre-commit',
        name: 'Auditoria DRY & Secret Scan',
        targetGlob: 'staged diff',
        cleanCodeRule: 'dry-reuse · zero-pii',
        status: 'blocked',
        statusLabel: 'Bloqueado',
        duration: '1.0s',
        detail: 'Detectado helper duplicado de idempotência e telefone em texto plano no log.',
        terminalLine: '✖ hexaflow-hooks: duplicate helper + unmasked PII detected in diff',
      },
      {
        id: 'commitlint-itil',
        tool: 'Husky · commit-msg',
        name: 'Commitlint ITIL & Rastreio',
        targetGlob: '.git/COMMIT_EDITMSG',
        cleanCodeRule: 'require-itil-ticket-ref',
        status: 'blocked',
        statusLabel: 'Bloqueado',
        duration: '0.2s',
        detail: 'Commit "wip: quick hotfix" rejeitado por não referenciar ticket ITIL.',
        terminalLine: '✖ commitlint: subject must include ticket scope e.g. fix(ops-422)',
      },
    ],
  },
};

export function getGitHookScenario(scenarioId: HookScenarioId): GitHookScenario {
  return GIT_HOOK_SCENARIOS[scenarioId] ?? GIT_HOOK_SCENARIOS.clean;
}

export function summarizeHookOutcomes(scenario: GitHookScenario): {
  passed: number;
  blocked: number;
  total: number;
} {
  let passed = 0;
  let blocked = 0;
  for (const hook of scenario.hooks) {
    if (hook.status === 'passed') passed += 1;
    else blocked += 1;
  }
  return {
    passed,
    blocked,
    total: scenario.hooks.length,
  };
}
