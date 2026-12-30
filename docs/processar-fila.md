# Pipeline de triagem pela CLI

`npm run processar-fila -- <config.json>` liga a fila de chamados ao fluxo
chamado → diagnóstico → patch → sandbox → rascunho de PR. O Worker não participa:
ele continua sendo apenas a inbox de incidentes.

## Modos

| Modo | O que faz | Como ativar |
| :--- | :--- | :--- |
| `planejar` (padrão) | Lê chamado e repositório, chama o modelo, roda a sandbox e registra o PR que **seria** aberto. Não cria branch, commit nem PR | omitir `modo` |
| `executar` | Cria branch, commit e PR **em rascunho** no repositório configurado | `"modo": "executar"` **e** `--confirmar` |

O modo `executar` sem `--confirmar` é recusado antes de qualquer conexão.
O PR nunca é mesclado: `autoMerge` é sempre `false` e a política de evidência
roda antes de qualquer escrita.

## Configuração

```json
{
  "tickets": {
    "tipo": "mcp",
    "connector": {
      "command": "node",
      "args": ["--import", "tsx", "connectors/exemplo-json/server.ts", "connectors/exemplo-json/chamados.exemplo.json"]
    },
    "mcp": {
      "listTool": "listar_chamados",
      "getTool": "ver_chamado",
      "idArgument": "id",
      "listPath": "chamados",
      "fields": { "id": "id", "title": "titulo", "description": "descricao" }
    }
  },
  "fila": { "entrada": "fila.json", "resultados": "resultados.jsonl" },
  "repositorio": { "owner": "dono", "repo": "projeto", "baseRef": "main" },
  "sandbox": {
    "projectDir": ".",
    "commands": [
      { "name": "lint", "command": ["npm", "run", "lint"] },
      { "name": "testes", "command": ["npm", "test"], "timeoutMs": 600000 }
    ],
    "timeoutMs": 600000
  },
  "modo": "planejar",
  "limite": 1
}
```

Alternativa sem MCP, lendo direto o spool JSONL da inbox Sentry:

```json
{
  "tickets": { "tipo": "sentry-jsonl", "caminho": "/var/lib/hexatriage/incidents.jsonl" }
}
```

A forma antiga, com `connector` e `mcp` no topo, continua aceita.

- `fila.entrada`: JSON no formato `{ "pendentes": [{ "ticketId": "...", "candidatePaths": ["..."] }] }`.
- `tickets.tipo: "sentry-jsonl"`: cada incidente vira o chamado `sentry:<sourceEventId>`; use `npm run fila:do-sentry -- <incidents.jsonl> <fila.json>` para gerar a fila a partir dos stack frames.
- `fila.resultados`: JSON Lines; itens já registrados não são reprocessados.
- `repositorio.baseRef`: opcional; o padrão é a branch padrão do repositório. Nomes de branch e caminhos de arquivo passam por validação antes de qualquer chamada ao GitHub.
- `sandbox.commands`: lista não vazia de verificações, na ordem de execução. Cada item tem `name` (rótulo no resumo), `command` (lista não vazia, sem shell) e `timeoutMs` opcional. Roda dentro do contêiner com a raiz do projeto montada em `/work`. A primeira que falha interrompe as seguintes.
- `sandbox.testCommand`: forma antiga de uma verificação só, equivalente a `commands: [{ "name": "testes", "command": [...] }]`. Não pode ser usada junto com `commands`.
- `sandbox.timeoutMs`: tempo limite padrão de cada verificação; `commands[].timeoutMs` tem precedência.
- `limite`: inteiro entre 1 e 20.

A configuração inteira é validada antes de abrir o conector, ler a fila ou
chamar o modelo. Um problema de forma interrompe a execução com a lista de
campos inválidos.

## Do incidente Sentry ao chamado

O Worker grava incidentes no D1; o servidor Node grava no spool JSONL. Para o
pipeline usar o spool do Node:

```bash
npm run fila:do-sentry -- /var/lib/hexatriage/incidents.jsonl fila.json
```

- Cada incidente vira `sentry:<sourceEventId>`; itens já presentes na fila são preservados.
- Caminhos candidatos saem dos stack frames: `webpack:///./src/a.ts`, `file:///app/src/a.ts`,
  `/home/app/src/a.ts` e `https://host/src/a.ts` viram `src/a.ts`.
- `node_modules`, `node:`, caminho absoluto sem raiz conhecida e qualquer segmento `..`
  ou vazio são descartados. No máximo 10 caminhos por incidente.
- Incidente sem caminho seguro entra com lista vazia e o pipeline escala para humano
  dizendo que falta escopo — não inventa arquivo.

### Incidentes do Worker (D1)

```bash
npm run ponte:d1 -- --spool incidents.jsonl --fila fila.json
```

A ponte lê o D1 pela API da Cloudflare, acrescenta ao spool os incidentes que faltam e
atualiza a fila. No D1 ela só lê; no spool, só acrescenta. Rodar de novo não duplica.

