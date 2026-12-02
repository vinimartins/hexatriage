export type HeroCliMode = 'npx' | 'docker';

export interface HeroCliPreset {
  mode: HeroCliMode;
  label: string;
  runtimeNote: string;
  command: string;
}

export const HERO_CLI_PRESETS: Record<HeroCliMode, HeroCliPreset> = {
  npx: {
    mode: 'npx',
    label: 'npx',
    runtimeNote: 'CLI local · verificadores heurísticos',
    command: 'npx --yes tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/',
  },
  docker: {
    mode: 'docker',
    label: 'docker run',
    runtimeNote: 'Inbox self-hosted Sentry · imagem local',
    command:
      'docker build -f docker/Dockerfile.app -t hexatriage:local . && docker run --rm -p 127.0.0.1:8787:8787 -e HEXATRIAGE_HOST=0.0.0.0 -e SENTRY_CLIENT_SECRET -e HEXATRIAGE_ADMIN_TOKEN -v hexatriage-data:/data hexatriage:local',
  },
};

export function getHeroCliPreset(mode: HeroCliMode): HeroCliPreset {
  return HERO_CLI_PRESETS[mode] ?? HERO_CLI_PRESETS.npx;
}

export const README_STATUS_SNIPPET = `# HexaTriage — inbox self-hosted para incidentes Sentry

> Estado da entrega: inbox Sentry self-hosted funcional, com assinatura validada, redação heurística, deduplicação, persistência JSONL e interface local protegida por token.

O receiver processa alertas Sentry event_alert. A CLI oferece verificadores heurísticos de arquitetura e dados sensíveis.

Diagnóstico de causa raiz, análise AST, modelos, sandbox, patches e Pull Requests ainda não estão implementados.`;
