# Credenciais, dados e acessos: investigação e regras do HexaTriage

Este documento registra o que foi verificado em fontes primárias sobre como os provedores tratam credenciais e dados, e define as regras que o produto deve cumprir. Ele é a base para qualquer decisão sobre OAuth, armazenamento de chaves e acesso a repositórios.

Data da verificação: 3 de dezembro de 2026. Fontes marcadas como **secundária** não foram confirmadas nas páginas oficiais e não devem ser usadas como base de decisão.

## 1. Resumo executivo

1. **Chave de API (BYOK) é o caminho suportado para Anthropic e OpenAI.** Foi o que o produto implementou.
2. **OAuth com assinatura do usuário (ChatGPT Plus/Pro) é restrito pela OpenAI.** A própria documentação limita o recurso a parceiros selecionados e a apps de código aberto ou executados localmente. Apps pagos ou hospedados remotamente precisam de aprovação por formulário de interesse. Não é um caminho disponível para o serviço hospedado agora.
3. **A Anthropic não documenta OAuth para apps de terceiros.** A página oficial de autenticação não menciona OAuth. Os Consumer Terms (seção 3, item 7, lidos em 3 de dezembro de 2026) proíbem acesso automatizado aos serviços de consumo sem chave de API ou permissão explícita. Isso sustenta a decisão, mas o termo "OAuth" não aparece nesse documento.
4. **Os provedores não treinam com dados da API por padrão.** Mas mantêm registros de abuso por até 30 dias (OpenAI) e tratam retenção no DPA (Anthropic). Retenção zero exige contrato ou aprovação.
5. **O acesso ao GitHub deve ser feito por GitHub App com permissões mínimas**, com tokens de instalação que expiram em 1 hora.

## 2. Fontes verificadas

### OpenAI: "Sign in with ChatGPT" (SIWC)

Fonte primária: `https://developers.openai.com/siwc/llms-full.txt` (227 mil caracteres). Lidos de forma verbatim: de 0 a 80 mil e de 170 mil ao fim. O trecho de 80 mil a 170 mil não foi lido de forma verbatim: a leitura desse trecho veio resumida pelo agente e não é confiável.

- **Elegibilidade (citação literal):** "Sign in with ChatGPT is currently available to selected commercial partners through a limited trial." e "ChatGPT plan usage is available to all open-source partners and selected private clients."
- **Apps pagos ou hospedados:** "If you're interested in offering it in a paid or remotely hosted app, complete the interest form." Ou seja, o serviço hospedado pago não tem acesso direto.
- **Escopos:**
  - Identidade: `openid profile email`. Citação: "Identity scopes don't grant access to ChatGPT conversations or OpenAI API resources."
  - Uso do plano: `offline_access resource.invoke chatgpt.tokens.use.direct`. Citação: "It doesn't grant access to the user's API key or conversations."
- **Escopos registrados:** "A client's registered scopes define the maximum that it may request; they aren't granted automatically."
- **Cobrança:** "Eligible ChatGPT Plus and Pro users can use their ChatGPT plan for AI requests in participating apps." Essa é a única frase sobre cobrança lida de forma verbatim. Limites de uso e o comportamento ao atingi-los não foram confirmados.
- **Retenção:** nenhum prazo de retenção aparece no trecho final lido de forma verbatim (170 mil a 227 mil). Nesse trecho também não há menção a `resource.invoke`, a apps pagos nem a repasse de token a terceiros.
- **Cadastro:** URL de callback exata, revisão pela OpenAI e publicação antes de usuários externos.

**Limite desta leitura:** o trecho de 80 mil a 170 mil caracteres ainda não foi lido de forma verbatim. Ele pode conter regras de cobrança, retenção e `resource.invoke`. Antes de decidir qualquer uso do SIWC, ler esse trecho e confirmar na página.

### OpenAI: controles de dados da API

Fonte primária: `https://developers.openai.com/api/docs/guides/your-data`.

- **Treinamento:** "As of March 1, 2023, data sent to the OpenAI API is not used to train or improve OpenAI models" (salvo opt-in explícito).
- **Logs de abuso:** "By default, abuse monitoring logs are generated for all API feature usage and retained for up to 30 days." A expressão é "up to", não prazo fixo.
- **Responses API:** retenção de estado da aplicação de 30 dias por padrão, ou quando `store` é `true`.
- **Zero Data Retention (ZDR) e Modified Abuse Monitoring (MAM):** exigem aprovação prévia da OpenAI, pelo contato de vendas. Sob ZDR, `store` é sempre tratado como `false`. Alguns endpoints (como `/v1/files` e `/v1/vector_stores`) não são cobertos pelo ZDR.
- **Não verificado:** a página não descreve DPA; a seção de subprocessadores aparece vazia na leitura.