| Variável | Uso |
| :--- | :--- |
| `CLOUDFLARE_D1_READ_TOKEN` | Token próprio, só com a permissão `D1 Read` |
| `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID` | Conta e banco do Worker |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Opcionais: aviso de incidente novo no Telegram |
| `SLACK_WEBHOOK_URL` | Opcional: aviso de incidente novo no Slack (Incoming Webhook) |

Aviso que não sai fica em `<spool>.<canal>-pendente` e vai no ciclo seguinte (saída 3).
Falha de leitura é erro (saída 1), nunca "zero incidentes".

## Variáveis de ambiente

| Variável | Uso |
| :--- | :--- |
| `GITHUB_TOKEN` | Leitura no modo `planejar`; leitura e escrita de PR no modo `executar` |
| `HEXATRIAGE_PROVIDER` | `anthropic`, `openai`, `deepseek` ou `ollama` |
| `HEXATRIAGE_MODEL` | Nome do modelo no provedor escolhido |
| `OLLAMA_BASE_URL` | Opcional; padrão `http://127.0.0.1:11434` |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY` | Chave do provedor, quando aplicável |
| `HEXATRIAGE_TIMEOUT_MS` | Tempo máximo por chamada ao modelo |
| `HEXATRIAGE_MAX_OUTPUT_TOKENS` | Tokens de saída por chamada |
| `HEXATRIAGE_MAX_CALLS` | Chamadas ao modelo por execução (padrão 50) |
| `HEXATRIAGE_MAX_TOKENS` | Entrada + saída por execução (padrão 1.000.000) |
| `HEXATRIAGE_PRICE_INPUT_PER_MTOK` | Preço em USD por milhão de tokens de entrada, para estimar custo |
| `HEXATRIAGE_PRICE_OUTPUT_PER_MTOK` | Preço em USD por milhão de tokens de saída, para estimar custo |

Nenhuma chave é lida do arquivo de configuração nem impressa em log.

## O que vai para o modelo

- O chamado e os arquivos candidatos passam pelo redator de PII antes de qualquer envio.
- Chamado e conteúdo de arquivo ficam entre `<chamado>`/`<arquivo>`; marcadores dentro do
  dado são removidos para o texto não fechar o bloco e injetar instruções.
- A resposta do modelo é validada por esquema: caminhos fora do contexto, traversal e
  JSON inválido são recusados.

## Observabilidade

- Cada evento de redação vira uma linha JSON em `stderr` com escopo, caminho, contagem e
  categorias — sem o texto original.
- Cada chamada concluída ao modelo emite `{"event":"model_usage",...}` com tokens de entrada
  e saída; se os preços estiverem configurados, inclui `estimatedCostUsd`.
- Ao final, `{"event":"model_budget","calls":...,"tokens":...}` mostra o consumo da execução.
- O teto de chamadas e de tokens é verificado antes de cada requisição; ao estourar, a
  próxima chamada falha e o item da fila vira `erro`, sem interromper os demais.
- Resultados da fila são gravados em `fila.resultados`, um por linha, no formato
  `{ "ticketId", "status", "detalhe" }`, com status `planejado`, `pr_aberto`, `escalado` ou `erro`.

### Snapshot e evidências (P0)
O runtime resolve a referência remota para um SHA imutável antes da leitura. A
sandbox materializa apenas blobs regulares do commit a partir dos objetos Git
locais em `sandbox.projectDir` (clone autorizado, commit disponível). Não usa o
working tree, arquivos não rastreados ou hooks de checkout. Arquivos de segredo
(`.npmrc`, `.env*`, chaves, `auth.json`) e pastas de build ficam de fora, como na
cópia comum. Links simbólicos só entram se o destino existir dentro do próprio
snapshot; link absoluto, quebrado, circular ou para fora é recusado, e nenhum
patch é aplicado através de link. Submódulos são recusados. O limite é de 100 MB,
ajustável em `sandbox.maxSnapshotMb` (1 a 1024). Arquivos candidatos
devem corresponder byte a byte ao contexto lido; patch aplicado e hash canônico
SHA-256 são conferidos antes e depois das verificações. O workspace fixado é
montado somente leitura, com /tmp separado; dependências e comandos que escrevem
no projeto precisam de uma imagem/estratégia aprovada — não se copia node_modules
do working tree. Sem snapshot consistente, não há publicação.

O rascunho e o JSONL registram SHA, hash do patch, código de saída, duração e
hash da saída capturada (limitada pelo adapter Docker), sem publicar a saída
bruta. A branch contém identidade derivada de base e patch; uma repetição só
reutiliza commit com árvore/pai exatos e PR aberto em rascunho correspondente.
Base ou branch divergente recusa publicação; sem force. GitHub não oferece
transação atômica entre refs e criação de PR; rechecagens minimizam a janela,
e qualquer divergência reportada exige revisão humana, nunca merge. Uma falha
parcial pode deixar uma branch/objetos não publicados ou draft para revisão;
a retomada deve usar o mesmo snapshot/patch e não sobrescrever trabalho alheio.
Revisão externa independente permanece obrigatória para o piloto real.
