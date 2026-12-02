import {
  ArchitectureException,
  BoundaryAnalysisResult,
  BoundaryViolation,
} from './types';

export interface BoundaryPreset {
  id: 'violation' | 'clean' | 'waived';
  label: string;
  filePath: string;
  code: string;
}

export interface BoundaryGuardConfig {
  coreDomainPaths: string[];
  portsPaths: string[];
  forbiddenInCore: string[];
}

export const DEFAULT_BOUNDARY_GUARD_CONFIG: BoundaryGuardConfig = {
  coreDomainPaths: ['src/core/domain', 'src/domain'],
  portsPaths: ['src/core/ports', 'src/ports'],
  forbiddenInCore: [
    '@prisma/client',
    'prisma',
    'drizzle-orm',
    'typeorm',
    'sequelize',
    'mongoose',
    'axios',
    'got',
    'node-fetch',
    'undici',
    '@supabase/supabase-js',
    'stripe',
    'twilio',
    'openai',
    '@aws-sdk',
    'express',
    'fastify',
    '@nestjs',
    'pg',
    'mysql2',
    'ioredis',
    'redis',
    'fetch',
  ],
};

const INFRA_PACKAGES = [
  { match: /^@prisma\/client|^prisma$/i, category: 'ORM (Prisma)' },
  { match: /^drizzle-orm/i, category: 'ORM (Drizzle)' },
  { match: /^typeorm|^sequelize|^mongoose/i, category: 'ORM / ODM' },
  { match: /^axios$|^got$|^node-fetch$|^undici$/i, category: 'Cliente HTTP' },
  { match: /^@supabase\/supabase-js/i, category: 'SDK Supabase' },
  { match: /^stripe$|^twilio$|^openai$|^@aws-sdk\//i, category: 'SDK Externo' },
  { match: /^express$|^fastify$|^@nestjs\//i, category: 'Framework Web' },
  { match: /^pg$|^mysql2$|^ioredis$|^redis$/i, category: 'Driver de Banco' },
];

const ADAPTER_OR_INFRA_PATH_RE = /(^|\/)(adapters?|infra|infrastructure|repositories|controllers|http|workers)(\/|$)/i;
const CORE_DOMAIN_PATH_RE = /(^|\/)(core\/domain|domain)(\/|$)/i;
const PORTS_PATH_RE = /(^|\/)(core\/ports|ports)(\/|$)/i;

export function detectHexagonalLayer(
  filePath: string,
  config: BoundaryGuardConfig = DEFAULT_BOUNDARY_GUARD_CONFIG
): BoundaryAnalysisResult['layer'] {
  const normalized = filePath.replace(/\\/g, '/').trim();
  const matchesConfiguredPath = (paths: string[]) =>
    paths.some((configuredPath) => {
      const prefix = configuredPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      return normalized === prefix || normalized.startsWith(`${prefix}/`);
    });
  if (matchesConfiguredPath(config.coreDomainPaths) || CORE_DOMAIN_PATH_RE.test(normalized)) {
    return 'core-domain';
  }
  if (matchesConfiguredPath(config.portsPaths) || PORTS_PATH_RE.test(normalized)) return 'ports';
  if (ADAPTER_OR_INFRA_PATH_RE.test(normalized)) return 'adapters';
  if (/(^|\/)(application|use-cases|usecases)(\/|$)/i.test(normalized)) {
    return 'application';
  }
  return 'other';
}

function isExceptionActive(
  exception: ArchitectureException,
  filePath: string,
  ruleId: string,
  referenceDateIso: string
): boolean {
  if (exception.ruleId !== ruleId) return false;
  const normalizedPath = filePath.replace(/\\/g, '/');
  const patternMatch =
    normalizedPath.includes(exception.filePattern) ||
    exception.filePattern === '*';
  if (!patternMatch) return false;

  const refDate = referenceDateIso.slice(0, 10);
  return exception.expiresAt >= refDate;
}

export function extractImportSpecifiers(
  code: string
): Array<{ line: number; specifier: string }> {
  const results: Array<{ line: number; specifier: string }> = [];
  const lines = code.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*')) return;

    const esmMatch = rawLine.match(
      /(?:import|export)\s+(?:type\s+)?[\s\S]*?\s+from\s+['"]([^'"]+)['"]/
    );
    if (esmMatch) {
      results.push({ line: idx + 1, specifier: esmMatch[1] });
      return;
    }

    const sideEffectImport = rawLine.match(/^\s*import\s+['"]([^'"]+)['"]/);
    if (sideEffectImport) {
      results.push({ line: idx + 1, specifier: sideEffectImport[1] });
      return;
    }

    const requireMatch = rawLine.match(/require\(\s*['"]([^'"]+)['"]\s*\)/);
    if (requireMatch) {
      results.push({ line: idx + 1, specifier: requireMatch[1] });
    }
  });

  return results;
}

