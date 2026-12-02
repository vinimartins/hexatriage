import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeHexagonalBoundaries,
  BoundaryGuardConfig,
  DEFAULT_BOUNDARY_GUARD_CONFIG,
} from '../src/oss/boundaryGuard';
import {
  auditDryCompliance,
  DEFAULT_CANONICAL_PORTS,
} from '../src/oss/dryAudit';
import { redactSensitiveData } from '../src/oss/piiRedactor';
import { buildPrEvidenceReport } from '../src/oss/prEvidence';
import {
  ArchitectureException,
  OssModuleId,
  PiiCategory,
  PrEvidenceInput,
} from '../src/oss/types';

const CHECK_MODULES = ['boundary-guard', 'dry-audit'] as const;
const ALL_MODULES: OssModuleId[] = [
  'boundary-guard',
  'dry-audit',
  'pii-redactor',
  'pr-evidence',
];
const TEXT_FILE_EXTENSIONS = new Set([
  '.csv',
  '.json',
  '.log',
  '.md',
  '.ndjson',
  '.txt',
]);

interface CliRules {
  autoMerge: false;
  enabledModules: OssModuleId[];
  boundaryGuard: BoundaryGuardConfig;
  dryAudit: { canonicalPorts: string[] };
  piiRedactor: { categories: PiiCategory[] };
  prEvidence: { autoMerge: false };
}

const DEFAULT_RULES: CliRules = {
  autoMerge: false,
  enabledModules: [...ALL_MODULES],
  boundaryGuard: DEFAULT_BOUNDARY_GUARD_CONFIG,
  dryAudit: { canonicalPorts: DEFAULT_CANONICAL_PORTS },
  piiRedactor: {
    categories: ['CPF', 'CNPJ', 'EMAIL', 'JWT_BEARER', 'API_KEY', 'DB_URI', 'AUTH_HEADER'],
  },
  prEvidence: { autoMerge: false },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readStringArray(
  value: unknown,
  fallback: string[],
  settingName: string
): string[] {
  if (value === undefined) return [...fallback];
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string' && item.trim())) {
    throw new Error(`A configuração ${settingName} precisa ser uma lista de strings não vazias.`);
  }
  return value;
}

