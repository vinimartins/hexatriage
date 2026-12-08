# Modelo de ameaças do HexaTriage

Versão: 1 · Escopo: inbox de incidentes, conectores MCP e, nas próximas fases, diagnóstico e geração de PR.

## Ativos

- Token administrativo e sessão do inbox.
- Segredo de integração do Sentry (assinatura dos webhooks).
- Conteúdo de alertas e chamados (pode conter dados pessoais e trechos de código).
- Credenciais de provedores de modelo e de GitHub (fases 2 a 4).
- Integridade do repositório do cliente e dos PRs abertos.

## Atores e confiança

| Ator | Confiança | Observação |
| :--- | :--- | :--- |
| Operador (administrador da instalação) | Alta | Controla segredos e políticas |
| Sistema de origem (Sentry, conector) | Média | Autenticado por HMAC ou pelo próprio conector; o conteúdo continua não confiável |
| Texto de alerta ou chamado | **Nenhuma** | Pode ser escrito por terceiros, inclusive com instruções maliciosas |
| Modelo de linguagem | Média | Saída validada por esquema; nunca executada diretamente |
| Visitante anônimo da rede | Nenhuma | Pode tentar força bruta no login e forjar webhooks |

## Ameaças e controles

| # | Ameaça | Controle | Estado |
| :--- | :--- | :--- | :--- |
| T1 | Força bruta no token administrativo | Limite de 10 falhas por rota+IP em 15 minutos, resposta 429 com `Retry-After` (`src/engine/rateLimiter.ts` e `src/engine/workerRateLimiter.ts` + D1) | Implementado no servidor Node e no Worker |
| T2 | Webhook forjado | Verificação HMAC sobre os bytes exatos do corpo, comparação em tempo constante | Implementado |
| T3 | Abuso de webhook com assinatura inválida | Mesmo limite de T1, aplicado a falhas de assinatura | Implementado no servidor Node e no Worker |
| T4 | Token em texto claro no navegador | Cookie `HttpOnly` assinado com expiração de 30 dias | Implementado |
| T5 | Token de admin fraco | Recusa de token com menos de 32 caracteres | Implementado |
| T6 | Vazamento de dados pessoais em log | Logs estruturados apenas com metadados (rota, desfecho, status e latência); nenhum payload, token, IP ou texto de chamado; redação heurística de CPF, CNPJ, e-mail, JWT e chaves | Parcial: a redação é heurística (`src/oss/piiRedactor.ts`); os logs não carregam conteúdo |
| T7 | Vazamento de dados ao provedor de modelo | Redação antes do envio, tanto no diagnóstico quanto no patch; logs só com contagem e categoria | Parcial: a redação é heurística |
| T8 | Prompt injection no conteúdo do chamado | Conteúdo tratado como dado e delimitado; marcadores internos removidos; saída validada por esquema; nenhuma ação a partir do texto; testes com chamado e arquivo maliciosos | Implementado nas fases 2 e 3; reduz, não elimina |
| T9 | Patch malicioso ou que remove testes | Verificação de escopo (Blast Radius), guarda de integridade dos testes (`.only`, arquivo esvaziado, menos declarações), revisão humana obrigatória e política de PR | Implementado na CLI; revisão humana continua obrigatória |
| T10 | Execução de código do projeto alvo | Cópia descartável, sem rede, `--read-only`, sem capacidades, `no-new-privileges`, limites de memória/CPU/PIDs, `/tmp` em tmpfs, timeout e remoção de segredos (`.env*`, `.npmrc`, `.netrc`, `.git-credentials`, chaves) | Implementado; falta validação em projeto real |
| T11 | Credencial de GitHub com escopo excessivo | GitHub App ou token de escopo mínimo | **Pendente** (fase 4) |
| T12 | Merge automático não revisado | Auto-merge desligado por padrão; liberação somente pelo administrador do repositório do cliente, com condições mínimas (ver `docs/plano-de-produto.md`, seção 7) | Política implementada no domínio (`src/core/domain/pullRequestPolicy.ts`); liberação **pendente** |
| T13 | Dependência com vulnerabilidade conhecida | `npm audit` sem achados; atualização do `zod` transitivo | Implementado no estado atual; revisar a cada mudança |

## Lacunas conhecidas

- **L1 — Limite de falhas no Worker (resolvido em 2026-12-07).** O contador agora vive no D1 (`rate_limit_failures`), compartilhado entre isolates. A chave é o hash de rota+IP, sem guardar o IP em claro; falhas de login e de assinatura contam, sucessos limpam o contador. Se o D1 estiver indisponível, o limitador falha aberto para não bloquear tráfego legítimo; HMAC e token continuam sendo os controles primários. A limpeza de contadores com mais de 24 h roda junto do healthcheck, porque a conta já usa os 5 cron triggers do plano gratuito.
- **L2 — IP atrás de proxy (resolvido em 2026-12-07).** O servidor Node aceita `TRUSTED_PROXIES` (lista de IPs separada por vírgulas). O `X-Forwarded-For` só é lido quando o socket pertence a um proxy dessa lista; o primeiro IP válido do cabeçalho vira a chave do limitador. Sem proxy confiável, o cabeçalho é ignorado e vale o IP do socket. Cabeçalho inválido também volta para o socket. O proxy deve sobrescrever o cabeçalho, nunca repassar o valor enviado pelo cliente. No Worker, a Cloudflare já fornece `CF-Connecting-IP` e sobrescreve tentativas de spoof.
- **L3 — Redação de PII é heurística.** Não substitui revisão de dados sensíveis antes de compartilhar qualquer conteúdo.

## Critério de revisão

Este modelo é revisado a cada fase do plano de produto, e sempre que um novo conector, provedor de modelo ou permissão de escrita for adicionado.
