# Status do plano de produto

Atualizado a partir do commit de Fase 0 e Fase 1. Referência: `docs/plano-de-produto.md`.

## Premissas adotadas (decisões da seção 7 ainda não confirmadas)

Adotei os padrões abaixo para avançar sem bloquear o trabalho. Cada um pode ser trocado; a troca tem efeito nas fases indicadas.

| Decisão | Premissa adotada | Efeito se mudar |
| :--- | :--- | :--- |
| 1. Modelo de negócio | Open source (Apache-2.0); serviço hospedado como opção futura | Fase 5 |
| 2. Provedor de modelo | Anthropic ou OpenAI via BYOK, por escolha do usuário; Ollama local como opção para dados sensíveis | Fase 2 |
| 3. Fonte de chamados | Conectores MCP genéricos; nenhum sistema específico no código | Fase 1 e 5 |
| 4. Escrita de volta | Somente leitura | Fase 4 |
| 5. Piloto | Não definido: aguardando time e chamados reais | Gate 1 e Gate 4 |
| 6. Equipe | Não definida | Ritmo de todas as fases |
| 7. Linguagem inicial | TypeScript/Node.js | Fases 2 e 3 |
| 8. Auto-merge | Desligado por padrão; liberação só pelo cliente, com condições mínimas | Fase 4 e termos de uso |

## Estado dos gates

| Gate | Critério | Estado |
| :--- | :--- | :--- |
| **G0** Fundação | Revisão de segurança interna; nenhum segredo em log; build e testes verdes | **Parcial.** Feito: limite de falhas no login e no webhook no servidor Node e no Worker (D1), modelo de ameaças documentado, container validado, `npm audit` limpo. Pendente: revisão de segurança por pessoa de fora do desenvolvimento |
| **G1** Triagem confiável | 80% de concordância com o tech lead em 30 chamados reais | **Não atingido.** Falta: o conjunto de 30 chamados anonimizados e a avaliação do tech lead. A classificação atual é determinística e propositalmente simples: no exemplo, o chamado "totais duplicados" ficou como P3 e tipo indefinido, o que mostra a lacuna que o gate precisa medir |
| **G2** Diagnóstico | Causa correta entre as três primeiras hipóteses em 60% dos casos | **Não validado (real).** Histórico: 7/10 (70%) com `qwen2.5-coder` na rubrica sintética top-1 anterior. Falta o mesmo teste com casos reais e causa confirmada pelo time |
| **G3** Patch em sandbox | 50% dos patches passam nos testes do projeto, sem arquivo fora do escopo | **Não iniciado.** Bloqueado por G2 e pela sandbox |
| **G4** Piloto real | 20 chamados com aceitação de rascunho ≥ 30%, zero merge sem revisão, zero vazamento | **Não iniciado.** Bloqueado por G3 e por GitHub App |
| **G5** Produto | Três equipes externas por 30 dias | **Não iniciado** |

## O que foi entregue nesta etapa

- **Fase 0**
  - Linha canônica unificada em `origin/main`; `main` antiga preservada em branch/tag de backup.
  - Configuração de D1/Access externalizada (`scripts/render-wrangler.mjs`); deploy reproducible com `npm run deploy`.
  - Backup do D1 e migrations `0001`–`0004` aplicadas; produção migrada sem perda dos 4 incidentes.
  - Limite de falhas por IP: 10 falhas em 15 minutos, resposta 429 com `Retry-After`, para login e para assinatura inválida do webhook (`src/engine/rateLimiter.ts`).
  - Modelo de ameaças com controles, estado de cada um e lacunas declaradas (`docs/modelo-de-ameacas.md`).
  - Container corrigido e validado.
- **Fase 1 (parcial)**
  - Rate limit de login e webhook no Worker com contador no D1 e limpeza no healthcheck (lacuna L1 resolvida; a conta já usa os 5 cron triggers do plano gratuito).
  - `X-Forwarded-For` aceito apenas de proxies listados em `TRUSTED_PROXIES`; cabeçalho de origem não confiável é ignorado (lacuna L2 resolvida).
  - Logs estruturados sem conteúdo e endpoint `/api/metrics` protegido por autenticação (recebidos, aceitos, duplicados, rejeitados, rate limit, erros e latência).
  - Classificação determinística com prioridade, tipo e motivos explícitos (`src/core/domain/triageClassification.ts`).
  - Relatório Markdown ordenado por prioridade (`src/core/domain/triageReport.ts`).
  - CLI `npm run triagem -- <config.json>`, que lista, classifica e gera o relatório a partir de um conector.
