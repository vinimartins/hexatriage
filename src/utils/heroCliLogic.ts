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
    runtimeNote: 'Imagem local dos módulos CLI · build antes do uso',
    command:
      'docker build -f docker/Dockerfile -t hexaflow-cli:local . && docker run --rm -v "$PWD":/repo -w /repo hexaflow-cli:local check --only=boundary-guard,dry-audit src/',
  },
};

export function getHeroCliPreset(mode: HeroCliMode): HeroCliPreset {
  return HERO_CLI_PRESETS[mode] ?? HERO_CLI_PRESETS.npx;
}

export const README_STATUS_SNIPPET = `# HexaFlow — verificadores locais de arquitetura e dados

> Estado da entrega: este repositório contém verificadores CLI locais experimentais e um receiver Sentry event_alert. Análise AST, integração de modelos, sandbox de correção e criação de Pull Requests ainda não estão implementados.

HexaFlow é um projeto open-source em desenvolvimento para ferramentas de engenharia. A CLI executa verificações heurísticas sobre arquivos locais, mascara alguns formatos conhecidos e formata relatórios com dados fornecidos pelo usuário. O receiver valida a assinatura do corpo Sentry bruto, normaliza campos selecionados e persiste JSONL local.

O receiver não diagnostica incidentes nem aciona código, modelos, sandbox ou Pull Requests. Os comandos CLI não chamam modelos nem enviam os arquivos analisados a um serviço HexaFlow.`;
