# Piloto controlado — MCP → sandbox → PR em rascunho

## Evidência local isolada, sem credencial
```sh
npm ci
node --import tsx cli/piloto-controlado.ts
# Com Docker e a imagem do adapter fixada por digest, conforme CI:
node --import tsx cli/piloto-controlado.ts --docker
```

Cria e apaga um repositório Git temporário, chamados sintéticos e servidor MCP
stdio real. Usa modelo determinístico (não LLM) e repositório somente leitura.
Sem `--docker` a sandbox é explicitamente simulada; com a flag é real, sem
rede e com snapshot somente leitura; ausência de Docker falha. Não cria PR
externo nem procura credenciais. Três resultados esperados: planejamento de
patch válido, escalonamento por diagnóstico fora do escopo, escalonamento após
três verificações reprovadas. A CI divulga somente relatório sintético, SHA,
hashes, status e tempos; zero escritas externas. Não mede G3/G4 reais.

## Piloto externo — somente após autorização separada
1. Titular cria repositório **exclusivamente sintético, não produtivo**, sem
   workflow de merge/deploy e sem dados de clientes; confirma o owner/repo, SHA
   aprovado e modelo/versão autorizados. Revisão independente da segurança
   pendente deve ser concluída; não instale nenhuma credencial em produção.
2. Titular instala GitHub App somente nesse repositório, com Metadata read,
   Contents read e Pull requests read no planejamento; para publicar um draft,
   Contents write e Pull requests write, token de instalação de curta duração.
   Nenhum administration, workflows, deployments ou secrets; não envie token
   pelo chat ou registre-o em arquivo versionado. O CLI recebe token por ambiente.
3. Clone local autorizado deve conter o commit fixado. Configure MCP somente
   leitura para dados sintéticos e uma fila de um chamado. Modelo BYOK aprovado
   ou Ollama local. Revise a saída do redator; a filtragem é heurística.
4. Defina por ambiente `HEXATRIAGE_PILOT_REPO`, `HEXATRIAGE_PILOT_BASE_SHA`,
   `HEXATRIAGE_PILOT_PROVIDER` e `HEXATRIAGE_PILOT_MODEL` com escopo autorizado;
   `HEXATRIAGE_PROVIDER` e `HEXATRIAGE_MODEL` devem coincidir; use
   `GITHUB_TOKEN` da App. O alvo principal vinimartins/hexatriage é recusado
   no modo piloto. O operador continua responsável por provar isolamento.
5. Comece em modo `planejar`: `npm run processar-fila -- config.json --piloto`.
   Verifique SHA, patch, checks e resultado JSONL. Nenhuma branch ou PR externo.
6. Somente com aprovação separada e expressa do titular para aquele snapshot,
   configure modo executar e use
   `npm run processar-fila -- config.json --piloto --confirmar --confirmar-piloto`.
   Um PR em rascunho é permitido; nunca merge/deploy. Revise identidade do patch,
   teste, escopo e dados antes de considerar o piloto validado. Revogue o token
   temporário quando terminar.
7. Avalie G3/G4 separadamente: denominador, patches realmente aprovados e
   rascunhos aceitos por humanos, repositório/sandbox/modelo/revisão identificados,
   escopo e nenhum vazamento. Não contar fixtures, mocks ou planejamento como
   PR real. Não executar integração externa com credenciais reais nesta entrega.

## Limitações
A app, repositório externo e modelo real não foram configurados nesta branch;
o operador deve fornecer autorização e preparar esses recursos. A modalidade
piloto valida os limites declarados, mas não verifica permissões da App nem
pode determinar sozinha se outro repositório é produtivo. Nenhum resultado do
piloto local prova qualidade de diagnóstico de LLM.
