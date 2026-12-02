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
    runtimeNote: 'CLI local modular · Apache-2.0',
    command: 'npx tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/',
  },
  docker: {
    mode: 'docker',
    label: 'docker run',
    runtimeNote: 'Self-Hosted · BYOK ou Ollama local',
    command: 'docker run --rm -v $(pwd):/repo ghcr.io/hexaflow-ops/core:latest check /repo',
  },
};

export function getHeroCliPreset(mode: HeroCliMode): HeroCliPreset {
  return HERO_CLI_PRESETS[mode] ?? HERO_CLI_PRESETS.npx;
}

export const README_MANIFESTO_SNIPPET = `# Engenharia que se auto-repara em produção.

Sistemas modernos geram telemetria rica quando falham, mas a investigação e a correção continuam 100% manuais.

Este projeto é um motor **open-source de triagem autônoma e auto-reparo**. Ele escuta eventos da sua stack de observabilidade, cruza o stack trace com a estrutura real do seu código (AST) e entrega um **Pull Request diagnosticado e testado** — pronto para o code review.

### Por que Open-Source?
Seu código-fonte e seus logs de produção são os ativos mais sensíveis da empresa.
- **Rode 100% na sua infraestrutura** usando modelos locais (Ollama) ou suas próprias chaves de API (BYOK).
- **Zero lock-in:** Arquitetura extensível baseada em conectores abertos.
- **Pronto para escalar:** Comece com um único worker no seu monolito e evolua para múltiplos microsserviços na nuvem.`;
