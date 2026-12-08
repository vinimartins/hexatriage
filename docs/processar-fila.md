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
  },
  "fila": { "entrada": "fila.json", "resultados": "resultados.jsonl" },
  "repositorio": { "owner": "dono", "repo": "projeto", "baseRef": "main" },
  "sandbox": {
    "projectDir": ".",
    "testCommand": ["npm", "test"],
    "timeoutMs": 600000
  },
  "modo": "planejar",
  "limite": 1
}
```

- `fila.entrada`: JSON no formato `{ "pendentes": [{ "ticketId": "...", "candidatePaths": ["..."] }] }`.
- `fila.resultados`: JSON Lines; itens já registrados não são reprocessados.
- `repositorio.baseRef`: opcional; o padrão é a branch padrão do repositório.
- `sandbox.testCommand`: lista não vazia; roda dentro do contêiner com a raiz do projeto montada em `/work`.
- `limite`: inteiro entre 1 e 20.

A configuração inteira é validada antes de abrir o conector, ler a fila ou
chamar o modelo. Um problema de forma interrompe a execução com a lista de
campos inválidos.

## Variáveis de ambiente

| Variável | Uso |
| :--- | :--- |
| `GITHUB_TOKEN` | Leitura no modo `planejar`; leitura e escrita de PR no modo `executar` |
| `HEXATRIAGE_PROVIDER` | `anthropic`, `openai`, `deepseek` ou `ollama` |
| `HEXATRIAGE_MODEL` | Nome do modelo no provedor escolhido |
| `OLLAMA_BASE_URL` | Opcional; padrão `http://127.0.0.1:11434` |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY` | Chave do provedor, quando aplicável |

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
- Resultados da fila são gravados em `fila.resultados`, um por linha, no formato
  `{ "ticketId", "status", "detalhe" }`, com status `planejado`, `pr_aberto`, `escalado` ou `erro`.
