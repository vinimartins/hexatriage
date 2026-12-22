# Protocolo de Evals — G1/G2

## Benchmark sintético (não libera piloto)

O scorer v2 solicita de uma a três hipóteses ordenadas. Uma hipótese conta se inclui o arquivo esperado e uma palavra-chave da causa; ambas devem estar na **mesma** posição. Rank 1–3 ou null. É um proxy lexical, não validação semântica. Resposta inválida, erro de provedor e dado sensível detectado contam como falha. O limiar experimental é 60% do conjunto completo, sem erros de execução ou vazamento detectado; execução parcial nunca aprova. A medição histórica 7/10 em 07/12 usou a rubrica antiga top-1 e não é comparável diretamente. O gate real continua não avaliado.

```sh
npm ci
npm run avaliar -- --validar
# operador com Ollama disponível, sem segredos de produção:
HEXATRIAGE_PROVIDER=ollama HEXATRIAGE_MODEL=qwen2.5-coder npm run avaliar -- --revisao-modelo=DIGEST_OU_VERSAO_VERIFICADA --saida=evals/resultados/benchmark-v2.json
```

Crie o diretório de saída antes do comando; o arquivo não será sobrescrito. Exit 0: conjunto estrutural válido em modo validar, ou benchmark sintético completo aprovado; 1: configuração inválida; 2: benchmark não aprovado/incompleto. Relatório: SHA/dirty (null se não houver checkout Git), SHA256 dataset/prompt, provedor/modelo/revisão informada pelo operador, limites, tempos, tokens/custo estimado quando disponíveis e erro por caso. Não guarda prompts, respostas brutas, URLs, chaves ou mensagens do provedor. No modo padrão, defaults de amostragem do provedor não são fixados; registrar revisão/modelo efetivos é responsabilidade do operador. Redação é heurística, não garantia de ausência de vazamentos.

## Experimento Ollama com saída estruturada (opt-in)

O modo `--structured` mantém o dataset, scorer, denominador e limiar v2. Restringe a geração a JSON Schema com 1–3 hipóteses, caminhos enumerados a partir de **todo** o contexto do caso (sem revelar arquivo esperado ou palavras-chave), temperatura 0 e seed 42. A saída continua submetida ao parser canônico e redator; o schema não garante correção semântica, nem garante reprodução bit a bit. O modo padrão e o diagnóstico/patch de produção não mudam.

Execute com Ollama local, modelo previamente baixado e serviço iniciado sem cloud (`OLLAMA_NO_CLOUD=1`). Use somente o loopback explícito (IPv4 ou IPv6, porta 11434; redirecionamentos recusados). Não use modelos cloud nem dados reais.

```sh
HEXATRIAGE_PROVIDER=ollama HEXATRIAGE_MODEL=qwen2.5-coder:7b \
OLLAMA_BASE_URL=http://127.0.0.1:11434 HEXATRIAGE_MAX_CALLS=10 \
HEXATRIAGE_MAX_TOKENS=20000 HEXATRIAGE_TIMEOUT_MS=180000 \
npm run avaliar -- --structured --revisao-modelo=DIGEST_VERIFICADO --saida=benchmark-structured.json
```

Relatório inclui protocolo, SHA256 por schema e parâmetros de amostragem. Falhas de ranking são classificadas por códigos fixos (JSON, envelope, quantidade, hipótese, caminhos, duplicatas ou tamanho); erros de provedor/orçamento são separados, sem ecoar resposta. Não há retry seletivo: compare todos os casos com a linha de base. Como o prompt e a amostragem também mudam, uma diferença de score não pode ser atribuída exclusivamente ao schema.

## Piloto real: 30 chamados anonimizados (a coletar, sem dados reais neste repositório)

1. Tech lead e operador aprovam um repositório isolado, consentimento/escopo e procedimento de anonimização; usar IDs pseudônimos, remover nomes, contatos, chaves, URLs internas, payloads e código confidencial. Revisar manualmente antes de qualquer transmissão. Não enviar o dataset real pelo CLI sintético.
2. Selecionar 30 chamados representativos com classificação esperada e RCA confirmados por evidência, sem fornecer rótulos ao modelo. Registrar conjunto/versionamento e hash em armazenamento restrito; fixar o modelo, versão, prompt e parâmetros antes da execução.
3. G1: concordância exata da classificação com o tech lead em >=24/30 (80%). Registrar matriz de confusão, erros, revisão e denominador; sem excluir casos difíceis.
4. G2: o tech lead avalia, sem saber o score lexical, as três hipóteses ordenadas; acerto se uma explica semanticamente a RCA confirmada e aponta contexto correto; >=18/30 (60%) e zero vazamento de dados de teste marcados sensíveis. Casos sem resposta ou erro contam como falha. Manter checklist de canários, revisão e resultados por caso em ambiente restrito. Nenhum resultado sintético libera G1/G2.
5. Publicar somente métricas agregadas autorizadas, hash, revisão e limitações, nunca conteúdo real. Sem aprovação humana, G3/piloto continuam bloqueados.

## P1: holdout sintético congelado e privado

Corpus P1 de 30 casos inéditos para o benchmark, mantido exclusivamente no repositório privado do laboratório. Mesma rubrica lexical v2 e limiar de 60%; execução completa, sem seleção ou retries por caso. Não é uma amostra de chamados reais nem uma avaliação independente por outro autor. O arquivo de oráculos e o gerador nunca entram no prompt. Cada caso tem reprodução executável e correção de referência validadas antes da inferência.

O modo `--holdout-p1` exige o SHA256 previamente registrado no código, 30/30 casos, Ollama loopback sem cloud, modo estruturado, Qwen2.5-Coder 7B e digest declarado fixo. Antes da inferência o operador deve conferir o digest real em `ollama list` / API local tags, iniciar o serviço isolado sem cloud e revisar o corpus. Não enviar código/arquivos privados reais. O SHA declarado pelo operador não atesta sozinho o binário em execução.

```sh
node --import tsx cli/avaliar-diagnostico.ts --validar --holdout-p1 --conjunto=/caminho/privado/holdout-p1-v1.json
HEXATRIAGE_PROVIDER=ollama HEXATRIAGE_MODEL=qwen2.5-coder:7b \
OLLAMA_BASE_URL=http://127.0.0.1:11434 HEXATRIAGE_MAX_CALLS=30 \
HEXATRIAGE_MAX_TOKENS=60000 HEXATRIAGE_TIMEOUT_MS=180000 \
npm run avaliar -- --holdout-p1 --structured --conjunto=/caminho/privado/holdout-p1-v1.json --revisao-modelo=sha256:dae161e27b0e90dd1856c8bb3209201fd6736d8eb66298e75ed87571486f4364 --saida=holdout-report.json
```

Não ajustar prompt/modelo/rubrica após observar resultados sem criar outro conjunto independente. Uma avaliação semântica humana cegada permanece necessária; nenhuma aprovação sintética autoriza piloto externo ou merge.
