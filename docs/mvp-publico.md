# MVP público do HexaTriage

Reaproveita o que já existe neste repositório — inbox Sentry com HMAC/redação/dedupe, pipeline `processar-fila`, sandbox Docker endurecida, modelos BYOK e PR em rascunho. Nada aqui cria um segundo produto.

## Demo pública sintética (sem chave)

Abra `public/demo.html` (publicada junto do build em `/demo.html`) ou rode a simulação real com adapters falsos:

```bash
npm ci
npm run simular
```

A demo usa só o caso sintético SIM-1. Nenhum repositório real, dado de cliente ou modelo é acessado.

## Instalação em 5 minutos

Requer Node.js 22.12+.

```bash
git clone https://github.com/vinimartins/hexatriage.git
cd hexatriage
npm ci
npm run verify   # testes + typecheck + build
npm run simular  # fluxo completo com adapters falsos
```

Inbox Sentry self-hosted: copie `.env.example` para `.env`, preencha os segredos fora do Git e siga "Início rápido" no README (`npm start`, healthcheck em `GET /api/healthz`, inbox em `/app`). Docker: ver seção Docker do README.

## Piloto controlado

1. Um único repositório, com GitHub App de escopo mínimo instalada pelo titular (nunca token pelo chat).
2. Modelo BYOK salvo como secret/env do operador, ou Ollama local; sem chave, só a demo determinística/sintética.
3. Pipeline em `planejar` por padrão; `executar` só com `--confirmar`.
4. PR sempre em rascunho, `autoMerge=false`, checklist de revisão e aprovação humana explícita antes de qualquer merge.
5. Medir os gates com chamados anonimizados antes de ampliar.

## Gates honestos

| Gate | Estado |
| :--- | :--- |
| G0 Fundação | Parcial — falta revisão de segurança externa |
| G1 Triagem confiável | Não atingido — faltam 30 chamados reais anonimizados + tech lead |
| G2 Diagnóstico | Parcial sintético — 7/10 |
| G3 Patch em sandbox | Não iniciado (validação real) |
| G4 Piloto real | Não iniciado |
| G5 Produto | Não iniciado |

Detalhe em `docs/status-do-plano.md`. Não inflar estes números em README, CV ou demo.