function loadRules(cwd: string): CliRules {
  const rulesPath = path.join(cwd, '.hexaflow', 'rules.json');
  if (!fs.existsSync(rulesPath)) return DEFAULT_RULES;

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
  } catch {
    throw new Error(`JSON inválido em ${path.relative(cwd, rulesPath)}.`);
  }
  if (!isRecord(parsed) || parsed.schema !== 'hexaflow/rules/v1') {
    throw new Error(`${path.relative(cwd, rulesPath)} não corresponde ao schema hexaflow/rules/v1.`);
  }
  if (parsed.autoMerge !== undefined && parsed.autoMerge !== false) {
    throw new Error('A política autoMerge precisa permanecer false.');
  }

  const enabledModules = readStringArray(
    parsed.enabledModules,
    DEFAULT_RULES.enabledModules,
    'enabledModules'
  ) as OssModuleId[];
  const unknownModules = enabledModules.filter((module) => !ALL_MODULES.includes(module));
  if (unknownModules.length > 0) {
    throw new Error(`Módulos desconhecidos em rules.json: ${unknownModules.join(', ')}.`);
  }

  const readSection = (key: string): Record<string, unknown> => {
    const value = parsed[key];
    if (value === undefined) return {};
    if (!isRecord(value)) {
      throw new Error(`${path.relative(cwd, rulesPath)}: a seção "${key}" precisa ser um objeto.`);
    }
    return value;
  };
  const boundaryRaw = readSection('boundaryGuard');
  const dryRaw = readSection('dryAudit');
  const piiRaw = readSection('piiRedactor');
  const evidenceRaw = readSection('prEvidence');
  if (
    (evidenceRaw.autoMerge !== undefined && evidenceRaw.autoMerge !== false) ||
    (evidenceRaw.requireHumanReview !== undefined && evidenceRaw.requireHumanReview !== true) ||
    (evidenceRaw.requireRca !== undefined && evidenceRaw.requireRca !== true)
  ) {
    throw new Error(
      'prEvidence precisa manter autoMerge=false, requireHumanReview=true e requireRca=true.'
    );
  }

  const categories = readStringArray(
    piiRaw.categories,
    DEFAULT_RULES.piiRedactor.categories,
    'piiRedactor.categories'
  );
  const validCategories: PiiCategory[] = [
    'CPF',
    'CNPJ',
    'EMAIL',
    'JWT_BEARER',
    'API_KEY',
    'DB_URI',
    'AUTH_HEADER',
  ];
  const invalidCategories = categories.filter(
    (category) => !validCategories.includes(category as PiiCategory)
  );
  if (invalidCategories.length > 0) {
    throw new Error(`Categorias PII desconhecidas: ${invalidCategories.join(', ')}.`);
  }
  const canonicalPorts = readStringArray(
    dryRaw.canonicalPorts,
    DEFAULT_CANONICAL_PORTS,
    'dryAudit.canonicalPorts'
  );
  const invalidCanonicalPorts = canonicalPorts.filter(
    (port) => !DEFAULT_CANONICAL_PORTS.includes(port)
  );
  if (invalidCanonicalPorts.length > 0) {
    throw new Error(`Contratos canônicos desconhecidos: ${invalidCanonicalPorts.join(', ')}.`);
  }
  if (enabledModules.includes('dry-audit') && canonicalPorts.length === 0) {
    throw new Error('dry-audit está habilitado, mas dryAudit.canonicalPorts está vazio.');
  }
  if (enabledModules.includes('pii-redactor') && categories.length === 0) {
    throw new Error('pii-redactor está habilitado, mas piiRedactor.categories está vazio.');
  }

  return {
    autoMerge: false,
    enabledModules,
    boundaryGuard: {
      coreDomainPaths: readStringArray(
        boundaryRaw.coreDomainPaths,
        DEFAULT_BOUNDARY_GUARD_CONFIG.coreDomainPaths,
        'boundaryGuard.coreDomainPaths'
      ),
      portsPaths: readStringArray(
        boundaryRaw.portsPaths,
        DEFAULT_BOUNDARY_GUARD_CONFIG.portsPaths,
        'boundaryGuard.portsPaths'
      ),
      forbiddenInCore: readStringArray(
        boundaryRaw.forbiddenInCore,
        DEFAULT_BOUNDARY_GUARD_CONFIG.forbiddenInCore,
        'boundaryGuard.forbiddenInCore'
      ),
    },
    dryAudit: {
      canonicalPorts,
    },
    piiRedactor: { categories: categories as PiiCategory[] },
    prEvidence: { autoMerge: false },
  };
}

