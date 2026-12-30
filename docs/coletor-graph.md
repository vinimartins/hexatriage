# Coletor próprio do Microsoft Graph (alertas por e-mail)

Lê os alertas da Cloudflare direto da caixa do Outlook pelo Microsoft Graph,
pedindo os cabeçalhos da mensagem. Assim a triagem verifica o remetente pelo
`Authentication-Results` (DKIM/DMARC): aprovado sai como verificado,
reprovado é descartado. O conector `outlook-mail` não entrega esses
cabeçalhos; os alertas dele entram como "remetente não verificado".

## O que o coletor faz e o que não faz

- Só lê: permissão delegada `Mail.Read` (e `offline_access` para renovar).
  Não envia, não apaga, não move e não segue nenhum link do e-mail.
- Busca as mensagens recebidas nas últimas 48 h (`--graph-horas`), no máximo
  3 páginas de 50 por ciclo. Com o cron de 1 h são cerca de 24 leituras por
  dia, mais uma troca de token por ciclo.
- Em 429 ou qualquer erro do Graph, para o ciclo (sem retry). O erro mostra
  só o código HTTP e o código do erro, nunca token.
- O token só é enviado para `graph.microsoft.com`; um `@odata.nextLink`
  apontando para outro host interrompe o ciclo.
- Grava só o refresh token, num arquivo com permissão 600 fora do repositório
  (padrão `~/.config/hexatriage/graph-token.json`). A cada ciclo ele é trocado
  por um access token de 1 h e o refresh rotacionado é regravado.

## Passo 1: registrar o app no Entra ID (feito por quem é dono da caixa)

1. Em https://entra.microsoft.com, vá a **Aplicativos > Registros de aplicativo > Novo registro**.
2. Nome: `HexaTriage alertas`. Tipos de conta: escolha conforme a caixa:
   - conta pessoal (Outlook.com/Hotmail): "Contas pessoais da Microsoft" (tenant `consumers`);
   - conta corporativa: "Somente este diretório" (tenant = ID do diretório).
   Sem URI de redirecionamento.
3. Em **Autenticação**, ative **Permitir fluxos de clientes públicos** (necessário
   para o login por código de dispositivo). Não crie segredo nem certificado.
4. Em **Permissões de API**, adicione Microsoft Graph > Permissões delegadas >
   `Mail.Read` e `offline_access`.
5. Copie o **ID do aplicativo (cliente)**. Não é segredo, mas não precisa ir
   para o repositório.

## Passo 2: login único

```bash
GRAPH_CLIENT_ID=<id do app> GRAPH_TENANT=consumers npx tsx cli/graph-login.ts
```

O comando mostra um endereço e um código. Abra o endereço, digite o código,
entre com a conta da caixa e aceite a permissão de leitura. O refresh token é
gravado em `~/.config/hexatriage/graph-token.json` (ou em `--graph-token <arquivo>`).

## Passo 3: ciclo do serviço

```bash
GRAPH_CLIENT_ID=<id do app> GRAPH_TENANT=consumers \
  npx tsx cli/servico-alertas.ts --graph --spool <spool.jsonl> --estado <estado.json> --smith <registro.jsonl>
```

Erros comuns:

- `invalid_grant`: o refresh token expirou ou foi revogado (troca de senha,
  90 dias sem uso). Rode o `graph-login` de novo.
- `defina GRAPH_CLIENT_ID`: a variável não chegou ao processo do cron.
- HTTP 403 do Graph: a permissão `Mail.Read` não foi concedida ao app.

## Revogar

Apague o arquivo do token e remova o consentimento em
https://account.live.com/consent/Manage (conta pessoal) ou nos aplicativos
empresariais do Entra ID (conta corporativa).
