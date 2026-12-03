# Avaliação do legado: o que reaproveitar

Este documento avalia o código da landing page antiga (componentes e utilitários sem uso a partir da inbox atual) para a nova direção do HexaTriage: uma ferramenta open source que auxilia a **triagem ITIL** de chamados e devolve um **Pull Request** com solução aplicando **DRY**, **Clean Code** e **Arquitetura Hexagonal**.

Nenhum arquivo foi removido. O legado continua no repositório até que cada item seja decidido.

## Diagnóstico geral

- O legado não tem implementação de triagem ITIL. Os conceitos ITIL aparecem como **texto de marketing** (FAQ, descrições de etapas) e como **dados fictícios** (PRs de exemplo, telemetria com valores fixos).
- O valor real está em três lugares: o modelo de etapas do pipeline (`pipelineLogic.ts`), a visualização de PR (`prSimulatorLogic.ts`) e os exemplos de transformação de código (`CODE_TRANSFORMATIONS`).
- Os dados de demonstração não devem ser reaproveitados como fatos. O próprio README já diz que as telas de pipeline são demonstrações estáticas.

## Reaproveitamento alto

| Arquivo | O que tem | Uso na nova direção |
| :--- | :--- | :--- |
| `src/utils/pipelineLogic.ts` (`ITIL_STAGES`, `ItilTier`) | Etapas N1 Triagem, N2 RCA & DRY, N3 Sandbox e PR, com entrada, saída e guardrail por etapa | Base do modelo de domínio do fluxo de triagem. Deve migrar para `src/core/domain/` com portas explícitas |
| `src/utils/pipelineLogic.ts` (`CODE_TRANSFORMATIONS`) | Pares antes/depois por nível (N1, N2, N3) | Fixtures de teste para o gerador de patch e exemplos de DRY e Clean Code |
| `src/utils/pipelineLogic.ts` (`validateDiagnosticForm`) | Validação pura de formulário | Validação de entrada de chamado, se houver formulário de intake |
| `src/utils/prSimulatorLogic.ts` (`buildSplitDiffRows`, `PrDiffLine`, `PrSplitRow`) | Construção de diff em visão dividida e unificada | Renderização do PR gerado. Os tipos são reutilizáveis; os dados `PR_DIFF_FILES` e `PR_CHECKS` são fictícios |
| `src/components/PipelineWorkflowSection.tsx`, `PipelineSimulator.tsx` | Visualização de etapas e logs do pipeline | Inspiração para a tela de acompanhamento de triagem. Reescrever sobre o modelo real |
| `src/utils/gitHooksLogic.ts` | Cenários "limpo" e "violação" com regras e resumo de resultados | Casos de teste para as regras de arquitetura (boundary guard) e DRY |
| `src/components/Toast.tsx` | Componente de notificação genérico | UI reutilizável na inbox |
| `src/components/RevealSection.tsx` | Animação de revelação ao rolar | Baixa prioridade, mas genérico |

## Reaproveitamento médio (com adaptação)

| Arquivo | O que tem | Observação |
| :--- | :--- | :--- |
| `src/utils/githubStarsLogic.ts` | Normalização de slug `owner/repo`, URLs da API, parse de payload | Útil para um conector de repositório GitHub. Remover o vínculo com a landing |
| `src/utils/leadSubmission.ts` | `buildDiagnosticPayload`, `formatDiagnosticBriefingText` | Formatação de briefing é reaproveitável. Envio por e-mail e WhatsApp é comercial e não entra no open source |
| `src/utils/heroCliLogic.ts` | Snippets de execução via `npx` e `docker` | Pode alimentar a documentação gerada. Os textos são da landing |
| `src/utils/roiLogic.ts` | Cálculo puro de projeção de horas e custo | Pode virar métrica de horas economizadas na triagem. Os valores são comerciais e precisam ser recalibrados |
| `src/components/DiagnosticFormSection.tsx` | Formulário de diagnóstico | Só vale se virar formulário de intake. Hoje está ligado a leads comerciais |

## Baixo valor: arquivar ou descartar

| Arquivo | Motivo |
| :--- | :--- |
| `HeroSection`, `ProblemSection`, `ValuePillarsSection`, `ComparisonSection`, `PricingSection`, `FaqSection`, `Footer`, `Navbar`, `ScrollProgressBar` | Copy e layout da landing antiga. O conteúdo ITIL pode ser reescrito a partir do modelo novo |
| `CasepilotoSection`, `OpenSourceWorkbenchSection` (869 linhas), `CodeTransformationSection` | Casos e textos de marketing. `CodeTransformationSection` depende de `CODE_TRANSFORMATIONS`, que deve ser preservado |
| `OpenCoreSection`, `OpenCoreDashboard`, `openCoreDashboardLogic.ts` | Telemetria com valores fixos (`BASE_TELEMETRY_BY_WINDOW`). Não há dados reais; não reaproveitar como métrica |
| `GitHubStarsWidget`, `GitHooksStatus`, `PipelineStatusSection`, `pipelineStatusLogic.ts` | Status simulado de canais e checks. Dados fictícios |
| `ComparisonSection` e `COMPARISON_ROWS` | Comparativo comercial com concorrentes |

## Riscos a considerar antes de reaproveitar

- **Dados fictícios:** `PR_DIFF_FILES`, `PR_CHECKS`, `CORE_OPEN_SOURCE_REPO`, `BASE_TELEMETRY_BY_WINDOW` e `PLAN_OPTIONS` não representam resultados reais. Não devem ir para a inbox nem para a documentação como fatos.
- **Conteúdo comercial:** planos, preços, ROI e comparativos são de uma oferta antiga. Recalibrar antes de publicar.
- **Acoplamento com React:** a lógica está em `src/utils/` e é pura, o que facilita o reaproveitamento. Os componentes não devem ser migrados como estão.

## Sugestão de encaminhamento

1. Migrar `ITIL_STAGES`, `ItilTier`, `CODE_TRANSFORMATIONS` e `validateDiagnosticForm` para `src/core/domain/`, criando as portas em `src/core/ports/`. Isso também cria a pasta que o `AGENTS.md` já descreve e que hoje não existe.
2. Usar `buildSplitDiffRows` e os tipos de diff na visualização do PR gerado.
3. Usar `gitHooksLogic` e `CODE_TRANSFORMATIONS` como casos de teste das regras DRY e de arquitetura.
4. Arquivar a landing antiga em uma branch ou tag (por exemplo `legacy/landing-2026`) antes de remover qualquer arquivo. Isso mantém o conteúdo acessível sem poluir o código principal.
5. Decidir em conjunto o que sai, item por item, antes de qualquer remoção.
