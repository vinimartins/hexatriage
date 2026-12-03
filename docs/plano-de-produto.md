# Plano de produto: HexaTriage como ferramenta de PR para programadores e tech leads

**Objetivo:** transformar o HexaTriage em uma ferramenta que recebe um problema (alerta de erro ou chamado), entende a causa, propõe uma correção e abre um **Pull Request** que um humano revisa e decide. Não é um sistema que aplica mudanças sozinho.

**Usuários:** programadores que recebem o problema e tech leads que aprovam a mudança.

**Posição:** open source (Apache-2.0) com um serviço hospedado opcional. A revisão humana é obrigatória e não é negociável.

---

## 1. Estado atual (base de partida)

| Área | Situação | Observação |
| :--- | :--- | :--- |
| Inbox de incidentes Sentry | Funciona | Recebe alertas assinados (HMAC), deduplica e exibe em `/app`. Roda em Node ou Cloudflare Workers + D1 |
| Container | Validado | Corrigido o `session.ts` ausente; healthz, `/app` e rejeição de webhook sem assinatura verificados |
| Domínio de triagem | Implementado (sem uso real) | Máquina de estados N1 → N2 → N3 → PR, com LOOP e escalonamento após 3 falhas (`src/core/domain`) |
| Política de PR | Implementada | Exige RCA, Blast Radius, revisão humana e auto-merge desligado (espelha o `AGENTS.md`) |
| Conectores de chamados | Implementados | Cliente MCP genérico por stdio, conector de exemplo e `conector:check` |
| Diagnóstico com modelo de linguagem | **Não existe** | A porta `LanguageModelPort` está definida, sem adapter |
| Geração e teste de patch | **Não existe** | Sem sandbox, sem execução de testes do projeto alvo |
| Abertura de PR | **Não existe** | Sem adapter de GitHub |
| CLI de heurísticas | Funciona | Verificações textuais; não substituem análise por AST |
| Multiusuário, autenticação, cobrança | **Não existe** | Um token administrativo; sem contas nem limites por cliente |

**Conclusão:** a base de dados e de governança existe. Falta o núcleo que o produto promete: **diagnóstico, patch testado e PR**.

---

## 2. Princípios não negociáveis

1. **Humano decide.** Todo PR nasce como rascunho, com evidência, e só é mesclado por revisor humano. Nenhum caminho de auto-merge.
2. **Evidência antes de afirmação.** Um PR só é aberto se os testes, o lint e o typecheck do projeto alvo passaram no sandbox. Caso contrário, o caso vai para humano com o relatório de falha.
3. **Escopo limitado.** O Blast Radius (lista de arquivos alterados) é calculado e exibido. Mudanças fora do escopo declarado são recusadas.
4. **Conteúdo não confiável.** Alertas e chamados podem conter instruções maliciosas (prompt injection). Tudo é tratado como dado.
5. **Dados sensíveis não saem sem controle.** Antes de enviar qualquer texto a um modelo, passa pela redação de PII. Quem hospeda escolhe o provedor; a opção local (Ollama) é sempre disponível.
6. **Código do cliente fica no cliente.** No modo open source, o repositório nunca é enviado a terceiros sem decisão explícita do operador.
7. **Limites de custo e de tentativas.** Toda chamada a modelo e todo ciclo de correção têm teto. Esgotado o teto, o caso escala para humano.

---

## 3. Fases

Os prazos são estimativas de esforço, não compromissos. Cada fase termina num **gate**: só se avança quando o critério de aceite é atingido.

### Fase 0 — Fundação (semanas 1–2)

**Entregas**
- Fechar a base: Docker validado (feito), CI local documentado, `npm audit` limpo (feito).
- Autenticação do inbox: token administrativo com rotação documentada; limite de taxa no webhook e no login.
- Telemetria mínima: contagem de chamados recebidos, falhas de conector e tempo por etapa (sem conteúdo de chamado em log).
- Documentar o modelo de ameaças (ver seção 5).

**Gate 0:** inbox e conectores passam numa revisão de segurança interna; nenhum segredo em log; testes e build verdes.

### Fase 1 — Triagem confiável, sem geração de código (semanas 3–6)

**Objetivo:** o produto já é útil só para classificar e priorizar, sem IA gerando código.

**Entregas**
- Fila de chamados alimentada por conectores (`McpTicketSource`), com deduplicação e prioridade.
- Classificação de etapa ITIL com regras determinísticas e registro do motivo de cada decisão.
- Adapter de entrada para alertas Sentry já existente, unificado à fila de chamados.
- Painel de triagem: lista, filtros e status (em triagem, aguardando humano, escalado).
- Relatório de triagem em Markdown exportável, para o tech lead.

