# AGENTS.md — Memória Arquitetural Versionada (HexaFlow)

Este arquivo define regras auditáveis e versionadas no Git para contribuidores humanos e automações de engenharia.

## 1. Arquitetura Hexagonal (Ports & Adapters)
- `src/core/domain/` e `src/core/ports/` NÃO podem importar frameworks HTTP, ORMs (`@prisma/client`, `drizzle-orm`), SDKs externos (`axios`, `stripe`, `@supabase/supabase-js`) nem `fetch()` direto.
- Adapters externos devem implementar contratos explícitos definidos em `Ports`.
- Exceções temporárias em código legado exigem registro com prazo em `.hexaflow/exceptions.json` aprovado por `CODEOWNERS`.

## 2. Auditoria DRY & Contratos Canônicos
- Antes de criar helpers paralelos (assinatura HMAC, idempotência, retry exponencial, validação de tenant), reutilize os contratos canônicos listados em `.hexaflow/rules.json`.

## 3. Segurança & Sanitização de PII
- Logs, prompts e diffs enviados a ferramentas externas devem passar pelo `@hexaflow/pii-redactor` para mascarar CPF, CNPJ, JWT, chaves de API e URIs de banco.

## 4. Governança Human-in-the-Loop
- `autoMerge` é estritamente `false`.
- Todo Pull Request exige laudo de RCA, lista de arquivos do Blast Radius e aprovação humana explícita.
