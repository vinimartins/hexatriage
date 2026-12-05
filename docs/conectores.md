# Conectores MCP: como ligar um sistema ao HexaTriage

Um **conector** é um servidor [MCP](https://modelcontextprotocol.io) que expõe os chamados de um sistema para a triagem do HexaTriage. O HexaTriage não conhece o seu sistema: ele conhece apenas o contrato abaixo. Qualquer sistema que cumpra o contrato pode ser conectado, sem alterar o código do HexaTriage.

## Contrato

O conector deve expor duas ferramentas, somente leitura:

| Ferramenta | Entrada | Saída |
| :--- | :--- | :--- |
| `listar_*` (nome livre) | `{ limite?: number }` | Uma lista de chamados, diretamente ou dentro de um campo (por exemplo `{ "chamados": [...] }`) |
| `ver_*` (nome livre) | `{ <idArgument>: string }`, por padrão `{ id }` | Um chamado |

Cada chamado precisa de três campos, que podem ter qualquer nome, desde que você os informe no mapeamento:

- **identificador** (texto ou número, único);
- **título** (texto não vazio);
- **descrição** (texto; opcional, usa o título se faltar).

A resposta pode vir em `structuredContent` ou como um bloco de texto com JSON. Erros devem vir com `isError: true`.

## Configuração

O arquivo de configuração descreve como iniciar o conector e como ler a resposta:

```json
{
  "connector": {
    "command": "node",
    "args": ["--import", "tsx", "connectors/exemplo-json/server.ts", "chamados.json"],
    "env": {}
  },
  "mcp": {
    "listTool": "listar_chamados",
    "getTool": "ver_chamado",
    "idArgument": "id",
    "listPath": "chamados",
    "fields": { "id": "id", "title": "titulo", "description": "descricao" }
  }
}
```

- `fields` aceita caminhos pontuados, como `"detalhe.texto"`, para campos aninhados.
- `env` recebe apenas variáveis que o conector precisa. Segredos ficam no ambiente do operador, nunca no arquivo versionado. O HexaTriage repassa ao conector somente `PATH`, `HOME` e `LANG`, além do que estiver em `env`.

## Passo a passo para conectar um sistema

1. **Copie o exemplo.** Use `connectors/exemplo-json/` como ponto de partida.
2. **Troque a fonte de dados.** Em `server.ts`, substitua a leitura do arquivo pela chamada à API do seu sistema. Mantenha os nomes das ferramentas e o formato de saída.
3. **Limite as entradas.** Todo parâmetro `limite` e todo identificador devem ter máximo, como no exemplo (`.max(50)`, `.max(200)`).
4. **Escreva a configuração** com os nomes das suas ferramentas e o mapeamento dos campos.
5. **Verifique a conexão:**

   ```bash
   npm run conector:check -- caminho/para/hexatriage.config.json
   ```

   A saída mostra se a listagem e a busca funcionaram e qual chamado foi lido como exemplo. Saída de código 0 significa que o conector está pronto.

## Regras de segurança

- **Somente leitura.** O contrato não prevê escrita. Um conector que altera chamados fica fora do escopo atual do HexaTriage.
- **Conteúdo do chamado é não confiável.** Títulos e descrições podem conter instruções escritas por terceiros (prompt injection). A triagem trata esse conteúdo como dado, nunca como instrução.
- **Sem segredos no código.** Credenciais entram por variáveis de ambiente do processo do conector.
- **Sem registro de dados pessoais.** O conector não deve escrever o conteúdo dos chamados em log. A redação de dados sensíveis (`src/oss/piiRedactor.ts`) é heurística e não substitui essa regra.
- **Limites explícitos.** Listagens com máximo de itens e buscas com identificador de tamanho limitado.

## O que ainda não existe

- Escrita de volta (registrar a triagem no sistema de origem). Depende de aprovação explícita por sistema.
- Fila contínua de chamados. Hoje a triagem é disparada por busca ou listagem sob demanda.
- Autenticação de conectores remotos (HTTP). O transporte atual é stdio, em processo local.

## Exemplo de referência

`connectors/exemplo-json/` contém o conector de referência e um arquivo de chamados de exemplo, com dados fictícios. Ele existe para testar o caminho completo e para servir de modelo, não para uso em produção.