function loadExceptions(cwd: string): ArchitectureException[] {
  const excPath = path.join(cwd, '.hexaflow', 'exceptions.json');
  if (!fs.existsSync(excPath)) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(excPath, 'utf8'));
  } catch {
    throw new Error(`JSON inválido em ${path.relative(cwd, excPath)}.`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${path.relative(cwd, excPath)} precisa conter uma lista de exceções.`);
  }

  return parsed.map((item, index) => {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      typeof item.ruleId !== 'string' ||
      typeof item.filePattern !== 'string' ||
      typeof item.approvedBy !== 'string' ||
      typeof item.ticketRef !== 'string' ||
      typeof item.justification !== 'string' ||
      typeof item.expiresAt !== 'string' ||
      !isValidIsoDate(item.expiresAt) ||
      !item.id.trim() ||
      !item.ruleId.trim() ||
      !item.filePattern.trim() ||
      !item.approvedBy.trim() ||
      !item.ticketRef.trim() ||
      !item.justification.trim()
    ) {
      throw new Error(`Exceção inválida na posição ${index} de ${path.relative(cwd, excPath)}.`);
    }
    return item as ArchitectureException;
  });
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function collectTsFiles(targetPath: string): string[] {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    return /\.(ts|tsx|js|jsx)$/.test(targetPath) ? [targetPath] : [];
  }
  if (!stat.isDirectory()) return [];

  const results: string[] = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (
      entry.isFile() &&
      /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|jsx)$/.test(entry.name) &&
      entry.name !== 'presets.ts'
    ) {
      results.push(full);
    }
  }
  return results.sort();
}

function collectTextFiles(targetPath: string): string[] {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return [targetPath];
  if (!stat.isDirectory()) return [];

  const results: string[] = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTextFiles(full));
    } else if (entry.isFile() && TEXT_FILE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results.sort();
}

function parseOnlyModules(
  args: string[],
  enabledModules: OssModuleId[]
): typeof CHECK_MODULES[number][] {
  const available = CHECK_MODULES.filter((module) => enabledModules.includes(module));
  const onlyArg = args.find((arg) => arg.startsWith('--only='));
  if (!onlyArg || onlyArg === '--only=all') {
    if (available.length === 0) {
      throw new Error('Nenhum módulo check está habilitado em .hexaflow/rules.json.');
    }
    return available;
  }

  const raw = onlyArg.slice('--only='.length);
  if (raw === 'all') {
    if (available.length === 0) {
      throw new Error('Nenhum módulo check está habilitado em .hexaflow/rules.json.');
    }
    return available;
  }
  const requested = raw.split(',').map((module) => module.trim()).filter(Boolean);
  if (requested.length === 0) throw new Error('--only precisa listar ao menos um módulo.');

  const invalid = requested.filter(
    (module) =>
      !CHECK_MODULES.includes(module as typeof CHECK_MODULES[number]) ||
      !enabledModules.includes(module as OssModuleId)
  );
  if (invalid.length > 0) {
    const hints: Record<string, string> = {
      'pii-redactor': 'use o comando "redact"',
      'pr-evidence': 'use o comando "evidence --input=<arquivo.json>"',
    };
    const details = invalid.map((module) => `${module}${hints[module] ? ` (${hints[module]})` : ''}`);
    throw new Error(
      `Módulo(s) não executável(is) por "check": ${details.join(', ')}. ` +
        `Este comando aceita: ${CHECK_MODULES.join(', ')}.`
    );
  }
  return [...new Set(requested)] as typeof CHECK_MODULES[number][];
}

function runCheck(args: string[]): void {
  const cwd = process.cwd();
  const rules = loadRules(cwd);
  const modules = parseOnlyModules(args, rules.enabledModules);
  const targetArg = args.find((arg) => !arg.startsWith('--')) ?? 'src';
  const targetPath = path.resolve(cwd, targetArg);
  const files = collectTsFiles(targetPath);
  const exceptions = loadExceptions(cwd);

  if (files.length === 0) {
    throw new Error(`Nenhum arquivo TypeScript/JS encontrado em "${targetArg}".`);
  }

  let hasErrors = false;
  const referenceDate = new Date().toISOString().slice(0, 10);
  for (const absFile of files) {
    const relPath = path.relative(cwd, absFile);
    const content = fs.readFileSync(absFile, 'utf8');

    if (modules.includes('boundary-guard')) {
      const boundary = analyzeHexagonalBoundaries(
        relPath,
        content,
        exceptions,
        referenceDate,
        rules.boundaryGuard
      );
      for (const violation of boundary.waivedViolations) {
        console.warn(
          `[boundary-guard] ${relPath}:${violation.line} (${violation.ruleId}) ` +
            `EXCEÇÃO ${violation.waivedByException?.id} até ${violation.waivedByException?.expiresAt}.`
        );
      }
      if (!boundary.passed) {
        hasErrors = true;
        for (const violation of boundary.violations) {
          console.error(
            `[boundary-guard] ${relPath}:${violation.line} (${violation.ruleId}) ${violation.message}`
          );
        }
      }
    }

    if (modules.includes('dry-audit')) {
      const dry = auditDryCompliance(content, rules.dryAudit.canonicalPorts);
      if (!dry.passed) {
        hasErrors = true;
        for (const finding of dry.findings) {
          console.error(
            `[dry-audit] ${relPath}:${finding.line} (${finding.patternId}) ${finding.message}`
          );
        }
      }
    }
  }

  console.log(
    `[hexaflow] Check concluído: ${files.length} arquivo(s) analisado(s) com ` +
      `[${modules.join(', ')}] -> ${hasErrors ? 'FALHOU (exit 1)' : 'APROVADO (exit 0)'}`
  );
  process.exitCode = hasErrors ? 1 : 0;
}

function runRedact(args: string[]): void {
  const cwd = process.cwd();
  const rules = loadRules(cwd);
  if (!rules.enabledModules.includes('pii-redactor')) {
    throw new Error('pii-redactor não está habilitado em .hexaflow/rules.json.');
  }
  const verifyClean = args.includes('--verify-clean');
  const targetArg = args.find((arg) => !arg.startsWith('--'));
  if (!targetArg) {
    throw new Error('Uso: hexaflow redact [--verify-clean] <arquivo-ou-diretório>');
  }

  const absPath = path.resolve(cwd, targetArg);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Caminho não encontrado: ${targetArg}`);
  }
  const files = collectTextFiles(absPath);
  if (files.length === 0) throw new Error(`Nenhum arquivo de texto encontrado em "${targetArg}".`);

  let filesWithMatches = 0;
  let totalMatches = 0;
  for (const file of files) {
    const result = redactSensitiveData(
      fs.readFileSync(file, 'utf8'),
      rules.piiRedactor.categories
    );
    totalMatches += result.totalMatches;
    if (result.totalMatches > 0) filesWithMatches += 1;

    if (verifyClean) {
      console.log(
        `[pii-redactor] ${path.relative(cwd, file)}: ` +
          (result.totalMatches === 0
            ? 'nenhum padrão conhecido detectado.'
            : `${result.totalMatches} padrão(ões) conhecido(s) detectado(s); conteúdo omitido.`)
      );
    } else {
      console.log(`--- ${path.relative(cwd, file)} ---`);
      console.log(result.redactedText);
    }
  }

  if (verifyClean) {
    console.log(
      `[pii-redactor] Cobertura heurística: ${files.length} arquivo(s), ` +
        `${totalMatches} ocorrência(s) conhecida(s). A ausência de matches não prova ausência de dados sensíveis.`
    );
    process.exitCode = filesWithMatches > 0 ? 1 : 0;
  } else {
    console.error(
      `[pii-redactor] ${totalMatches} ocorrência(s) de padrões conhecidos substituída(s). ` +
        `A cobertura é heurística e não garante que o texto esteja seguro para envio.`
    );
  }
}