### Anthropic: termos comerciais

Fonte primária: `https://www.anthropic.com/legal/commercial-terms` (página completa lida, vigente desde 17 de junho de 2025).

- **Treinamento:** "Anthropic may not train models on Customer Content from Services."
- **Retenção:** os termos não fixam prazo; remetem ao Data Processing Addendum (DPA), que **não foi lido**. A eliminação de informação confidencial ocorre "promptly upon request", com exceções para lei e backups automáticos.
- **Revenda:** o cliente não pode "resell the Services except as expressly approved by Anthropic", mas pode "power products and services Customer makes available to its own customers and end users".
- **Consumidor:** "Services under these Terms are not for consumer use. Our consumer offerings (e.g., Claude.ai) are governed by our Consumer Terms of Service instead."
- **Responsabilidade do cliente:** o cliente responde por tudo que ocorre na sua conta e deve notificar usuários de que saídas do modelo não devem ser tomadas como verdade sem verificação.

### Anthropic: autenticação

Fonte primária: `https://platform.claude.com/docs/en/manage-claude/authentication`.

- **Métodos listados:** login via CLI (`ant auth login`), Workload Identity Federation (para CI e servidores com provedor de identidade), App Attest (apps iOS e macOS) e chave de API de desenvolvedor (servidores sem provedor de identidade ou ferramentas que pedem chave).
- **OAuth:** a página **não menciona OAuth**. Não há afirmação de suporte nem de proibição nessa página.
- **Armazenamento:** "Call the Claude API from your own back end, not from code that runs in your users' browsers. Anyone who uses a webpage can read a credential in that page's code."
- **Precedência:** se `ANTHROPIC_API_KEY` está definida, o SDK a usa e não procura outro método.

### GitHub App: tokens e chaves

Fontes primárias: páginas de autenticação de GitHub Apps (instalação, chaves privadas, permissões e token em nome do usuário).

- **Tokens de instalação:** "The installation access token will expire after 1 hour." Podem ser restritos a repositórios específicos (até 500) e a permissões específicas, sem exceder o que o app já tem.
- **Chave privada:** "The private key is the single most valuable secret for a GitHub App." Recomenda-se cofre de chaves; variáveis de ambiente são permitidas, mas "not as strong". Não deve ser colocada no código, mesmo em repositório privado.
- **Rotação:** até 25 chaves por app; use múltiplas chaves para rotacionar sem parada. Chaves não expiram e precisam ser revogadas manualmente.
- **Mínimo privilégio:** "You should select the minimum permissions required for the app."
- **Token de usuário vs. de instalação:** o token de instalação age como o próprio app; o token de usuário age em nome de uma pessoa e herda as permissões dela. Para atribuir a atividade ao app, usar instalação.
- **Não verificado:** as páginas não dizem quem pode instalar o app (dono da organização ou administrador do repositório).

## 3. Regras do HexaTriage

### 3.1 Credenciais de provedores de modelo

- **Somente chave de API (BYOK).** Nenhum OAuth de assinatura até haver aprovação formal do provedor e revisão jurídica.
- **Hoje:** chave lida de variável de ambiente do processo do operador. Nunca em arquivo versionado, log, banco ou resposta de API.
- **Para o serviço hospedado (quando existir):** chave cifrada em repouso com envelope encryption (chave mestra no KMS do provedor de nuvem), por cliente, nunca devolvida à interface, com registro de uso e possibilidade de revogação imediata. Implementado: primitivo de cofre com AES-256-GCM, amarrado ao tenant (`src/adapters/security/keyVault.ts`). Pendente: persistência real, chave-mestra em KMS, registro de uso e revogação pela interface.
- **Rotação:** o produto deve aceitar troca de chave sem reinício e orientar o operador a rotacionar periodicamente.
- **Escopo mínimo:** para o diagnóstico, a chave não precisa de permissão administrativa. Chaves de administração da Anthropic não são usadas para chamar o modelo.

### 3.2 Acesso a repositórios (GitHub)

