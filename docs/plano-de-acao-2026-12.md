# Plano de ação — HexaTriage (dezembro/2026)

**Versão:** 1.0 · **Data:** 2026-12-07
**Responsável:** operador do repositório (`vinimartins/hexatriage`)
**Documento de referência de produto:** `docs/plano-de-produto.md`
**Status de gates:** `docs/status-do-plano.md`

---

## 0. Resumo executivo

O HexaTriage já tem duas metades prontas que ainda não estavam na mesma linha:

- **Inbox Sentry** funcional em produção (HMAC, redação, deduplicação, D1, Access).
- **Núcleo de triagem** pronto em `origin/main`: domínio ITIL, portas/adapters, LLM (Ollama/BYOK), GitHub, sandbox Docker, evals e CI — 184/185 testes verdes.

O que falta é: consolidar a linha canônica, externalizar a configuração de deploy, fechar as lacunas de segurança e validar os gates com dados reais. Este plano executa isso em fases com critérios de aceite verificáveis.

**Regra de ouro:** nenhum PR gerado pelo produto é mesclado automaticamente. `autoMerge` permanece `false` no domínio e nos PRs abertos pelo HexaTriage.

---

## 1. Diagnóstico de partida

| Item | Estado em 2026-12-07 |
| :--- | :--- |
| `origin/main` | Projeto completo de triagem; 184/185 testes, lint e build verdes; `wrangler.toml` com placeholders |
| `main` local antiga (`af69157`) | Apenas inbox; era a versão deployada; IDs reais de D1/Access; histórico divergente |
| `ci/auto-merge-e-deploy` (`827c992`) | CI, auto-merge e deploy por cron; PR #2 em rascunho |
| Produção | `https://hexatriage.vinimanara.workers.dev` — health 200, `/app` protegido por Cloudflare Access, 4 incidentes no D1 |
| GitHub Actions | Sem secrets/vars configurados; deploy por cron inoperante |
| Ollama local | Disponível, com `qwen2.5-coder` |
| Docker | Disponível (29.1.3) |
| Gate 2 sintético | Reconfirmado em 2026-12-07 na linha canônica: 7/10 (70%) com `qwen2.5-coder`; ainda não validado com dados reais |

**Riscos imediatos:** deployar a linha errada, perder a configuração real de produção, manter o CI de deploy quebrado por falta de credenciais.

---

## 2. Objetivo e princípios

**Objetivo do produto:** receber um alerta/chamado, diagnosticar a causa com evidência, gerar um patch testado em sandbox e abrir um **PR em rascunho** para revisão humana.

Princípios não negociáveis:

1. Humano decide; todo PR nasce como rascunho.
2. Evidência antes de afirmação: sem testes verdes no sandbox, não há PR.
3. Escopo declarado: Blast Radius calculado e aplicado.
4. Conteúdo de chamado é dado, nunca instrução.
5. PII redigida antes de qualquer envio a modelo.
6. Código do cliente fica no cliente, salvo decisão explícita.
7. Teto de custo, tentativas e tempo por chamado.

---

## 3. Fases e gates

### Fase 0 — Saneamento de repositório e deploy · P0 · 2–3 dias

