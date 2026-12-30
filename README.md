# HexaTriage — inbox self-hosted para incidentes Sentry

> **Estado da entrega:** HexaTriage oferece uma inbox self-hosted funcional para alertas Sentry `event_alert`, com verificação de assinatura, redação heurística, deduplicação, armazenamento local (JSONL) ou D1 e interface web protegida por token. O pipeline de triagem (chamado → diagnóstico → patch → sandbox → rascunho de PR) roda pela CLI `npm run processar-fila`, com revisão humana obrigatória; ele ainda não está ligado ao Worker. A landing antiga foi removida desta branch (ver tag `legacy/landing-2026`).

O serviço recebe issue alerts do Sentry, verifica `Sentry-Hook-Signature` sobre os bytes exatos do corpo, minimiza os campos armazenados, remove duplicatas pelo event ID e mostra os incidentes em `/app`. A CLI oferece verificações heurísticas locais e o pipeline de triagem que diagnostica a causa raiz, propõe um patch, valida na sandbox e abre um Pull Request em rascunho. O Worker continua sendo só a inbox: não chama modelo nem acessa repositório.

O código está sob Apache-2.0. Nenhum modelo é chamado pelo serviço e nenhum arquivo do repositório é enviado para fora. Sentry `event_alert` é o único conector ligado ao serviço.

Há adaptadores prontos, ligados só pela CLI (não pelo Worker): modelos (Anthropic, OpenAI, DeepSeek e Ollama, todos por BYOK ou local), cofre de chaves cifradas (D1), sandbox Docker endurecida e o fluxo de triagem com rascunho de PR. `npm run processar-fila -- <config.json>` executa esse fluxo com conector MCP, spool da inbox Sentry, repositório e modelo reais; `npm run simular` roda o mesmo fluxo com adapters falsos. Ver `docs/status-do-plano.md` para o que falta antes de uso real.

## MVP público: demo sintética, instalação e piloto

Demo sem chave e sem dados reais em [`public/demo.html`](public/demo.html) (publicada em `/demo.html` junto do build), instalação em 5 minutos, piloto controlado com PR sempre em rascunho e gates honestos em [`docs/mvp-publico.md`](docs/mvp-publico.md). Para ver o fluxo com adapters falsos: `npm run simular`.

## Funcionalidades disponíveis

- `check`: verifica padrões heurísticos de fronteiras e duplicação em arquivos TypeScript/JavaScript.
- `redact`: imprime ao stdout uma versão com alguns padrões conhecidos mascarados; não modifica o arquivo original.
- `evidence`: formata um relatório a partir de JSON explícito do usuário; não valida a veracidade das alegações.
- Serviço web: recebe Sentry `event_alert`, grava incidentes normalizados em JSONL (Node.js) ou D1 (Cloudflare Workers) e remove duplicatas mesmo após reiniciar.
- Inbox em `/app`: login com o token administrativo uma única vez, sessão em cookie `HttpOnly` assinado por 30 dias, busca de incidentes e detalhes com stack frames.
- API: `GET /api/healthz`, `GET /api/incidents`, `GET /api/incidents/:eventId` e `GET /api/metrics` (autenticado).
- Pipeline `npm run processar-fila`: lê a fila, busca o chamado no conector MCP **ou** no spool JSONL da inbox Sentry, diagnostica com o modelo escolhido, propõe patch, valida na sandbox e abre PR em rascunho. O padrão é `planejar` (não escreve); `executar` exige `--confirmar`.
- `npm run triagem:itil`: classifica as issues de um repositório GitHub em padrão ITIL e, com `--agentes`, gera dossiês de causa raiz e solução com quatro agentes (N1, N2, N3 e revisor). Não altera código. Ver `docs/triagem-itil.md`.
- `npm run ponte:d1`: traz os incidentes do Worker (D1, só leitura) para o spool e a fila, com aviso opcional no Telegram e no Slack.
- `npm run fila:do-sentry`: converte incidentes do spool da inbox em itens da fila, com caminhos candidatos derivados dos stack frames.

O receiver aceita somente `event_alert` com `action: triggered`; outros recursos ou ações não são ingeridos.

Os verificadores podem gerar falsos positivos e negativos. Revise seus resultados; não use o redator como garantia de segurança.

## Início rápido: serviço local

Requer Node.js 22.12+ e npm. Gere um token administrativo aleatório e obtenha o Client Secret da integração Sentry:

```bash
read -rsp "Sentry Client Secret: " SENTRY_CLIENT_SECRET
printf '\n'
export SENTRY_CLIENT_SECRET
export HEXATRIAGE_ADMIN_TOKEN="$(openssl rand -hex 32)"

npm ci
npm run verify
npm start
```

Abra `http://127.0.0.1:8787/app`, entre com o token administrativo (a sessão fica salva por 30 dias; use **Sair** para encerrar) e configure no Sentry um issue alert para `https://SEU_HOST/webhooks/sentry`. O listener local aceita somente loopback por padrão. Para receber eventos externos, publique atrás de um proxy HTTPS com controles de rede.

### Deploy 24/7 na Cloudflare Workers + D1 (plano gratuito)

O adapter `src/worker.ts` executa a mesma validação HMAC e a mesma inbox em Cloudflare Workers, usando D1 no lugar do JSONL. Para este volume, o plano gratuito da Cloudflare é suficiente e não exige cartão.

O `wrangler.toml` versionado usa placeholders. O deploy lê `D1_DATABASE_ID`, `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD` do ambiente, gera um `wrangler.generated.toml` efêmero (fora do git) e publica com ele. Para o Cloudflare Access, defina os dois apps `SEU_HOST/app*` e `SEU_HOST/api*` e use o AUD de cada um, separados por vírgula.

```bash
npx wrangler login
npx wrangler d1 create hexatriage
# Guarde o database_id retornado e exporte junto com os dados do Access:
export D1_DATABASE_ID="SEU_DATABASE_ID"
export ACCESS_TEAM_DOMAIN="SUA_EQUIPE.cloudflareaccess.com"
export ACCESS_AUD="AUD_DO_APP_DE_INBOX,AUD_DO_APP_DE_API"

# Em um banco que já tem dados, faça backup antes de migrar:
npm run db:export:remote
npm run db:migrate:remote
npm run deploy

npx wrangler secret put SENTRY_CLIENT_SECRET --name hexatriage
npx wrangler secret put HEXATRIAGE_ADMIN_TOKEN --name hexatriage
```

No GitHub Actions, cadastre `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` como secrets, e `D1_DATABASE_ID`, `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD` como vars. O workflow de deploy por cron só publica com `AUTO_DEPLOY=true`.

O deploy imprime uma URL como `https://hexatriage.SEU_SUBDOMINIO.workers.dev`. Configure a Internal Integration do Sentry com `https://.../webhooks/sentry` e marque **Alert Action**. A inbox fica em `https://.../app`: informe o `HEXATRIAGE_ADMIN_TOKEN` uma vez e o navegador mantém a sessão por 30 dias. A API também aceita `Authorization: Bearer $HEXATRIAGE_ADMIN_TOKEN` para automações.

### Login por e-mail (sem token) com Cloudflare Access

Com Access habilitado, a inbox usa login por código no e-mail e o token deixa de ser necessário no navegador. Crie uma organização Zero Trust e dois self-hosted apps no mesmo host do Worker:

- `SEU_HOST/app*`
- `SEU_HOST/api*`

Use uma política `allow` com o e-mail do operador e mantenha `/webhooks/sentry` fora do Access (a assinatura HMAC continua sendo a autenticação do webhook). Se quiser um healthcheck público, crie um app mais específico para `SEU_HOST/api/healthz` com decisão `bypass`.

Configure no Worker:

```bash
# vars no wrangler.toml (não são segredos)
ACCESS_TEAM_DOMAIN = "SUA_EQUIPE.cloudflareaccess.com"
ACCESS_AUD = "AUD_DO_APP_DE_INBOX,AUD_DO_APP_DE_API"
```

O Worker valida o header `Cf-Access-Jwt-Assertion` (RS256, `iss`, `aud` e `exp`) antes de liberar a API. Sessões do Access duram o valor configurado no app (por exemplo, `720h`); o botão **Sair** encerra também a sessão do Access.

Para testar o Worker localmente:

```bash
npm run build
npm run db:migrate:local
npm run dev:worker
```

### Docker

```bash
cp .env.example .env
# Edite .env: preencha SENTRY_CLIENT_SECRET e defina HEXATRIAGE_ADMIN_TOKEN
docker build -f docker/Dockerfile.app -t hexatriage:local .
docker run --rm \
  -p 127.0.0.1:8787:8787 \
  --env-file .env \
  -e HEXATRIAGE_HOST=0.0.0.0 \
  -e HEXATRIAGE_INCIDENTS_FILE=/data/incidents.jsonl \
  -v hexatriage-data:/data \
  hexatriage:local
```