- **GitHub App**, não token pessoal, com permissões somente do necessário:
  - leitura de conteúdo para diagnóstico;
  - escrita em branch e criação de PR somente na fase 4;
  - nenhuma permissão de administração, de configurações ou de secrets.
- **Tokens de instalação de curta duração** (1 hora), restritos aos repositórios do cliente.
- **Chave privada** da App em cofre de segredos ou, no mínimo, variável de ambiente; nunca no código; rotação com múltiplas chaves.
- **Token de usuário** só se for necessário atribuir ação a uma pessoa; por padrão, a atividade é atribuída ao app.
- **Quem instala:** a instalação é decisão do administrador do cliente. O produto deve documentar as permissões pedidas antes da instalação.

### 3.3 Dados enviados ao provedor

- **Minimização:** enviar apenas o trecho do chamado e os arquivos citados no erro. Nunca o repositório inteiro.
- **Redação antes do envio:** obrigatória, já implementada (`RedactingDiagnosisModel`). A redação é heurística (lacuna L3).
- **Retenção no provedor:** o operador escolhe o provedor e deve conhecer a retenção dele. Para clientes com dados sensíveis, o produto oferece modelo local (Ollama, `src/adapters/llm/localProvider.ts`), que usa o mesmo redator e não exige chave. Se a URL do Ollama apontar para outra máquina, os dados saem da máquina local.
- **Requisições à OpenAI com `store: false`**, já implementado.
- **Sem registro do conteúdo:** logs contêm contagens e identificadores, não texto de chamado nem código.

### 3.4 Dados pessoais do operador e dos usuários finais (LGPD)

- Quando o HexaTriage processa dados pessoais por conta de um cliente, o papel do produto pode ser de **operador**, e o cliente é o **controlador**. Isso exige contrato de tratamento de dados com o cliente e, para o serviço hospedado, uma avaliação formal de adequação.
- Os provedores de modelo são **suboperadores**. Antes de o serviço hospedado existir, é preciso revisar os DPAs dos provedores (o da Anthropic foi referenciado, mas não lido aqui).
- **Esta seção não é aconselhamento jurídico.** Deve ser revisada por advogado antes do lançamento do serviço hospedado.

### 3.5 Para o usuário final (quem entrega dados ao produto)

O produto deve, antes de pedir qualquer credencial, informar em linguagem simples:

- qual credencial é pedida e para quê;
- qual provedor recebe os dados e qual é a política de retenção dele (com link);
- que a redação de dados pessoais é heurística;
- como revogar o acesso (desligar a chave no provedor e remover a instalação do GitHub App).

## 4. Itens que ainda não foram verificados

| Item | Por que importa | Como verificar |
| :--- | :--- | :--- |
| Trecho de 80 mil a 170 mil do SIWC | Pode conter regras de retenção, `resource.invoke` e cobrança | Ler esse trecho de forma verbatim (o trecho final, de 170 mil a 227 mil, já foi lido e não as contém) |
| DPA da Anthropic | Define retenção e suboperadores | Ler o DPA no site oficial da Anthropic |
| Consumer Terms da Anthropic | Lidos em 3 de dezembro de 2026: proíbem acesso automatizado sem chave de API | Concluído nesta etapa |
| Proibição explícita de OAuth de assinatura pela Anthropic | Não aparece nos Consumer Terms nem na página de autenticação; a regra de acesso automatizado aparece | Confirmar com a Anthropic |
| Escopo `chatgpt.tokens.use.direct` | Uma fonte aponta inconsistência entre a documentação e o metadado de descoberta | Consultar o endpoint de descoberta oficial da OpenAI |
| Quem pode instalar a GitHub App | Define a responsabilidade pela concessão de acesso | Consultar a documentação de organizações e a política do cliente |
| Retenção e ZDR da Anthropic | Não confirmada na página de comércio | Confirmar no DPA e com o time comercial da Anthropic |

## 5. Decisão

1. **Manter BYOK** como único caminho de provedor de modelo.
2. **Não implementar OAuth de assinatura** nem para OpenAI nem para Anthropic nesta etapa.
3. **Avaliar SIWC da OpenAI apenas para a edição open source self-hosted**, depois de confirmar elegibilidade com o formulário oficial; não para o serviço hospedado pago.
4. **Antes de lançar o serviço hospedado:** revisão jurídica (LGPD e termos), DPAs dos provedores e implementação de cofre de chaves por cliente.
5. **Acesso ao GitHub:** GitHub App com permissões mínimas, a partir da fase 4.