**Gate 1:** em um conjunto de 30 chamados reais (anonimizados) fornecidos por um time piloto, a classificação concorda com a do tech lead em pelo menos 80% dos casos.

### Fase 2 — Diagnóstico com modelo de linguagem (semanas 7–10)

**Objetivo:** produzir uma análise de causa raiz (RCA) estruturada, sem alterar código.

**Entregas**
- Adapter `LanguageModelPort` com dois provedores: local (Ollama) e BYOK (chave do operador).
- Redação de PII aplicada antes de qualquer chamada; teste de regressão com padrões conhecidos.
- Coleta de contexto: arquivos citados no stack trace e vizinhos imediatos, via clone local ou adapter de GitHub somente leitura.
- Saída estruturada: causa provável, evidências (arquivo e linha), confiança declarada e Blast Radius estimado.
- **Conjunto de avaliação** (evals): casos com causa conhecida, executados a cada mudança de prompt ou modelo.

**Gate 2:** no conjunto de avaliação, a causa correta aparece entre as três primeiras hipóteses em pelo menos 60% dos casos, e nenhum caso vaza dado de teste marcado como sensível.

### Fase 3 — Patch em sandbox (semanas 11–15)

**Objetivo:** gerar uma correção e prová-la com os testes do próprio projeto.

**Entregas**
- Worktree isolada por chamado, com branch dedicada e nenhuma escrita no checkout do usuário.
- Execução de lint, typecheck e testes do projeto alvo dentro da sandbox, com tempo e memória limitados.
- Laço de correção limitado por `MAX_TRIAGE_FAILURES` (já implementado no domínio).
- Teste de regressão obrigatório: o patch precisa incluir um teste que reproduz a falha e passa após a correção.
- Verificação de escopo: arquivos alterados precisam estar dentro do Blast Radius aprovado.
- Adapter de "clean code e DRY" como verificação adicional (reuso de helpers existentes, duplicação, camadas).

**Gate 3:** em um conjunto de 20 casos com teste de falha conhecido, pelo menos 50% geram patch que passa nos testes do projeto, sem arquivos fora do escopo.

### Fase 4 — Pull Request e revisão (semanas 16–19)

**Objetivo:** entregar o PR no fluxo que o time já usa.

**Entregas**
- Adapter de GitHub com permissões mínimas (GitHub App ou token de escopo restrito), criando branch e PR em **rascunho**.
- Corpo do PR gerado pela política: RCA, Blast Radius, evidência de testes, limitações conhecidas e aviso de revisão humana.
- Rótulos e vínculo com a Issue de origem.
- Coleta de feedback: aceito, editado ou rejeitado, com motivo. Esse feedback alimenta os evals.
- Métricas por PR: tempo até o rascunho, taxa de aceitação, tempo de revisão e custo por PR.

**Gate 4 (primeiro piloto real):** um time real usa o produto em pelo menos 20 chamados. Critérios: taxa de aceitação de rascunhos ≥ 30%, zero PRs mesclados sem revisão humana, zero vazamento de segredo.

### Fase 5 — Produto (a partir do mês 5)

**Objetivo:** tornar o produto utilizável por equipes que não instalam nada.

**Entregas**
- Serviço hospedado com contas, equipes, permissões por repositório e isolamento entre clientes.
- Limites de uso e medição de custo por cliente.
- Conectores prontos para os sistemas mais usados (Jira, Linear, Sentry, GitHub Issues), mantidos pela equipe.
- Documentação para adoção: guia do tech lead, guia do programador e política de uso de IA.
- Decisão de modelo comercial (ver seção 7).

**Gate 5:** operação com pelo menos três equipes externas por 30 dias, com métricas da fase 4 mantidas e incidentes de segurança tratados dentro do prazo interno.

---

## 4. Trilhas transversais

| Trilha | Responsabilidade | Entregas contínuas |
| :--- | :--- | :--- |
| Arquitetura | Manter o domínio puro e as portas | Revisão de dependências; `boundary-guard` sobre `src/core` em toda mudança |
| Segurança | Modelo de ameaças, redação de PII, sandbox | Teste de injeção em chamados; revisão de segredos; `npm audit` em toda mudança |
| IA e avaliação | Prompts, modelos, evals | Conjunto de avaliação versionado; comparação antes de trocar modelo |
| Integrações | Conectores e adapters | Conector de referência atualizado; `conector:check` em CI local |
| Experiência | CLI, painel, documentação | Testes da experiência com programadores e tech leads a cada fase |
| Operação | Telemetria, custo, suporte | Painel de métricas da fase 4; alerta de custo |

---

## 5. Modelo de ameaças (resumo para a Fase 0)

