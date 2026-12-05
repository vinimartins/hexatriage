// Triagem de chamados de um conector MCP: lista, classifica por regras e gera relatório em Markdown.
// Somente leitura no sistema de origem. Não altera chamados nem abre PR.
//
// Uso: npm run triagem -- <config.json> [--limite=20] [--saida=relatorio.md]

import { readFileSync, writeFileSync } from 'node:fs';
import { connectStdioToolCaller } from '../src/adapters/mcp/stdioToolCaller';
import { McpTicketSource } from '../src/adapters/mcp/mcpTicketSource';
import { validateConnectorConfig, ConnectorCheckConfig } from '../src/adapters/mcp/connectorCheck';
import { classifyTicket } from '../src/core/domain/triageClassification';
import { renderTriageReport, TriagedTicket } from '../src/core/domain/triageReport';

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 50;

function readOption(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

async function main(): Promise<number> {
  const configPath = process.argv[2];
  if (!configPath || configPath.startsWith('--')) {
    console.error('Uso: triagem <config.json> [--limite=20] [--saida=relatorio.md]');
    return 2;
  }

  const limiteRaw = readOption('limite');
  const limite = limiteRaw === undefined ? LIMITE_PADRAO : Number(limiteRaw);
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO) {
    console.error(`--limite precisa ser um inteiro entre 1 e ${LIMITE_MAXIMO}.`);
    return 2;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch {
    console.error(`Não foi possível ler o JSON em ${configPath}.`);
    return 2;
  }
  const problems = validateConnectorConfig(raw);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`configuração: ${problem}`);
    return 2;
  }
  const config = raw as ConnectorCheckConfig;

  const connection = await connectStdioToolCaller({
    command: config.connector.command,
    args: config.connector.args,
    env: config.connector.env,
  });
  try {
    const tickets = await new McpTicketSource(connection, config.mcp).listTickets(limite);
    const triaged: TriagedTicket[] = tickets.map((ticket) => ({
      ticket,
      classification: classifyTicket(ticket),
    }));
    const report = renderTriageReport(triaged, new Date().toISOString());

    const saida = readOption('saida');
    if (saida) {
      writeFileSync(saida, report, 'utf8');
      console.log(`Relatório gravado em ${saida} (${triaged.length} chamado(s)).`);
    } else {
      process.stdout.write(report);
    }
    return 0;
  } catch (error) {
    console.error(`Falha na triagem: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
    return 1;
  } finally {
    await connection.close();
  }
}

main().then((code) => process.exit(code));