export function analyzeHexagonalBoundaries(
  filePath: string,
  code: string,
  exceptions: ArchitectureException[] = [],
  referenceDateIso = new Date().toISOString(),
  config: BoundaryGuardConfig = DEFAULT_BOUNDARY_GUARD_CONFIG
): BoundaryAnalysisResult {
  const layer = detectHexagonalLayer(filePath, config);
  const imports = extractImportSpecifiers(code);
  const violations: BoundaryViolation[] = [];
  const waivedViolations: BoundaryViolation[] = [];

  for (const imp of imports) {
    let candidateViolation: BoundaryViolation | null = null;

    if (layer === 'core-domain' || layer === 'ports') {
      const infraPkg = INFRA_PACKAGES.find((pkg) =>
        pkg.match.test(imp.specifier)
      );
      const configuredPackage = config.forbiddenInCore.find(
        (name) => name !== 'fetch' && (imp.specifier === name || imp.specifier.startsWith(`${name}/`))
      );
      if (infraPkg || configuredPackage) {
        candidateViolation = {
          line: imp.line,
          importSpecifier: imp.specifier,
          ruleId: 'hexagonal/no-infra-in-core',
          severity: 'error',
          message: `${layer} não pode importar ${infraPkg?.category ?? 'pacote proibido pela configuração'} ("${imp.specifier}").`,
          suggestion:
            'Extraia uma interface de contrato em core/ports/ e injete a implementação pelo Adapter.',
        };
      } else if (ADAPTER_OR_INFRA_PATH_RE.test(imp.specifier)) {
        candidateViolation = {
          line: imp.line,
          importSpecifier: imp.specifier,
          ruleId: 'hexagonal/no-adapter-import-in-core',
          severity: 'error',
          message: `${layer} depende diretamente de camada externa ("${imp.specifier}").`,
          suggestion:
            'Inverta a dependência: o Core define o Port e o Adapter importa o Port.',
        };
      } else if (layer === 'ports' && /use-?cases?|application/i.test(imp.specifier)) {
        candidateViolation = {
          line: imp.line,
          importSpecifier: imp.specifier,
          ruleId: 'hexagonal/ports-only-domain-types',
          severity: 'error',
          message: `Port não pode depender da camada de aplicação ("${imp.specifier}").`,
          suggestion: 'Use apenas entidades e value objects de core/domain/.',
        };
      }
    }

    // Also flag raw fetch() inside core-domain
    if (!candidateViolation && layer === 'core-domain') {
      // handled below via line scan
    }

    if (candidateViolation) {
      const activeWaiver = exceptions.find((exc) =>
        isExceptionActive(
          exc,
          filePath,
          candidateViolation!.ruleId,
          referenceDateIso
        )
      );
      if (activeWaiver) {
        waivedViolations.push({
          ...candidateViolation,
          severity: 'warn',
          waivedByException: activeWaiver,
        });
      } else {
        violations.push(candidateViolation);
      }
    }
  }

  // Detect direct fetch(...) call inside core-domain
  if (layer === 'core-domain' && config.forbiddenInCore.includes('fetch')) {
    const lines = code.split(/\r?\n/);
    lines.forEach((lineText, idx) => {
      const trimmed = lineText.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
      if (/\bfetch\s*\(/.test(lineText)) {
        const candidate: BoundaryViolation = {
          line: idx + 1,
          importSpecifier: 'globalThis.fetch()',
          ruleId: 'hexagonal/no-http-io-in-domain',
          severity: 'error',
          message: 'Chamada HTTP direta via fetch() detectada dentro de core/domain.',
          suggestion:
            'Mova o transporte HTTP para src/adapters/http/ e exponha um Port tipado.',
        };
        const activeWaiver = exceptions.find((exc) =>
          isExceptionActive(exc, filePath, candidate.ruleId, referenceDateIso)
        );
        if (activeWaiver) {
          waivedViolations.push({
            ...candidate,
            severity: 'warn',
            waivedByException: activeWaiver,
          });
        } else {
          violations.push(candidate);
        }
      }
    });
  }

  return {
    filePath,
    layer,
    exitCode: violations.length > 0 ? 1 : 0,
    passed: violations.length === 0,
    checkedImportsCount: imports.length,
    violations,
    waivedViolations,
  };
}