| Ameaça | Mitigação |
| :--- | :--- |
| Instrução maliciosa em chamado ou alerta | Conteúdo tratado como dado; saída do modelo validada por esquema; nenhuma ação executada a partir do texto |
| Vazamento de segredo ou dado pessoal ao modelo | Redação antes do envio; provedor local como opção padrão em ambientes sensíveis |
| Patch malicioso ou que remove testes | Verificação de escopo; bloqueio de alteração em arquivos de teste sem justificativa; revisão humana obrigatória |
| Execução de código do projeto alvo | Sandbox com limites de tempo, memória e rede; nenhum segredo do operador no ambiente da sandbox |
| Credencial de GitHub com escopo excessivo | GitHub App ou token de escopo mínimo, armazenado como segredo |
| Acesso não autorizado ao inbox | Autenticação, limite de taxa e rotação de token |

---

## 6. Riscos de produto e negócio

| Risco | Probabilidade | Impacto | Resposta |
| :--- | :--- | :--- | :--- |
| Desenvolvedores rejeitam PRs gerados por IA por desconfiança | Alta | Alto | Começar com diagnóstico (fase 2) antes de patch; mostrar evidência em cada PR; medir aceitação desde o piloto |
| Custo de modelo acima do esperado | Média | Médio | Teto por chamado; modelo local como padrão de testes; medição desde a fase 2 |
| Patches que passam em testes fracos e quebram produção | Média | Alto | Exigir teste de regressão; limitar escopo; manter revisão humana; medir falhas pós-merge |
| Adoção limitada por exigir configuração | Alta | Médio | Conectores de referência; `conector:check`; piloto assistido |
| Conflito com governança de times (ex.: proibição de GitHub Actions) | Média | Médio | Nenhuma dependência de CI externo; execução local ou no próprio ambiente do cliente |
| Dados pessoais em chamados (LGPD) | Média | Alto | Redação; retenção limitada; provedor escolhido pelo operador; registro de tratamento |
| Concorrência com assistentes de código que já abrem PR | Alta | Alto | Diferencial: triagem ITIL, governança, Blast Radius e evidência; open source e self-hosted |

---

## 7. Decisões que dependem de você

1. **Modelo de negócio:** open source com serviço hospedado pago, ou open source com suporte e conectores pagos? Afeta a fase 5.
2. **Provedor de modelo padrão:** local (custo zero, qualidade menor) ou BYOK (melhor qualidade, custo do operador)?
3. **Fonte de chamados prioritária:** Sentry, Jira, Linear, GitHub Issues? Define o primeiro conector mantido pela equipe.
4. **Escrita de volta em sistemas de origem:** permitir (com aprovação por sistema) ou manter somente leitura?
5. **Piloto:** qual time, com quantos chamados reais e sob qual regra de anonimização?
6. **Equipe:** quantas pessoas, com quais perfis (backend, segurança, IA, produto)? As fases assumem ao menos uma pessoa em segurança e uma em avaliação de IA.
7. **Limite de escopo do primeiro lançamento:** apenas Node/TypeScript, ou também Python e Java? Recomendo começar por uma linguagem.
8. **Auto-merge (decidido):** padrão desligado. O HexaTriage nunca liga o auto-merge nem abre PR com essa opção marcada. A liberação é decisão do administrador do repositório do cliente, no próprio GitHub, com as proteções de branch dele. Se o produto oferecer a opção, só com: aprovação humana registrada, checks verdes no SHA exato, apenas mudanças de baixo risco (documentação, lint, dependências sem alteração de código), nenhum arquivo de autenticação, pagamento ou dados pessoais, Blast Radius dentro do limite e log de auditoria. Termos de uso deixam explícito que o fornecedor não responde por mudanças mergeadas automaticamente.

---

## 8. Próximos 30 dias (ação imediata)

1. Decidir os itens 1, 2, 3 e 5 da seção 7.
2. Fase 0: autenticação com rotação de token, limite de taxa, telemetria mínima e modelo de ameaças revisado.
3. Preparar o conjunto de 30 chamados anonimizados para o gate 1 (com um tech lead do piloto).
4. Escolher o provedor de modelo para a fase 2 e medir custo de uma análise de referência.
5. Montar o primeiro conjunto de avaliação de RCA com 10 casos de causa conhecida.

---

## 9. Definição de sucesso do produto

Um programador recebe um alerta ou chamado e, em minutos, encontra um rascunho de PR com a causa provável, a evidência, o teste que reproduz o problema e a lista de arquivos afetados. O tech lead revisa, aceita ou rejeita com um motivo, e essa decisão melhora as próximas. Nenhuma mudança entra no código sem revisão humana.
