# Triagem ITIL multiagente

`npm run triagem:itil` lê as issues abertas de um repositório GitHub, classifica a fila e, quando pedido,
põe quatro agentes para analisar cada chamado, com os comentários, contra o código real. O resultado é um dossiê por issue.

Este comando não altera código, não abre PR e não mexe em rótulos. Quem implementa é o fluxo do próprio projeto,
que pode receber o dossiê como pedido de missão (`--missao`).

## Agentes

| Agente | Prática ITIL | Entrega | O que o código confere |
| :--- | :--- | :--- | :--- |
| N1 | Central de serviços | prática, impacto, urgência, andamento, o que falta informar | prioridade sai da matriz impacto × urgência; "já atendido" exige trecho literal de comentário da equipe |
| N2 | Gestão de problemas | causa raiz com trechos do código | trecho que não existe no arquivo é descartado |
| N3 | Arquitetura da solução | opções, passos, testes, riscos, reversão | caminho citado precisa existir ou estar marcado como novo |
| Revisor | Habilitação de mudança | aprova, pede ajuste (uma vez) ou escala | aprovação não vale com arquivo inexistente |

O N2 pode pedir mais arquivos até duas vezes. Sem causa sustentada por trecho real, o fluxo para antes do N3.

## Situações do dossiê

- **Solução pronta para implementar:** causa confirmada no código e revisor sem objeção. Ainda é uma proposta: nenhum teste foi executado.
- **Precisa de decisão humana:** causa não provada ou objeção do revisor que persistiu.
- **Falta informação:** o N1 lista as perguntas.
- **Já atendido segundo os comentários:** a equipe registrou a entrega ou o cancelamento. O fluxo para no N1; falta conferir e encerrar.

## Uso

```bash
cp connectors/github-issues/itil.exemplo.json meu-projeto.json   # ajuste repositório, clone e saída
gh auth login                                                    # ou defina GITHUB_TOKEN

npm run triagem:itil -- meu-projeto.json                         # painel da fila, sem modelo
npm run triagem:itil -- meu-projeto.json --agentes               # próximos chamados, até `limite`
npm run triagem:itil -- meu-projeto.json --issues 12,34          # chamados escolhidos
npm run triagem:itil -- meu-projeto.json --publicar 12           # mostra o que seria comentado
npm run triagem:itil -- meu-projeto.json --publicar 12 --confirmar
npm run triagem:itil -- meu-projeto.json --missao 12             # pedido para o SMITH, sem modelo e sem envio
```

Os agentes usam `HEXATRIAGE_PROVIDER` e `HEXATRIAGE_MODEL` (`docs/modelos.md`). O painel não precisa deles.
Issue com o mesmo título, corpo e comentários não é refeita, e o dossiê publicado por esta ferramenta não conta como comentário novo; use `--refazer` para forçar. `--agentes` pula chamados com
rótulo de impedimento, os que se declaram continuação de outra issue e os que já têm pull request aberto
("Closes #12", "Refs #12" ou o número no título). `--issues` analisa mesmo assim.

Até três chamados são analisados ao mesmo tempo. Duas falhas seguidas encerram a execução. Se a cota do
modelo acabar no meio, repita o comando depois: os turnos já respondidos ficam em `saida/turnos` e não são cobrados de novo.

## Consumo

Antes do contexto enxuto, três chamados reais gastaram cerca de 200 mil tokens e 6 chamadas cada, quase tudo entrada.
O que reduz o gasto hoje:

- **Leitura inicial menor:** o N2 começa com até 36 mil caracteres de código e pede o que faltar, até 50 mil.
- **N3 e revisor veem só a causa:** arquivos com evidência conferida ou afetados, até 24 mil caracteres, em volta dos trechos. Os demais vão só pelo nome.
- **Modelo menor no N1:** `HEXATRIAGE_N1_MODEL` e, se for outro provedor, `HEXATRIAGE_N1_PROVIDER`. Sem elas, vale o modelo principal.

O consumo impresso no fim separa o N1 dos demais agentes.
O ajuste pedido pelo revisor leva a até 8 chamadas. Chamado já atendido para no N1, com uma chamada.

## Pedido para o SMITH

`--missao 12` grava `saida/missao-12.json` com `objetivo`, `modo`, `criteriosAceite` e `chaveSolicitacao`, os campos de
`criar_missao` no conector do SMITH. Não usa modelo e não envia nada: quem cria a missão é uma pessoa ou o cliente MCP dela.

O comando recusa dossiê que não está pronto, issue alterada depois do dossiê e issue que já tem pull request aberto.
O SMITH não aceita objetivo que proíbe merge ou deploy: linha acessória com esse texto sai com aviso no terminal; em passo,
título ou aprovação, o comando falha. A chave é a mesma enquanto a issue não muda, então reenviar não duplica a missão.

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

- Os agentes recebem os comentários mais novos até 14 mil caracteres, com até 2.500 de cada um; o corte é informado a eles.
- "Equipe" é quem o GitHub marca como dono, membro ou colaborador. PR aberto que cita a issue é descoberto; PR já integrado, só se a issue o citar.
- A classificação da fila inteira é por palavras-chave e erra. Serve para ordenar, não para decidir.
- Qualidade medida só por amostra manual; o Gate 1 (`docs/status-do-plano.md`) continua aberto.
- Texto das issues e trechos do código vão para o provedor escolhido, depois da redação heurística de dados pessoais. Telefone e nome não são reconhecidos pelo redator.
- O teto de chamadas é checado antes de cada uma; com três chamados em paralelo, pode passar em até duas.
