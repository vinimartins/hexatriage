# Provedores de modelo: BYOK e OAuth

## Política

- **BYOK (chave de API do próprio operador) é o único caminho implementado.** A chave vem de variável de ambiente, nunca do código, da configuração versionada ou de log.
- **Nenhum texto sai sem redação.** Título, descrição e arquivos de contexto passam por `src/oss/piiRedactor.ts` antes do envio (`RedactingDiagnosisModel`). A redação é heurística: ver a lacuna L3 em `docs/modelo-de-ameacas.md`.
- **Conteúdo do chamado é dado.** Vai delimitado por `<chamado>` e `<arquivo>`, com marcadores internos removidos. O modelo é instruído a não seguir instruções dentro desses blocos. Isso reduz, não elimina, o risco de injeção: por isso a saída é validada e nunca executada.
- **Saída validada.** JSON com esquema fixo; causa raiz com limite de tamanho; arquivos citados precisam existir no contexto enviado. Qualquer desvio é erro, não resposta parcial.

## OAuth: estado das fontes

| Provedor | Situação | Decisão |
| :--- | :--- | :--- |
| Anthropic | Segundo fontes secundárias de fevereiro de 2026, o uso de tokens OAuth de assinatura (Pro/Max) em ferramentas de terceiros foi proibido, e tokens `sk-ant-oat01-*` deixaram de ser aceitos pela API. A orientação é usar chave de API do Console. | **Não implementar OAuth.** Usar BYOK. Confirmar na documentação oficial antes de divulgar. |
| OpenAI | Há menção, em fontes secundárias, a um escopo de "Sign in with ChatGPT" (`chatgpt.tokens.use.direct`) que permitiria usar a cota do assinante em apps de terceiros. Não confirmei na documentação oficial. A orientação oficial conhecida para integrações é chave de API. | **Não implementar OAuth agora.** Verificar o escopo na documentação oficial da OpenAI antes de qualquer decisão. |

Ao verificar, registrar a data e a URL da fonte primária neste documento.

## Variáveis de ambiente

```bash
ANTHROPIC_API_KEY=   # chave do Console da Anthropic
OPENAI_API_KEY=      # chave de API da OpenAI
```

O modelo é definido pelo operador ao criar o adaptador. Não há modelo padrão para a OpenAI, para que a escolha seja explícita.

## Uso

```ts
import { envCredentialSource } from './src/adapters/llm/credentials';
import { AnthropicDiagnosisModel } from './src/adapters/llm/providers';
import { RedactingDiagnosisModel } from './src/adapters/llm/redactingModel';

const model = new RedactingDiagnosisModel(
  new AnthropicDiagnosisModel({
    model: 'claude-sonnet-5-5',
    credentials: envCredentialSource('anthropic', 'ANTHROPIC_API_KEY'),
  }),
  (event) => console.log('redação aplicada', event.scope, event.totalMatches)
);
```

O evento de redação registra apenas escopo, caminho, quantidade e categorias, nunca o valor original.

## Limites desta etapa

- Apenas diagnóstico (RCA). Geração de patch continua na Fase 3.
- Sem conjunto de avaliação: a qualidade do diagnóstico ainda não foi medida (Gate 2 em `docs/status-do-plano.md`).
- Testes usam `fetch` falso. Nenhuma chamada real foi feita, porque não há chave de API configurada neste ambiente.

## Atualização com fontes primárias

A investigação completa, com citações e o que ainda não foi verificado, está em `docs/seguranca-credenciais.md`. Resumo:

- OpenAI: o SIWC é restrito a parceiros selecionados e a apps de código aberto ou locais; apps pagos ou hospedados precisam de aprovação. Não é caminho para o serviço hospedado agora.
- Anthropic: a página oficial de autenticação não menciona OAuth. A proibição de tokens de assinatura em terceiros vem de fontes secundárias e ainda não foi confirmada nos Consumer Terms.
- Ambas: chave de API é o caminho suportado. A requisição à OpenAI envia `store: false`.
