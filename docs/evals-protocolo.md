# Protocolo de Evals — G1/G2

## Benchmark sintético (não libera piloto)

O scorer v2 solicita de uma a três hipóteses ordenadas. Uma hipótese conta se inclui o arquivo esperado e uma palavra-chave da causa; ambas devem estar na **mesma** posição. Rank 1–3 ou null. É um proxy lexical, não validação semântica. Resposta inválida, erro de provedor e dado sensível detectado contam como falha. O limiar experimental é 60% do conjunto completo, sem erros de execução ou vazamento detectado; execução parcial nunca aprova. A medição histórica 7/10 em 07/12 usou a rubrica antiga top-1 e não é comparável diretamente. O gate real continua não avaliado.

```sh
npm ci
npm run avaliar -- --validar
# operador com Ollama disponível, sem segredos de produção:
HEXATRIAGE_PROVIDER=ollama HEXATRIAGE_MODEL=qwen2.5-coder npm run avaliar -- --revisao-modelo=DIGEST_OU_VERSAO_VERIFICADA --saida=evals/resultados/benchmark-v2.json
```

Crie o diretório de saída antes do comando; o arquivo não será sobrescrito. Exit 0: conjunto estrutural válido em modo validar, ou benchmark sintético completo aprovado; 1: configuração inválida; 2: benchmark não aprovado/incompleto. Relatório: SHA/dirty (null se não houver checkout Git), SHA256 dataset/prompt, provedor/modelo/revisão informada pelo operador, limites, tempos, tokens/custo estimado quando disponíveis e erro por caso. Não guarda prompts, respostas brutas, URLs, chaves ou mensagens do provedor. Defaults de amostragem do provedor não são fixados; registrar revisão/modelo efetivos é responsabilidade do operador. Redação é heurística, não garantia de ausência de vazamentos.

## Piloto real: 30 chamados anonimizados (a coletar, sem dados reais neste repositório)

1. Tech lead e operador aprovam um repositório isolado, consentimento/escopo e procedimento de anonimização; usar IDs pseudônimos, remover nomes, contatos, chaves, URLs internas, payloads e código confidencial. Revisar manualmente antes de qualquer transmissão. Não enviar o dataset real pelo CLI sintético.
2. Selecionar 30 chamados representativos com classificação esperada e RCA confirmados por evidência, sem fornecer rótulos ao modelo. Registrar conjunto/versionamento e hash em armazenamento restrito; fixar o modelo, versão, prompt e parâmetros antes da execução.
3. G1: concordância exata da classificação com o tech lead em >=24/30 (80%). Registrar matriz de confusão, erros, revisão e denominador; sem excluir casos difíceis.
4. G2: o tech lead avalia, sem saber o score lexical, as três hipóteses ordenadas; acerto se uma explica semanticamente a RCA confirmada e aponta contexto correto; >=18/30 (60%) e zero vazamento de dados de teste marcados sensíveis. Casos sem resposta ou erro contam como falha. Manter checklist de canários, revisão e resultados por caso em ambiente restrito. Nenhum resultado sintético libera G1/G2.
5. Publicar somente métricas agregadas autorizadas, hash, revisão e limitações, nunca conteúdo real. Sem aprovação humana, G3/piloto continuam bloqueados.
