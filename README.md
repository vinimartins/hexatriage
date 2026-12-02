# HexaFlow — verificadores locais de arquitetura e dados

> **Estado da entrega:** este repositório contém verificadores CLI locais experimentais e um receiver experimental para alertas Sentry `event_alert`. Análise AST, integração de modelos, contexto de repositório, sandbox de correção e criação de Pull Requests ainda não estão implementados. As telas de pipeline são demonstrações estáticas, não incidentes ou PRs reais.

HexaFlow é um projeto open-source em desenvolvimento para ferramentas de engenharia. Hoje, a CLI executa verificações heurísticas sobre arquivos locais, mascara alguns formatos conhecidos e formata relatórios com dados fornecidos pelo usuário. O receiver Sentry valida a assinatura do corpo bruto, normaliza um subconjunto de campos de alertas de issue e grava o evento resultante localmente. Isso não diagnostica incidentes, analisa AST, gera patches ou abre Pull Requests.

O código deste repositório está sob Apache-2.0. Os comandos CLI não chamam modelos nem enviam os arquivos analisados a um serviço HexaFlow. Além do receiver Sentry experimental, conectores de observabilidade e serviços hospedados ainda não estão disponíveis; Ollama e BYOK também não foram implementados.

---

## O que está disponível hoje

- `check`: verifica padrões heurísticos de fronteiras e duplicação em arquivos TypeScript/JavaScript.
- `redact`: imprime ao stdout uma versão com alguns padrões conhecidos mascarados; não modifica o arquivo original.
- `evidence`: formata um relatório a partir de JSON explícito do usuário; não valida a veracidade das alegações.
- `start:webhook`: recebe alertas Sentry `event_alert` assinados e grava um subconjunto normalizado em JSONL local.

Os verificadores podem gerar falsos positivos e negativos. Revise seus resultados; não use o redator como garantia de segurança.

## Quickstart Local (CLI & Módulos-fonte)

Os quatro módulos-fonte ficam em `src/oss/` e são acessíveis pela CLI; não são publicados como pacotes npm independentes:

```bash
# Na raiz deste repositório, rodar auditoria heurística de fronteiras + DRY
npx --yes tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/

# Imprimir no stdout texto com formatos sensíveis conhecidos mascarados
npx --yes tsx cli/hexaflow.ts redact logs/incidente.log

# Construir e executar localmente a imagem dos módulos CLI
docker build -f docker/Dockerfile -t hexaflow-cli:local .
docker run --rm -v "$PWD":/repo -w /repo hexaflow-cli:local check --only=boundary-guard,dry-audit src/
```

O `pii-redactor` tem cobertura heurística de formatos conhecidos. `redact --verify-clean <diretório>` retorna erro quando encontra um desses padrões, mas uma execução limpa **não prova** que não há outros dados sensíveis. O `pr-evidence` gera um relatório a partir de um JSON fornecido pelo usuário; não executa testes nem atesta guardrails. As regras locais podem ser ajustadas em `.hexaflow/rules.json`; a CLI mantém `autoMerge: false`.

### Receiver Sentry experimental

O receiver suporta somente o recurso `event_alert` e a ação `triggered`. Ele verifica `Sentry-Hook-Signature` como HMAC-SHA256 dos bytes exatos do corpo, normaliza um subconjunto de campos, aplica a redação heurística e persiste o resultado em `.hexaflow/incidents.jsonl` antes de responder `202`.

```bash
# No shell local, leia o segredo sem gravá-lo no histórico do terminal.
read -rsp "Sentry Client Secret: " SENTRY_CLIENT_SECRET
printf '\n'
export SENTRY_CLIENT_SECRET
npm run start:webhook
unset SENTRY_CLIENT_SECRET
```

Por padrão, escuta apenas em `127.0.0.1:8787`. Configure uma integração Sentry capaz de enviar issue alerts (`Sentry-Hook-Resource: event_alert`) para a URL `/webhooks/sentry`; este repositório não registra/configura a integração no Sentry. Para testes externos, use um túnel HTTPS confiável. O arquivo JSONL é append-only, criado com permissões restritas e ignorado pelo Git. Ele contém dados operacionais normalizados: defina retenção, backup e remoção de acordo com sua política.

**Ainda não é um endpoint pronto para exposição irrestrita em produção:** não há deduplicação/idempotência contra replays, rate limiting, fila durável com retry ou monitoramento operacional. Use apenas em piloto controlado, atrás de TLS e controles de rede. O evento não aciona análise de repositório, modelo, sandbox, testes ou Pull Request.

### Módulos Disponíveis (`src/oss/`)
- `boundary-guard` (`src/oss/boundaryGuard.ts`): heurísticas de texto para imports em caminhos conhecidos; suporta exceções com prazo em `.hexaflow/exceptions.json`. Não é um parser AST nem uma garantia de isolamento.
- `dry-audit` (`src/oss/dryAudit.ts`): procura alguns padrões textuais (HMAC inline, retries manuais, mapas ad-hoc de idempotência, validação manual de tenant) e aponta os contratos configurados em `.hexaflow/rules.json`.
- `pii-redactor` (`src/oss/piiRedactor.ts`): mascara alguns formatos conhecidos de dados e tokens; não é uma fronteira de segurança completa.
- `pr-evidence` (`src/oss/prEvidence.ts`): formata e valida campos de um laudo fornecido; não verifica se RCA, testes ou guardrails são verdadeiros.

## Planos futuros (não disponíveis)

| Estágio | Público | Infraestrutura | Modelo |
| :--- | :--- | :--- | :--- |
| **Community** | Desenvolvedores | CLI local via npm/tsx ou Docker | Código gratuito · Apache-2.0 |
| **Pro Cloud (planejado)** | Times de engenharia | Serviço hospedado ainda não implementado | Preço não definido |
| **Enterprise (planejado)** | Organizações | Requisitos e recursos ainda não implementados | Sem oferta comercial |

> Pro Cloud e Enterprise são objetivos de produto, não serviços disponíveis neste momento. Este repositório não usa GitHub Actions nem publica uma imagem no GHCR; execute os testes e construa o container localmente.

## Desenvolvimento & Testes

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
```
