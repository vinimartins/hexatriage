# Engenharia que se auto-repara em produção.

Sistemas modernos geram telemetria rica quando falham, mas a investigação e a correção continuam 100% manuais.

Este projeto é um motor **open-source de triagem autônoma e auto-reparo**. Ele escuta eventos da sua stack de observabilidade, cruza o stack trace com a estrutura real do seu código (AST) e entrega um **Pull Request diagnosticado e testado** — pronto para o code review.

### Por que Open-Source?
Seu código-fonte e seus logs de produção são os ativos mais sensíveis da empresa.
- **Rode 100% na sua infraestrutura** usando modelos locais (Ollama) ou suas próprias chaves de API (BYOK).
- **Zero lock-in:** Arquitetura extensível baseada em conectores abertos.
- **Pronto para escalar:** Comece com um único worker no seu monolito e evolua para múltiplos microsserviços na nuvem.

---

## Como Funciona na Prática

1. **Observabilidade Ativa:** conecta-se aos seus webhooks de erro e logs (Sentry, Datadog, CloudWatch, Zoho/Zendesk) para capturar anomalias no segundo em que ocorrem.
2. **Diagnóstico Contextual via AST:** analisa a árvore sintática do repositório, histórico de commits e contratos de API (Ports & Adapters) para isolar a causa raiz real.
3. **Correção Validada (PR Pronto):** gera o patch respeitando DRY e Clean Code, valida em ambiente isolado e abre um Pull Request limpo com laudo de RCA, Blast Radius e plano de rollback (`autoMerge: false` — Human-in-the-Loop obrigatório).

## Quickstart Local (CLI & Módulos Standalone)

Você pode adotar os 4 módulos open-source em `src/oss/` juntos ou separadamente no seu repositório:

```bash
# Instalar dependências e rodar auditoria de fronteiras hexagonais + DRY
npx tsx cli/hexaflow.ts check --only=boundary-guard,dry-audit src/

# Sanitizar logs e stack traces antes de qualquer análise (CPF, CNPJ, JWT, DB URIs, API keys)
npx tsx cli/hexaflow.ts redact logs/incidente.log

# Executar via container Docker isolado
docker run --rm -v $(pwd):/repo ghcr.io/hexaflow-ops/core:latest check /repo
```

### Módulos Disponíveis (`src/oss/`)
- `boundary-guard` (`src/oss/boundaryGuard.ts`): impede que `core/domain` e `core/ports` importem ORMs, HTTP clients ou adapters, com suporte a exceções com prazo em `.hexaflow/exceptions.json`.
- `dry-audit` (`src/oss/dryAudit.ts`): detecta helpers paralelos (HMAC inline, retries manuais, mapas ad-hoc de idempotência, validação manual de tenant) e aponta os contratos canônicos de `.hexaflow/rules.json`.
- `pii-redactor` (`src/oss/piiRedactor.ts`): mascara dados pessoais e segredos antes de logs, prompts ou diffs.
- `pr-evidence` (`src/oss/prEvidence.ts`): gera laudo padronizado de RCA + Blast Radius + evidência de testes e bloqueia `autoMerge: true`.

## Evolução de Uso (Open-Source → Pro Cloud → Enterprise)

| Estágio | Público | Infraestrutura | Modelo |
| :--- | :--- | :--- | :--- |
| **Descoberta** | Dev Sênior | Self-Hosted (Docker / CLI + Ollama ou BYOK) | Grátis · Apache-2.0 |
| **Expansão (Pro Cloud)** | Tech Lead | Multi-repositório gerenciado + sandboxes automáticos | $49 a $199/mês |
| **Escala (Enterprise)** | CTO / VP Eng | VPC Peering, Zero-Data Retention, RBAC de aprovação & Memória Histórica | Contratos Anuais |

## Desenvolvimento & Testes

```bash
npm install
npm run dev
npx tsx --test src/utils/*.test.ts src/oss/*.test.ts
```
