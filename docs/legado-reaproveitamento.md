# Avaliação do legado: o que foi reaproveitado

Este documento registra o que foi reaproveitado do código da landing page antiga para a nova direção do HexaTriage: uma ferramenta open source que auxilia a **triagem ITIL** de chamados e devolve um **Pull Request** com solução aplicando **DRY**, **Clean Code** e **Arquitetura Hexagonal**.

O código antigo completo está preservado na tag `legacy/landing-2026`, que aponta para o commit `af69157`.

## Diagnóstico geral

- O legado não tinha implementação de triagem ITIL. Os conceitos ITIL apareciam como texto de marketing e como dados fictícios.
- O valor real estava no modelo de etapas do pipeline, na visão de diff de PR e nos exemplos de transformação de código.
- Dados de demonstração (PRs de exemplo, telemetria com valores fixos, status simulado) não foram reaproveitados como fatos.

## O que foi reaproveitado

| Origem (tag `legacy/landing-2026`) | Destino atual | Como foi usado |
| :--- | :--- | :--- |
| `src/utils/pipelineLogic.ts` (`ITIL_STAGES`, `ItilTier`) | `src/core/domain/itilTriage.ts` | Etapas N1, N2, N3 e PR, com a nova máquina de transição (`transitionTriage`) e limite de falhas antes de escalar para humano |
| `src/utils/pipelineLogic.ts` (`CODE_TRANSFORMATIONS`) | `src/core/examples/codeTransformations.ts` | Pares antes/depois por nível, como fixtures e exemplos |
| `src/utils/prSimulatorLogic.ts` (`buildSplitDiffRows`, tipos de diff) | `src/core/domain/diffView.ts` | Montagem da visão lado a lado do diff, sem dependência de React |
| `src/utils/gitHooksLogic.ts` | `src/core/examples/gitHooksRules.ts` | Cenários "limpo" e "violação" de regras de arquitetura, como fixtures |
| `src/utils/pipelineLogic.ts` (glossário) | `src/utils/glossary.ts` | Glossário técnico dos tooltips da interface, que o app ativo continua usando |

Novos, sem equivalente no legado:

- `src/core/ports/triagePorts.ts`: contratos de ticket, repositório, pull request e modelo de linguagem.
- `src/core/domain/pullRequestPolicy.ts`: política que espelha a seção 4 do `AGENTS.md` (RCA, Blast Radius, revisão humana e auto-merge desligado).

## O que foi removido da branch principal

Componentes da landing antiga (`HeroSection`, `PricingSection`, `Navbar`, entre outros), utilitários de demonstração sem uso (`roiLogic`, `openCoreDashboardLogic`, `pipelineStatusLogic`, `githubStarsLogic`, `leadSubmission`, `heroCliLogic`), dependências sem uso e variáveis `VITE_*` da landing. Tudo está disponível na tag `legacy/landing-2026`.

## Riscos a considerar

- **Dados fictícios:** `PR_DIFF_FILES`, `PR_CHECKS`, `BASE_TELEMETRY_BY_WINDOW` e `PLAN_OPTIONS` não representam resultados reais. Não devem ir para a inbox nem para a documentação como fatos.
- **Conteúdo comercial:** preços, ROI e comparativos são de uma oferta antiga e precisam ser recalibrados antes de qualquer publicação.
- **Descrições de etapas:** os textos de `ITIL_STAGES` ainda têm tom de marketing e devem ser revisados ao implementar os adapters.

## Próximos passos

1. Implementar adapters das portas em `src/adapters/` (conector de tickets, GitHub para leitura e PR, modelo de linguagem).
2. Ligar `transitionTriage` e `evaluatePullRequestEvidence` ao fluxo real de geração de PR.
3. Decidir, junto ao time, quais exemplos de `src/core/examples/` entram na documentação pública.