function isPrEvidenceInput(value: unknown): value is PrEvidenceInput {
  if (!value || typeof value !== 'object') return false;
  const input = value as Record<string, unknown>;
  return (
    typeof input.ticketId === 'string' &&
    typeof input.title === 'string' &&
    typeof input.rootCause === 'string' &&
    Array.isArray(input.changedFiles) &&
    input.changedFiles.every((file) => typeof file === 'string') &&
    typeof input.testsSummary === 'string' &&
    Array.isArray(input.guardrailsPassed) &&
    input.guardrailsPassed.every((guardrail) => typeof guardrail === 'string') &&
    typeof input.autoMerge === 'boolean' &&
    Array.isArray(input.requiredReviewers) &&
    input.requiredReviewers.every((reviewer) => typeof reviewer === 'string')
  );
}

function runEvidence(args: string[]): void {
  const cwd = process.cwd();
  const rules = loadRules(cwd);
  if (!rules.enabledModules.includes('pr-evidence')) {
    throw new Error('pr-evidence não está habilitado em .hexaflow/rules.json.');
  }
  const inputArg =
    args.find((arg) => arg.startsWith('--input='))?.slice('--input='.length) ??
    (args.includes('--input') ? args[args.indexOf('--input') + 1] : undefined);
  if (!inputArg || inputArg.startsWith('--')) {
    throw new Error('Uso: hexaflow evidence --input=<arquivo.json> (não há evidência padrão/fabricada).');
  }

  const inputPath = path.resolve(cwd, inputArg);
  if (!fs.existsSync(inputPath) || !fs.statSync(inputPath).isFile()) {
    throw new Error(`Arquivo de evidências não encontrado: ${inputArg}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  } catch {
    throw new Error(`JSON inválido em ${inputArg}.`);
  }
  if (!isPrEvidenceInput(parsed)) {
    throw new Error(
      'Formato de evidências inválido. Informe ticketId, title, rootCause, changedFiles, ' +
        'testsSummary, guardrailsPassed, autoMerge e requiredReviewers.'
    );
  }

  const report = buildPrEvidenceReport(parsed);
  console.log(report.markdown);
  process.exitCode = report.exitCode;
}

function printHelp(): void {
  console.log(
    [
      'HexaFlow OSS CLI — verificações locais experimentais',
      'Comandos:',
      '  hexaflow check [--only=boundary-guard,dry-audit] [caminho]',
      '  hexaflow redact [--verify-clean] <arquivo-ou-diretório>',
      '  hexaflow evidence --input=<arquivo.json>',
      '',
      'Os módulos de verificação são heurísticos; não substituem revisão de segurança.',
    ].join('\n')
  );
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === 'check') {
    runCheck(rest);
  } else if (command === 'redact') {
    runRedact(rest);
  } else if (command === 'evidence') {
    runEvidence(rest);
  } else if (!command || command === '--help' || command === '-h') {
    printHelp();
  } else {
    printHelp();
    throw new Error(`Comando desconhecido: ${command}`);
  }
} catch (error) {
  console.error(`[hexaflow] ${error instanceof Error ? error.message : 'Falha inesperada.'}`);
  process.exitCode = 1;
}
