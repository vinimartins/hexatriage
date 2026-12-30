# Provedores de modelo: BYOK e OAuth

## Política

- **Provedores de nuvem (Anthropic, OpenAI) usam BYOK:** chave de API do operador, lida de variável de ambiente, nunca do código, da configuração versionada ou de log.
- **Ollama (modelo local) não exige chave.** É a opção para dados sensíveis, desde que a URL aponte para a máquina ou rede do próprio cliente. Se apontar para outro lugar, os dados saem dali.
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

# Teto de custo por execução (opcionais; padrões entre parênteses)
HEXATRIAGE_TIMEOUT_MS=            # tempo máximo por chamada (padrão do provedor)
HEXATRIAGE_MAX_OUTPUT_TOKENS=     # tokens de saída por chamada (padrão do provedor)
HEXATRIAGE_MAX_CALLS=50           # chamadas ao modelo por execução
HEXATRIAGE_MAX_TOKENS=1000000     # tokens de entrada + saída por execução
HEXATRIAGE_PRICE_INPUT_PER_MTOK=  # preço em USD por milhão de tokens de entrada
HEXATRIAGE_PRICE_OUTPUT_PER_MTOK= # preço em USD por milhão de tokens de saída
```

O orçamento é verificado antes de cada chamada. Ao atingir o teto, a chamada
seguinte falha com `BudgetExceededError`; a resposta que chegou dentro do
orçamento não é descartada. O consumo é registrado em `stderr` como
`{"event":"model_usage","inputTokens":...,"outputTokens":...}`, sem prompt,
resposta ou dado do chamado. Quando os dois preços são informados, o log inclui
`estimatedCostUsd`; sem eles, nenhum valor em dinheiro é inventado.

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
- Anthropic: a página oficial de autenticação não menciona OAuth. Os Consumer Terms (seção 3, item 7) proíbem acesso automatizado sem chave de API ou permissão explícita. O termo OAuth não aparece por nome.
- Ambas: chave de API é o caminho suportado. A requisição à OpenAI envia `store: false`.

## Seleção de provedor

```bash
HEXATRIAGE_PROVIDER=anthropic   # anthropic | openai | ollama
HEXATRIAGE_MODEL=               # nome do modelo escolhido pelo operador
OLLAMA_BASE_URL=http://localhost:11434   # só para ollama
```

`createDiagnosisModel` (em `src/adapters/llm/modelFactory.ts`) monta o adaptador escolhido já envolvido pelo redator. Não há caminho que envie texto sem redação. Erros de configuração não mostram o valor recebido, para que uma chave colada no campo errado não vaze.

## Modelos gratuitos do OpenCode Zen: política de dados

Verificado em 3 de dezembro de 2026 em `https://opencode.ai/docs/zen` (seção Privacy) e `https://opencode.ai/legal/privacy-policy`.

- **Usados para treinar, durante o período gratuito:** Big Pickle, Tidepool Alpha Free, Seaglass Alpha Free, Iceman Free, Flint 40B Free. Nesses, "collected data may be used to improve the model" (ou versão equivalente).
- **Logados para uso da NVIDIA:** Nemotron 3.5 Lightning Free e Nemotron 3.5 Super VL Free. A própria documentação marca "Trial use only — do not submit personal or confidential data".
- **Zero retenção declarada pelo provedor, sem treino:** DeepSeek V4.1 Flash Free e Hy4 flash Free.
- **Não verificado:** a política do próprio Zen sobre retenção de prompts; a documentação remete a cada provedor. O plano Go tem política própria, não lida.

Regra: nenhum chamado real vai para modelo gratuito sem que o titular dos dados aceite os termos desse modelo. Até lá, só chamados sintéticos.

## Claude Code local (`claude-code`)

`HEXATRIAGE_PROVIDER=claude-code` chama o binário oficial do Claude Code já instalado e autenticado pelo operador
(`HEXATRIAGE_CLAUDE_BIN` muda o caminho). Serve para uso local e individual, dentro da cota da assinatura.

- O HexaTriage não lê, guarda nem repassa a credencial. O processo recebe só `HOME`, `PATH` e variáveis de localização; `ANTHROPIC_API_KEY` não é repassada, para não gerar cobrança avulsa.
- Roda sem ferramentas, sem MCP, sem configurações do projeto e fora do repositório.
- Se a conta tiver créditos de uso extra ligados, passar da cota pode gerar cobrança. Isso se controla na conta, não aqui.
- **Não ofereça este provedor em serviço hospedado nem para terceiros.** Verificado em 29 de dezembro de 2026 em `https://code.claude.com/docs/en/legal-and-compliance`: a Anthropic não permite que terceiros ofereçam login do Claude.ai nem encaminhem requisições com credenciais de assinatura em nome de usuários. A mesma página prevê o usuário entrar com a própria assinatura no binário não modificado. Para produto, use chave de API.