- **Fase 4 (parcial, só o que não depende de dados reais)**
  - Sandbox com imagem fixada por digest, `--read-only`, `--cpus 1`, sem rede, sem capacidades, `no-new-privileges`, limites de memória/processos, `/tmp` em tmpfs e cópia descartável que exclui `.env*`, `.npmrc`, `.netrc`, `.git-credentials`, chaves e certificados.
  - Várias verificações por execução (`lint`, `typecheck`, `testes` etc.), em ordem, com tempo limite geral ou por comando; a primeira falha interrompe as seguintes.
  - Guarda de integridade dos testes: patch que esvazia arquivo de teste, usa `.only` ou reduz a quantidade de declarações escala para humano antes da sandbox.
  - Testes de prompt injection para chamado e conteúdo de arquivo (delimitadores não podem ser fechados pelo dado).
- **Premissa de segurança**
  - Auto-merge registrado como decisão na seção 7 do plano.

## O que não foi feito e por quê

- **Fase 2 (diagnóstico com modelo de linguagem):** parcial. O Ollama local e o conjunto sintético permitiram medir 7/10 (70%) na rubrica sintética histórica, não no G2 real. Falta o conjunto de 30 chamados reais anonimizados com causa confirmada pelo time; sem isso o gate não vale para uso real.
- **Fase 3 (patch em sandbox):** implementada na CLI, mas ainda não validada com caso real. Depende de um diagnóstico confiável; sem G2 fechado, o patch é apenas uma hipótese revisável.
- **Fase 4 (PR):** exige uma GitHub App ou token com escopo mínimo, criado pelo titular da conta. Não crio credenciais em nome de ninguém.
- **Gate 1 e piloto:** exigem dados reais anonimizados e a avaliação de um tech lead.

## Próximos passos, em ordem

1. Definir o piloto: time, quantidade de chamados e regra de anonimização. Destrava G1.
2. Escolher o provedor de modelo com chave configurada e rodar `npm run avaliar`. O conjunto de 10 casos sintéticos já existe (`evals/casos-sinteticos.json`) e o comando já foi testado com modelo indisponível. Falta nova execução sintética com modelo real autorizado; G2 exige também piloto real e julgamento semântico.
3. Criar a GitHub App com escopo mínimo, quando chegar a Fase 4.
4. Configurar `TRUSTED_PROXIES` apenas se o servidor Node rodar atrás de um proxy reverso; o Worker já usa `CF-Connecting-IP`.

## Atualização: Fase 2 parcial (provedor)

- Provedor: Anthropic e OpenAI, somente BYOK (chave de API do operador). OAuth não implementado: a Anthropic proíbe OAuth de assinatura em terceiros, e o escopo da OpenAI não foi verificado na fonte oficial (`docs/modelos.md`).
- Redação de PII obrigatória antes de qualquer envio, com testes de vazamento.
- Saída validada por esquema; arquivos citados precisam existir no contexto.
- Adaptador Ollama (sem chave) e seleção de provedor por ambiente, com redação em todos os caminhos.
- Cofre de chaves por tenant: AES-256-GCM, registro amarrado ao tenant e ao provedor, chave-mestra de 32 bytes fora do banco. Primitivo apenas: falta persistência real e KMS.
- Documentação de credenciais com fontes primárias: `docs/seguranca-credenciais.md`.
- Custo controlado: teto configurável de tempo, tokens de saída, chamadas e tokens totais por execução; consumo logado sem prompt nem dado do chamado e custo estimado só com preço informado pelo operador.
- 268 testes na linha canônica (267 passando, 1 skip), com checagem de tipos.

## Persistência do cofre: Cloudflare D1

