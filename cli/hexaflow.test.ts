import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cliPath = fileURLToPath(new URL('./hexaflow.ts', import.meta.url));
const tsxPath = fileURLToPath(new URL('../node_modules/tsx/dist/cli.mjs', import.meta.url));

function withTempRepo(run: (repoPath: string) => void): void {
  const repoPath = fs.mkdtempSync(path.join(os.tmpdir(), 'hexaflow-cli-test-'));
  try {
    run(repoPath);
  } finally {
    fs.rmSync(repoPath, { recursive: true, force: true });
  }
}

function runCli(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [tsxPath, cliPath, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

test('check refuses to report success for modules it does not execute', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, 'src'));
    fs.writeFileSync(path.join(repoPath, 'src', 'index.ts'), 'export const value = 1;\n');

    const result = runCli(repoPath, 'check', '--only=pii-redactor', 'src/');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /use o comando "redact"/);
    assert.doesNotMatch(result.stdout, /APROVADO/);
  });
});

test('redact verify-clean supports directories and never prints detected source content', () => {
  withTempRepo((repoPath) => {
    const logsPath = path.join(repoPath, 'logs');
    fs.mkdirSync(logsPath);
    fs.writeFileSync(path.join(logsPath, 'clean.log'), 'INFO incident OPS-422 handled\n');

    const clean = runCli(repoPath, 'redact', '--verify-clean', 'logs/');
    assert.equal(clean.status, 0);
    assert.match(clean.stdout, /nenhum padrão conhecido detectado/);

    const secret = 'contact=person@example.com';
    fs.writeFileSync(path.join(logsPath, 'incident.log'), secret);
    const dirty = runCli(repoPath, 'redact', '--verify-clean', 'logs/');
    assert.equal(dirty.status, 1);
    assert.match(dirty.stdout, /conteúdo omitido/);
    assert.doesNotMatch(dirty.stdout, /person@example\.com/);
  });
});

test('evidence requires an explicit input file and does not create sample evidence', () => {
  withTempRepo((repoPath) => {
    const result = runCli(repoPath, 'evidence', '--ticket=OPS-422');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /não há evidência padrão\/fabricada/);
    assert.doesNotMatch(result.stdout, /Causa raiz delimitada em sandbox/);
  });
});

test('evidence report identifies caller-provided claims as unverified', () => {
  withTempRepo((repoPath) => {
    const inputPath = path.join(repoPath, 'evidence.json');
    fs.writeFileSync(
      inputPath,
      JSON.stringify({
        ticketId: 'OPS-422',
        title: 'Fix transient test fixture',
        rootCause: 'The test fixture used an obsolete timeout.',
        changedFiles: ['src/fixture.ts'],
        testsSummary: 'npm test: 12 passed',
        guardrailsPassed: ['boundary-guard'],
        autoMerge: false,
        requiredReviewers: ['@tech-lead'],
      })
    );

    const result = runCli(repoPath, 'evidence', '--input=evidence.json');

    assert.equal(result.status, 0);
    assert.match(result.stdout, /caller-provided|fornecidos ao gerador/);
    assert.match(result.stdout, /npm test: 12 passed/);
  });
});

test('expired architecture exceptions fail the check using the current date', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, 'src', 'core', 'domain'), { recursive: true });
    fs.mkdirSync(path.join(repoPath, '.hexaflow'));
    fs.writeFileSync(
      path.join(repoPath, 'src', 'core', 'domain', 'Legacy.ts'),
      "import { PrismaClient } from '@prisma/client';\n"
    );
    fs.writeFileSync(
      path.join(repoPath, '.hexaflow', 'exceptions.json'),
      JSON.stringify([
        {
          id: 'EXC-OLD',
          ruleId: 'hexagonal/no-infra-in-core',
          filePattern: 'src/core/domain/Legacy.ts',
          approvedBy: '@tech-lead',
          ticketRef: 'OPS-1',
          expiresAt: '2000-01-01',
          justification: 'Expired test exception.',
        },
      ])
    );

    const result = runCli(repoPath, 'check', '--only=boundary-guard', 'src/');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /hexagonal\/no-infra-in-core/);
  });
});

test('check reads configured architecture paths and forbidden packages', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, 'custom', 'domain'), { recursive: true });
    fs.mkdirSync(path.join(repoPath, '.hexaflow'));
    fs.writeFileSync(
      path.join(repoPath, 'custom', 'domain', 'Service.ts'),
      "import client from 'custom-http-client';\n"
    );
    fs.writeFileSync(
      path.join(repoPath, '.hexaflow', 'rules.json'),
      JSON.stringify({
        schema: 'hexaflow/rules/v1',
        autoMerge: false,
        enabledModules: ['boundary-guard'],
        boundaryGuard: {
          coreDomainPaths: ['custom/domain'],
          portsPaths: [],
          forbiddenInCore: ['custom-http-client'],
        },
        dryAudit: { canonicalPorts: [] },
        piiRedactor: { categories: ['EMAIL'] },
        prEvidence: { autoMerge: false, requireHumanReview: true },
      })
    );

    const result = runCli(repoPath, 'check', '--only=boundary-guard', 'custom/');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /pacote proibido pela configuração/);
  });
});

test('check refuses --only=all when no executable check module is enabled', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, '.hexaflow'));
    fs.writeFileSync(
      path.join(repoPath, '.hexaflow', 'rules.json'),
      JSON.stringify({
        schema: 'hexaflow/rules/v1',
        autoMerge: false,
        enabledModules: ['pii-redactor', 'pr-evidence'],
      })
    );

    const result = runCli(repoPath, 'check', '--only=all');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Nenhum módulo check está habilitado/);
    assert.doesNotMatch(result.stdout, /APROVADO/);
  });
});

test('rules reject unknown canonical ports instead of silently disabling checks', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, '.hexaflow'));
    fs.writeFileSync(
      path.join(repoPath, '.hexaflow', 'rules.json'),
      JSON.stringify({
        schema: 'hexaflow/rules/v1',
        autoMerge: false,
        enabledModules: ['dry-audit'],
        dryAudit: { canonicalPorts: ['NotARealPort'] },
      })
    );

    const result = runCli(repoPath, 'check', '--only=dry-audit');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Contratos canônicos desconhecidos/);
    assert.doesNotMatch(result.stdout, /APROVADO/);
  });
});

test('rules fail closed when an enabled heuristic module has no active rules', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, '.hexaflow'));
    fs.writeFileSync(
      path.join(repoPath, '.hexaflow', 'rules.json'),
      JSON.stringify({
        schema: 'hexaflow/rules/v1',
        autoMerge: false,
        enabledModules: ['dry-audit', 'pii-redactor'],
        dryAudit: { canonicalPorts: [] },
        piiRedactor: { categories: [] },
      })
    );

    const result = runCli(repoPath, 'check', '--only=dry-audit');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /dryAudit\.canonicalPorts está vazio/);
    assert.doesNotMatch(result.stdout, /APROVADO/);
  });
});

test('rules cannot disable required RCA in user-provided PR evidence', () => {
  withTempRepo((repoPath) => {
    fs.mkdirSync(path.join(repoPath, '.hexaflow'));
    fs.writeFileSync(
      path.join(repoPath, '.hexaflow', 'rules.json'),
      JSON.stringify({
        schema: 'hexaflow/rules/v1',
        autoMerge: false,
        prEvidence: {
          requireRca: false,
          requireHumanReview: true,
          autoMerge: false,
        },
      })
    );

    const result = runCli(repoPath, 'evidence', '--input=evidence.json');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /requireRca=true/);
  });
});
