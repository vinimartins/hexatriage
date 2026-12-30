# Triagem ITIL multiagente

`npm run triagem:itil` lê as issues abertas de um repositório GitHub, classifica a fila e, quando pedido,
põe quatro agentes para analisar cada chamado contra o código real. O resultado é um dossiê por issue.

Este comando não altera código, não abre PR e não mexe em rótulos. Quem implementa é o fluxo do próprio projeto.

## Agentes

| Agente | Prática ITIL | Entrega | O que o código confere |
| :--- | :--- | :--- | :--- |
| N1 | Central de serviços | prática, impacto, urgência, o que falta informar | prioridade sai da matriz impacto × urgência |
| N2 | Gestão de problemas | causa raiz com trechos do código | trecho que não existe no arquivo é descartado |
| N3 | Arquitetura da solução | opções, passos, testes, riscos, reversão | caminho citado precisa existir ou estar marcado como novo |
| Revisor | Habilitação de mudança | aprova, pede ajuste (uma vez) ou escala | aprovação não vale com arquivo inexistente |

O N2 pode pedir mais arquivos até duas vezes. Sem causa sustentada por trecho real, o fluxo para antes do N3.

## Situações do dossiê

- **Solução pronta para implementar:** causa confirmada no código e revisor sem objeção. Ainda é uma proposta: nenhum teste foi executado.
- **Precisa de decisão humana:** causa não provada ou objeção do revisor que persistiu.
- **Falta informação:** o N1 lista as perguntas.

## Uso

```bash
cp connectors/github-issues/itil.exemplo.json meu-projeto.json   # ajuste repositório, clone e saída
gh auth login                                                    # ou defina GITHUB_TOKEN

npm run triagem:itil -- meu-projeto.json                         # painel da fila, sem modelo
npm run triagem:itil -- meu-projeto.json --agentes               # próximos chamados, até `limite`
npm run triagem:itil -- meu-projeto.json --issues 12,34          # chamados escolhidos
npm run triagem:itil -- meu-projeto.json --publicar 12           # mostra o que seria comentado
npm run triagem:itil -- meu-projeto.json --publicar 12 --confirmar
```

Os agentes usam `HEXATRIAGE_PROVIDER` e `HEXATRIAGE_MODEL` (`docs/modelos.md`). O painel não precisa deles.
Issue com o mesmo título e corpo não é refeita; use `--refazer` para forçar. `--agentes` pula chamados com
rótulo de impedimento e os que se declaram continuação de outra issue.

Até três chamados são analisados ao mesmo tempo. Duas falhas seguidas encerram a execução. Se a cota do
modelo acabar no meio, repita o comando depois: os turnos já respondidos ficam em `saida/turnos` e não são cobrados de novo.

Consumo medido em três chamados reais: cerca de 200 mil tokens e 6 chamadas ao modelo por dossiê, quase tudo entrada.

## Configuração

| Campo | Uso |
| :--- | :--- |
| `repositorio` | `owner` e `repo` das issues |
| `codigo.diretorio`, `codigo.ref` | clone local e referência pesquisada. Só leitura; rode `git fetch` antes para usar código atual |
| `codigo.ignorar` | pastas fora da busca (gerados, relatórios) |
| `saida` | onde ficam `painel.md`, `issue-N.md` e `issue-N.json`. Não versione: contém dados das issues |
| `limite` | chamados por execução de `--agentes`, de 1 a 20 |
| `rotulosDeImpedimento` | rótulos que tiram o chamado da fila dos agentes |
| `aprovacoes` | trecho de caminho e aprovação humana que ele exige. O modelo não consegue dispensar |
| `metas` | horas de resposta e solução por prioridade. Os padrões são sugestão, não SLA contratado |

## Limites

- A classificação da fila inteira é por palavras-chave e erra. Serve para ordenar, não para decidir.
- Qualidade medida só por amostra manual; o Gate 1 (`docs/status-do-plano.md`) continua aberto.
- Texto das issues e trechos do código vão para o provedor escolhido, depois da redação heurística de dados pessoais. Telefone e nome não são reconhecidos pelo redator.
- O teto de chamadas é checado antes de cada uma; com três chamados em paralelo, pode passar em até duas.