- Decisão: D1, por já estar no projeto e ser gratuito no volume previsto. Supabase fica bloqueado pelo limite de dois projetos gratuitos da conta.
- Feito: migração `migrations/0002_chaves_api.sql` (somente texto cifrado, provedores `anthropic` e `openai`) e adaptador `D1KeyRecordStore`, testado contra SQLite local com a mesma interface do D1.
- Não feito: a migração foi aplicada no D1 remoto em 2026-12-07 (`0001`–`0004`), com backup prévio dos 4 incidentes.
- Higiene: identificadores de Access e o ID do D1 foram substituídos por placeholders no `wrangler.toml`. Pendente: limpar o histórico do git, porque os valores antigos continuam nos commits do `main` e da tag `legacy/landing-2026` (ver decisão do titular).

## Fluxo de triagem ponta a ponta (CLI, sem uso real ainda)

- `src/core/usecases/runTriage.ts`: chamado → diagnóstico → patch → sandbox → rascunho de PR. Depende só de portas.
- Limite de tentativas contado no caso de uso (a transição zera o contador a cada etapa bem-sucedida, então não serve sozinha para contar).
- PR sempre com `draft: true` no tipo; política de evidência antes de qualquer escrita; redação no título, corpo e commit.
- `cli/processar-fila.ts` liga conector MCP **ou** spool JSONL da inbox Sentry, modelo real, GitHub e sandbox Docker ao caso de uso. Padrão `planejar`; `executar` exige `--confirmar` e só abre rascunho.
- `npm run ponte:d1` leva os incidentes do D1 do Worker ao spool e à fila, só com leitura. Falta criar o token `D1 Read` e agendar.
- `npm run fila:do-sentry` converte incidentes do spool em itens da fila, com caminhos candidatos derivados dos stack frames; incidente sem caminho seguro entra vazio para escalar.
- Diagnóstico e patch usam o mesmo provedor selecionado por `HEXATRIAGE_PROVIDER`/`HEXATRIAGE_MODEL`; todo texto enviado passa pelo redator.
- Orçamento compartilhado entre diagnóstico e patch: a chamada que excederia o teto nem chega ao provedor.
- Adapters falsos em `src/testing/fakesTriagem.ts`; demonstração com `npm run simular`.

Ainda falta, com credenciais reais: GitHub App (criada pelo titular), execução da sandbox em um chamado real e avaliação com casos reais (Gates 1 a 4).

## Peças resolvidas com mocks (sem execução real)

- Parser da resposta de patch (`src/core/domain/patchOutput.ts`): JSON, caminhos só dentro do contexto, sem traversal, limites de tamanho, erros sem eco do conteúdo.
- Porta de modelo com patch (`src/adapters/llm/patchPort.ts`): redação obrigatória antes do envio e parser antes do retorno.
- Adaptador GitHub (`src/adapters/github/githubAdapter.ts`): leitura, branch, commit em árvore, PR com `draft: true` conferido na resposta. Sem rota de merge; token nunca em erro. O teste achou e corrigiu o uso de `%2F` em nomes de branch.
- Adaptador de sandbox (`src/adapters/sandbox/sandboxRunner.ts`): workspace sempre removido, caminhos checados antes da escrita, saída limitada por verificação e parada na primeira falha. As operações de disco e processo são injetadas.
- Integração (`src/adapters/integracao/`): fluxo completo com adaptadores reais e dublês de rede.

Continua dependendo de algo real: a execução da sandbox com isolamento de verdade, a GitHub App (token de instalação), o modelo com chave ou saldo e a avaliação com casos reais (Gates 1 a 4).

## Atualização: Gate 2 medido (sintético)

- Modelo local: `qwen2.5-coder` via Ollama, sem envio de dados a terceiros.
- Medição anterior: 8/10 (80%). Reexecução em 2026-12-07 na linha canônica: **7/10 (70%)**. Limiar experimental histórico: 60%. Não equivale ao G2 real nem ao proxy top-3 v2. O resultado fica em `evals/resultados/` (fora do git).
- Falhas: `promise-sem-await`, `cache-sem-invalidacao` e `mutacao-do-original`.
- Ainda falta: o mesmo teste com chamados reais anonimizados e causas confirmadas pelo time. Sem isso, o G2 não está validado para uso real.

### Protocolo v2

Ver [Evals G1/G2](evals-protocolo.md): o benchmark sintético top-3 lexical é separado do gate real com revisão semântica do tech lead. Validação estrutural não mede acurácia. A medição v2 ainda depende de execução com modelo autorizado.