O container expõe a inbox em `http://127.0.0.1:8787/app` e persiste incidentes no volume Docker. O mapeamento da porta fica em loopback; configure um proxy HTTPS para receber webhooks externos.

### Desenvolvimento da interface

Em um terminal, inicie a API; em outro, inicie o Vite. O proxy local encaminha `/api` e `/webhooks` ao receiver:

```bash
npm start
# terminal 2
npm run dev
```

**Limites operacionais:** não há rate limiting, múltiplos usuários, fila de retry, retenção automática ou suporte a múltiplas réplicas. O índice local em JSONL aceita até 100.000 event IDs; arquive e gire o JSONL antes desse limite. No adapter D1, valem os limites do plano gratuito da Cloudflare (5 GB, 5 milhões de leituras/dia e 100 mil escritas/dia). Use TLS e controles de rede. A redação é heurística, não uma garantia de remoção completa de dados sensíveis.

## CLI local

```bash
npx --yes tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/
npx --yes tsx cli/hexaflow.ts redact logs/incidente.log
npx --yes tsx cli/hexaflow.ts evidence --input=.hexaflow/pr-evidence.json
```

Os quatro módulos-fonte ficam em `src/oss/` e são acessíveis pela CLI; não são publicados como pacotes npm independentes. O `pii-redactor` reconhece apenas padrões conhecidos; `redact --verify-clean` sem detecções não prova ausência de dados sensíveis. O `pr-evidence` formata declarações fornecidas pelo usuário e não valida se são verdadeiras. As regras ficam em `.hexaflow/rules.json`; `autoMerge` permanece `false`.

### Módulos disponíveis (`src/oss/`)
- `boundary-guard` (`src/oss/boundaryGuard.ts`): heurísticas de texto para imports em caminhos conhecidos; suporta exceções com prazo em `.hexaflow/exceptions.json`. Não é um parser AST nem uma garantia de isolamento.
- `dry-audit` (`src/oss/dryAudit.ts`): procura alguns padrões textuais (HMAC inline, retries manuais, mapas ad-hoc de idempotência, validação manual de tenant) e aponta os contratos configurados em `.hexaflow/rules.json`.
- `pii-redactor` (`src/oss/piiRedactor.ts`): mascara alguns formatos conhecidos de dados e tokens; não é uma fronteira de segurança completa.
- `pr-evidence` (`src/oss/prEvidence.ts`): formata e valida campos de um laudo fornecido; não verifica se RCA, testes ou guardrails são verdadeiros.

## Planos futuros (não disponíveis)

| Estágio | Público | Infraestrutura | Modelo |
| :--- | :--- | :--- | :--- |
| **Community** | Desenvolvedores | Inbox Sentry + CLI self-hosted via Node.js ou Docker | Código gratuito · Apache-2.0 |
| **Pro Cloud (planejado)** | Times de engenharia | Serviço hospedado ainda não implementado | Preço não definido |
| **Enterprise (planejado)** | Organizações | Requisitos e recursos ainda não implementados | Sem oferta comercial |

> Pro Cloud e Enterprise são objetivos de produto, não serviços disponíveis neste momento. Este repositório usa GitHub Actions para CI e deploy condicional, mas não publica imagens no GHCR; execute `npm run verify` e construa o container localmente.

## Arquitetura do código

- `src/core/domain/`: regras puras da triagem ITIL (etapas, transições, política de evidência de PR e montagem de diff). Não importa frameworks nem SDKs.
- `src/core/ports/`: contratos que o domínio usa (ticket, repositório, pull request, modelo de linguagem). Os adapters concretos ficam fora de `src/core/`.
- `src/core/examples/`: exemplos antes/depois de DRY e Clean Code e cenários de regras, usados como fixtures.
- `src/adapters/mcp/`: cliente MCP genérico que lê chamados de qualquer conector (stdio) e a verificação de conector (`npm run conector:check`).
- `connectors/`: conectores de referência. Guia para conectar um sistema: `docs/conectores.md`.
- `cli/`: verificações heurísticas e o pipeline de triagem. Configuração e modos: `docs/processar-fila.md`.

A landing page antiga foi removida da branch principal. O código está preservado na tag `legacy/landing-2026`, e o histórico de reaproveitamento está em `docs/legado-reaproveitamento.md`.

## Desenvolvimento & Testes

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
```