| # | Tarefa | Aceite |
| :-- | :--- | :--- |
| 0.1 | Preservar `main` antiga | Branch `backup/local-main-inbox-2026-12-07` e tag `backup/producao-inbox-2026-12-07` criadas |
| 0.2 | Adotar `origin/main` como canônica | `main` local em `788f279`; worktree limpo |
| 0.3 | Integrar PR #2 (CI/deploy) | Workflows na `main`; check `verify` verde |
| 0.4 | Externalizar configuração | `wrangler.toml` com placeholders; `scripts/render-wrangler.mjs` gera `wrangler.generated.toml` a partir de `D1_DATABASE_ID`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` |
| 0.5 | Configurar GitHub | Vars de D1/Access criadas; secrets da Cloudflare pendentes do titular |
| 0.6 | Migrations | `wrangler d1 migrations apply`; backup do D1 antes |
| 0.7 | Deploy e smoke test | `healthz` 200; `/app` 302 para Access; `/api/incidents` 401; webhook sem assinatura 401 |
| 0.8 | Proteção do repositório | Ruleset com `verify` + 1 aprovação; secret scanning/push protection; Dependabot |

**Gate 0:** produção de pé na linha canônica, deploy reproduzível, nenhum segredo no repositório, `npm run verify` verde.

### Fase 1 — Fundação e segurança · 1–2 semanas

| # | Tarefa | Aceite |
| :-- | :--- | :--- |
| 1.1 | Rate limiting no Worker (lacuna L1) | `/api/login` e `/webhooks/sentry` com limite efetivo; WAF ou contador D1/KV/Durable Object |
| 1.2 | IP atrás de proxy (L2) | `X-Forwarded-For` aceito apenas do proxy confiável |
| 1.3 | Rotação de segredos | Token admin, segredo Sentry e chave-mestra rotacionados e documentados |
| 1.4 | Cofre de chaves | Migration incluindo `deepseek` no `CHECK` de provedores |
| 1.5 | Backup/retenção D1 | Export periódico; TTL de incidentes (30–90 dias) |
| 1.6 | Observabilidade | Logs estruturados sem conteúdo; métricas de recebidos/aceitos/duplicados/rejeitados, latência e custo |
| 1.7 | Revisão de segurança | Modelo de ameaças atualizado; `npm audit`; revisão externa ao desenvolvimento |

**Gate 1 (G0):** rate limit ativo no Worker, nenhum segredo em log, build/testes verdes, revisão de segurança aprovada.

### Fase 2 — Triagem confiável · 3–6 semanas

| # | Tarefa | Aceite |
| :-- | :--- | :--- |
| 2.1 | Persistência de chamados | Tabelas `tickets`, `triage_runs`, `triage_decisions` |
| 2.2 | Fila real | `McpTicketSource` + `processarFila` ligados ao runtime |
| 2.3 | Classificação determinística | Prioridade, tipo e motivo registrados |
| 2.4 | Unificar Sentry | Incidente Sentry vira chamado na mesma fila |
| 2.5 | Painel real | Telas de pipeline com dados reais; demonstrações rotuladas |
| 2.6 | Relatório Markdown | Exportável para o tech lead |
| 2.7 | Piloto G1 | 30 chamados reais anonimizados + gabarito |

**Gate 2 (G1):** ≥ 80% de concordância com o tech lead em 30 chamados.

### Fase 3 — Diagnóstico real · 7–10 semanas

| # | Tarefa | Aceite |
| :-- | :--- | :--- |
| 3.1 | Provedor padrão | Ollama local (`qwen2.5-coder`); BYOK opcional |
| 3.2 | Contexto | Stack frames + vizinhos; adapter GitHub somente leitura; limites |
| 3.3 | Saída validada | Causa, evidências, confiança e Blast Radius em schema rígido |
| 3.4 | Evals | 10 sintéticos + 30 reais; prompts versionados |
| 3.5 | Prompt injection | Casos maliciosos; conteúdo delimitado; nenhuma ação a partir do texto |
| 3.6 | Custos | Teto de tokens, tempo e tentativas; cache; custo por chamado |

**Gate 3 (G2):** causa correta entre as 3 primeiras hipóteses em ≥ 60% dos casos reais e zero vazamento de dado sensível.

### Fase 4 — Patch em sandbox · 11–15 semanas

| # | Tarefa | Aceite |
| :-- | :--- | :--- |
| 4.1 | Endurecer Docker | `--network none`, `--read-only`, `--tmpfs /tmp`, `--cap-drop ALL`, `no-new-privileges`, `--pids-limit`, `--memory`, `--cpus`, `--user`, timeout, sem segredos, imagem pinada |
| 4.2 | Isolamento por chamado | Worktree/branch dedicada; nenhuma escrita no checkout do usuário |
| 4.3 | Testes do projeto alvo | Lint, typecheck e testes; cache de dependências |
| 4.4 | Teste de regressão | Reproduz a falha e passa depois; bloquear remoção de testes |
| 4.5 | Blast Radius | Alterações fora do escopo rejeitadas |
| 4.6 | DRY/clean code | `boundary-guard` + `dry-audit`; limite de diff |
| 4.7 | Loop limitado | `MAX_TRIAGE_FAILURES`; esgotou → humano |
| 4.8 | Conjunto G3 | 20 casos com falha conhecida |

**Gate 4 (G3):** ≥ 50% dos casos geram patch que passa nos testes, sem arquivo fora do escopo.

### Fase 5 — PR e piloto real · 16–19 semanas

| # | Tarefa | Aceite |
| :-- | :--- | :--- |
| 5.1 | GitHub App | `metadata: read`, `contents: write`, `pull_requests: write`; sem admin/actions |
| 5.2 | PR em rascunho | RCA, Blast Radius, testes, limitações e aviso de revisão humana |
| 5.3 | Feedback | Aceito/editado/rejeitado + motivo; alimenta evals |
| 5.4 | Métricas | Tempo até rascunho, aceitação, tempo de revisão, custo, falhas pós-merge |
| 5.5 | Piloto G4 | 20 chamados reais |

**Gate 5 (G4):** aceitação ≥ 30%, zero merge sem revisão humana, zero vazamento de segredo.

### Fase 6 — Produto · mês 5+

Multitenancy, RBAC, cotas, cobrança, serviço hospedado, conectores mantidos (Jira, Linear, GitHub Issues, Sentry), documentação de adoção, SLO e suporte.

**Gate 6 (G5):** 3 equipes externas por 30 dias.

---

## 4. Trilhas transversais

| Trilha | Entregas contínuas |
| :--- | :--- |
| Arquitetura | `boundary-guard` sobre `src/core`; domínio sem framework; contratos em `src/core/ports` |
| Segurança | Modelo de ameaças por fase; redação; sandbox; secret scanning; rotação |
| IA/evals | Conjunto versionado; comparação antes de trocar modelo; custo/latência |
| Integrações | `conector:check` em CI; conector de referência atualizado |
| Observabilidade | Logs sem conteúdo; métricas por etapa; alertas de erro/custo |
| Documentação | README sem prometer o que não existe; status dos gates atualizado |

**Definition of Done:** testes + lint + build; migration reversível; docs e modelo de ameaças atualizados; nenhum segredo; rollback descrito.

---

## 5. Cronograma

| Semanas | Fase | Marco |
| :--- | :--- | :--- |
| 1 | 0 | Repo unificado, deploy via CI, produção validada |
| 2–3 | 1 | Segurança/fundação fechadas (G0) |
| 4–7 | 2 | Triagem real + 30 chamados (G1: 80%) |
| 8–11 | 3 | Diagnóstico real (G2: 60% top-3) |
| 12–16 | 4 | Sandbox + patches (G3: 50%) |
| 17–20 | 5 | GitHub App + piloto (G4: 30%) |
| 21+ | 6 | Produto hospedado (G5) |

Premissa: 1 desenvolvedor em tempo integral + apoio parcial de segurança e IA.

---

## 6. Riscos e mitigação

| Risco | Prob. | Impacto | Resposta |
| :--- | :--- | :--- | :--- |
| Deployar a linha errada / perder produção | Alta | Alto | Backup, tag e deploy só via CI |
| PRs de IA rejeitados por desconfiança | Alta | Alto | Diagnóstico antes de patch; evidência visível; medir aceitação |
| Patch passa em teste fraco e quebra produção | Média | Alto | Teste de regressão, Blast Radius, revisão humana, métrica pós-merge |
| Vazamento de PII ao modelo | Média | Alto | Redação obrigatória; Ollama como padrão; provedor escolhido pelo operador |
| Prompt injection no chamado | Alta | Médio | Conteúdo como dado; schema rígido; nenhuma execução |
| Custo de modelo acima do previsto | Média | Médio | Teto por chamado; modelo local; medição |
| Limites do plano gratuito Cloudflare | Média | Médio | Medir volume; alerta de cota; plano pago quando necessário |
| Dependência de uma só pessoa | Alta | Alto | Runbooks, CI/CD, revisão externa |

---

## 7. Decisões pendentes

1. Provedor padrão: Ollama local ou BYOK?
2. Piloto: time, volume de chamados e regra de anonimização.
3. GitHub App: criação e instalação pelo titular da conta.
4. Escopo inicial: TypeScript/Node apenas?
5. Modelo de negócio: open source + hospedado, ou open source + suporte/conectores?
6. Retenção de dados: 30, 60 ou 90 dias?
7. Limpeza do histórico do git para identificadores antigos: necessária?

---

## 8. Primeiros 7 dias

1. Backup e unificação das branches.
2. Merge do PR #2 (CI/deploy).
3. `scripts/render-wrangler.mjs` + `wrangler.generated.toml` fora do versionamento.
4. Vars do GitHub (D1/Access) e secrets da Cloudflare.
5. Backup do D1 e migrations `0001`–`0003`.
6. Deploy e smoke test de produção.
7. Abertura das issues da Fase 1.

---

## 9. Registro de execução

| Data | Etapa | Resultado |
| :--- | :--- | :--- |
| 2026-12-07 | Backup da `main` antiga | Branch e tag de backup criadas |
| 2026-12-07 | Adoção de `origin/main` | `main` local em `788f279` |
| 2026-12-07 | Plano salvo | `docs/plano-de-acao-2026-12.md` |
| 2026-12-07 | Configuração externalizada | `scripts/render-wrangler.mjs` + scripts npm |
| 2026-12-07 | Cofre DeepSeek | Migration `0003` adicionada |
| 2026-12-07 | Vars do GitHub | `D1_DATABASE_ID`, `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD` cadastrados |
| 2026-12-07 | Backup do D1 | `backup/hexatriage-backup.sql` com os 4 incidentes preservados |
| 2026-12-07 | Migrations remotas | `0001`, `0002` e `0003` aplicadas no D1 |
| 2026-12-07 | Deploy da linha canônica | Worker `d7192aa8-e580-430c-9f7a-97ec60430121` publicado |
| 2026-12-07 | Smoke test de produção | `healthz` 200; `/app` 302 para Access; API e webhook sem credencial 401; 4 incidentes no D1 |
| 2026-12-07 | Fase 1.1 — rate limit no Worker | Contador no D1, 10 falhas/15 min por rota+IP; migration `0004`; testes unitários e integração local com `wrangler dev` |
| 2026-12-07 | Deploy do rate limit | Worker `b34dc477-c104-4cd6-b50b-040040ffbef7`; 1 falha real registrada no D1 e bucket de teste removido |
| 2026-12-07 | Fase 1.5 — limpeza periódica | Contadores com mais de 24 h são removidos no healthcheck; a conta já usa os 5 cron triggers do plano gratuito. Incidentes não são tocados |
| 2026-12-07 | Deploy final da Fase 1 | Worker `fe298d72-425f-4217-9bdc-89699bdb57be`; cron recusado pelo limite da conta e substituído pelo healthcheck |
| 2026-12-07 | Limpeza validada em produção | Bucket antigo removido no healthcheck; bucket recente preservado; teste limpo |
| 2026-12-07 | Gate 2 sintético na linha canônica | 7/10 (70%) com `ollama/qwen2.5-coder`; resultado em `evals/resultados/` (fora do git) |
| 2026-12-07 | Fase 1.2 — IP atrás de proxy | `TRUSTED_PROXIES` no servidor Node; `X-Forwarded-For` só de socket confiável; cabeçalho inválido volta ao socket; Worker usa `CF-Connecting-IP` |
| 2026-12-07 | Fase 1.6 — observabilidade | Logs JSON sem conteúdo e `/api/metrics` autenticado com recebidos, aceitos, duplicados, rejeitados, rate limit, erros e latência |
| 2026-12-07 | Fase 4.1 — sandbox | Imagem fixada por digest, `--read-only`, `--cpus 1`; demais limites já existentes |
| 2026-12-07 | Fase 3.5 — prompt injection | Testes garantem que chamado e arquivo não fecham os blocos de dado |
| 2026-12-07 | Deploy de proxy/observabilidade | Worker `9c809cb3-956a-4f1b-81f6-21dc0e07aa47`; `/api/metrics` 401 sem auth; log JSON `webhook_rejected` confirmado no `wrangler tail`; bucket de teste limpo |
| 2026-12-07 | Dependabot | `actions/checkout` v7 e `framer-motion` 15 integrados; `@types/node` 26 e `lucide-react` 1.x recusados com justificativa; `actions/setup-node` v7 bloqueado por falta do escopo `workflow` no token do `gh` |
| 2026-12-07 | Fase 2.2/3.1 — fila real | `cli/processar-fila.ts` + `npm run processar-fila`; provedores expõem `complete()` para o patch; padrão `planejar`, `executar` exige `--confirmar`; config validada antes de qualquer conexão |
| 2026-12-07 | Fase 3.6 — custo por execução | Teto configurável de tempo, tokens de saída, chamadas e tokens totais; log `model_usage` sem prompt nem dado do chamado; custo estimado só quando o operador informa o preço |
| 2026-12-07 | Fase 4.4 — integridade dos testes | Patch que esvazia teste, usa `.only` ou reduz declarações escala antes da sandbox |
| 2026-12-07 | Fase 4.1 — segredos na cópia | `.npmrc`, `.netrc`, `.git-credentials`, `.pypirc`, `.yarnrc.yml`, `id_rsa`, `id_ed25519`, `.jks` e `.keystore` também ficam fora do workspace |
| 2026-12-07 | Fase 5.1 — endurecimento do GitHub | Caminhos com `..`, barra inicial ou segmento vazio e refs com `~^:?*[\`, `..` ou `.lock` são recusados antes da rede; arquivo acima de 1 MB é recusado |
| 2026-12-07 | Fase 2.4 — Sentry na mesma fila | `npm run fila:do-sentry` converte o spool JSONL em fila; `tickets.tipo: "sentry-jsonl"` lê o mesmo spool no pipeline, com candidatos derivados dos stack frames e sem inventar arquivo |
| 2026-12-07 | Fase 5.2 — corpo do PR | Rascunho passa a listar limitações e checklist de revisão, além de RCA, Blast Radius, sandbox e aviso de revisão humana |
| 2026-12-07 | Fase 4.3 — verificações múltiplas | `sandbox.commands` roda lint, typecheck e testes em ordem, com tempo limite geral ou por comando; a primeira falha interrompe as seguintes e o resumo nomeia qual falhou |
| — | Deploy via CI | Bloqueado até `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` serem cadastrados pelo titular |
| — | `actions/setup-node` v7 | Bloqueado: o token do `gh` não tem escopo `workflow` para mesclar mudanças em `.github/workflows` |
| 2026-12-07 | Fase 0.8 — higiene do repositório | Secret scanning e push protection já ativos; Dependabot semanal e security updates habilitados |
| — | Rotação de segredos | Bloqueada: exige acesso do titular aos segredos de produção |
| — | Piloto real (G1–G4) | Bloqueado: faltam 30 chamados anonimizados, tech lead e GitHub App |
