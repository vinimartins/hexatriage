// Verifica um conector MCP antes de ligá-lo à triagem.
// Uso: npm run conector:check -- connectors/exemplo-json/hexatriage.config.json

import { readFileSync } from 'node:fs';
import { connectStdioToolCaller } from '../src/adapters/mcp/stdioToolCaller';
import {
  runConnectorCheck,
  validateConnectorConfig,
  ConnectorCheckConfig,
} from '../src/adapters/mcp/connectorCheck';

async function main(): Promise<number> {
  const path = process.argv[2];
  if (!path) {
    console.error('Uso: conector-check <arquivo-de-configuracao.json>');
    return 2;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    console.error(`Não foi possível ler o JSON em ${path}.`);
    return 2;
  }

  const problems = validateConnectorConfig(raw);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`configuração: ${problem}`);
    return 2;
  }

  const config = raw as ConnectorCheckConfig;
  let connection;
  try {
    connection = await connectStdioToolCaller({
      command: config.connector.command,
      args: config.connector.args,
      env: config.connector.env,
    });
  } catch (error) {
    console.error(`Falha ao iniciar o conector: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
    return 1;
  }

  try {
    const report = await runConnectorCheck(connection, config.mcp);
    for (const step of report.steps) {
      console.log(`${step.ok ? 'OK ' : 'ERRO'} ${step.name}: ${step.detail}`);
    }
    if (report.sample) {
      console.log(`Exemplo: ${report.sample.id} · ${report.sample.title}`);
    }
    console.log(report.ok ? 'Conector pronto para a triagem.' : 'Conector NÃO está pronto. Corrija os erros acima.');
    return report.ok ? 0 : 1;
  } finally {
    await connection.close();
  }
}

main().then((code) => process.exit(code));
