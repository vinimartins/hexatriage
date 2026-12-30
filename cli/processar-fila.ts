// Runtime da fila: liga o conector MCP, o modelo, o GitHub e a sandbox ao caso de uso `processarFila`.
// O padrão é `planejar` (não escreve no repositório). `executar` exige `--confirmar` e abre apenas rascunho.
//
// Uso:
//   GITHUB_TOKEN=... HEXATRIAGE_PROVIDER=ollama HEXATRIAGE_MODEL=qwen2.5-coder \
//     npm run processar-fila -- connectors/exemplo-json/fila.config.json
//
// Nenhuma chave é lida do arquivo de configuração nem impressa em log.

import { readFileSync } from 'node:fs';
import { pilotApproval } from './pilotApproval';
import { resolve } from 'node:path';
import { connectStdioToolCaller } from '../src/adapters/mcp/stdioToolCaller';
import { McpTicketSource } from '../src/adapters/mcp/mcpTicketSource';
import type { McpTicketSourceConfig } from '../src/adapters/mcp/mcpTicketSource';
import {
  ConnectorCheckConfig,
  validateConnectorConfig,
} from '../src/adapters/mcp/connectorCheck';
import { SentryIncidentTicketSource } from '../src/adapters/tickets/sentryIncidentTicketSource';
import { FilaArquivoJson } from '../src/adapters/fila/filaArquivoJson';
import { GitHubAdapter } from '../src/adapters/github/githubAdapter';
import { DockerSandboxOps } from '../src/adapters/sandbox/dockerSandbox';
import { SandboxRunner } from '../src/adapters/sandbox/sandboxRunner';
import type { SandboxCommand } from '../src/adapters/sandbox/sandboxRunner';
import {
  createModels,
  ModelSelection,
  selectionFromEnv,
} from '../src/adapters/llm/modelFactory';
import { ModelBudget } from '../src/adapters/llm/budget';
import { estimarCustoUsd, limitsFromEnv, RuntimeLimits } from '../src/adapters/llm/limits';
import { createLanguageModelPort } from '../src/adapters/llm/patchPort';
import { redactSensitiveData } from '../src/oss/piiRedactor';
import { processarFila, ModoDaCelula } from '../src/core/usecases/processarFila';
import type { TicketSourcePort } from '../src/core/ports/triagePorts';

export type FonteDeChamados =
  | {
      tipo: 'mcp';
      connector: ConnectorCheckConfig['connector'];
      mcp: McpTicketSourceConfig;
    }
  | { tipo: 'sentry-jsonl'; caminho: string };

export interface FilaConfig {
  tickets: FonteDeChamados;
  fila: {
    entrada: string;
    resultados: string;
  };
  repositorio: {
    owner: string;
    repo: string;
    baseRef?: string;
  };
  sandbox: {
    projectDir?: string;
    /** Verificações na ordem de execução: lint, typecheck, testes etc. */
    commands: SandboxCommand[];
    /** Forma antiga de uma verificação só; aceita quando `commands` está ausente. */
    testCommand?: string[];
    timeoutMs?: number;
    /** Tamanho máximo do snapshot do repositório, em MB. Padrão: 100. */
    maxSnapshotMb?: number;
  };
  modo: ModoDaCelula;
  limite: number;
}

export interface FilaConfigParseResult {
  config?: FilaConfig;
  problems: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function textoObrigatorio(value: unknown, nome: string, problems: string[]): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') {
    problems.push(`${nome} é obrigatório.`);
    return undefined;
  }
  return value.trim();
}

function parseFonte(raw: Record<string, unknown>, problems: string[]): FonteDeChamados | undefined {
  const tickets = raw.tickets;
  if (tickets === undefined) {
    // Forma anterior: connector e mcp no topo. Mantida para não quebrar configs existentes.
    const problemasLegado = validateConnectorConfig(raw);
    if (problemasLegado.length > 0) {
      problems.push(...problemasLegado);
      return undefined;
    }
    return {
      tipo: 'mcp',
      connector: (raw as unknown as ConnectorCheckConfig).connector,
      mcp: (raw as unknown as ConnectorCheckConfig).mcp,
    };
  }
  if (!isRecord(tickets)) {
    problems.push('tickets precisa ser um objeto.');
    return undefined;
  }
  if (tickets.tipo === 'sentry-jsonl') {
    const caminho = textoObrigatorio(tickets.caminho, 'tickets.caminho', problems);
    return caminho === undefined ? undefined : { tipo: 'sentry-jsonl', caminho };
  }
  if (tickets.tipo === 'mcp') {
    const problemasMcp = validateConnectorConfig(tickets);
    if (problemasMcp.length > 0) {
      problems.push(...problemasMcp);
      return undefined;
    }
    return {
      tipo: 'mcp',
      connector: (tickets as unknown as ConnectorCheckConfig).connector,
      mcp: (tickets as unknown as ConnectorCheckConfig).mcp,
    };
  }
  problems.push('tickets.tipo precisa ser "mcp" ou "sentry-jsonl".');
  return undefined;
}

/** Valida a configuração antes de qualquer conexão, leitura de fila ou chamada de modelo. */
/** Lê `sandbox.commands` ou a forma antiga `sandbox.testCommand`, sem aceitar as duas. */
function parseComandosDaSandbox(
  sandbox: Record<string, unknown>,
  problems: string[]
): SandboxCommand[] | undefined {
  if (sandbox.commands !== undefined && sandbox.testCommand !== undefined) {
    problems.push('Use sandbox.commands ou sandbox.testCommand, não os dois.');
    return undefined;
  }

  if (sandbox.commands !== undefined) {
    if (!Array.isArray(sandbox.commands) || sandbox.commands.length === 0) {
      problems.push('sandbox.commands precisa ser uma lista não vazia.');
      return undefined;
    }
    const comandos: SandboxCommand[] = [];
    sandbox.commands.forEach((item, indice) => {
      if (!isRecord(item)) {
        problems.push(`sandbox.commands[${indice}] precisa ser um objeto.`);
        return;
      }
      const nome = textoObrigatorio(item.name, `sandbox.commands[${indice}].name`, problems);
      const comando = item.command;
      if (
        !Array.isArray(comando) ||
        comando.length === 0 ||
        !comando.every((parte) => typeof parte === 'string' && parte.trim() !== '')
      ) {
        problems.push(`sandbox.commands[${indice}].command precisa ser uma lista não vazia de textos.`);
        return;
      }
      const timeout = item.timeoutMs;
      if (timeout !== undefined && (!Number.isInteger(timeout) || (timeout as number) < 1)) {
        problems.push(`sandbox.commands[${indice}].timeoutMs precisa ser um inteiro positivo.`);
        return;
      }
      comandos.push({
        name: nome as string,
        command: comando as string[],
        ...(typeof timeout === 'number' ? { timeoutMs: timeout } : {}),
      });
    });
    return comandos;
  }

  if (
    Array.isArray(sandbox.testCommand) &&
    sandbox.testCommand.length > 0 &&
    sandbox.testCommand.every((item) => typeof item === 'string' && item.trim() !== '')
  ) {
    return [{ name: 'testes', command: sandbox.testCommand as string[] }];
  }

  problems.push('sandbox.commands (ou sandbox.testCommand) precisa de ao menos um comando.');
  return undefined;
}

export function parseFilaConfig(raw: unknown): FilaConfigParseResult {
  if (!isRecord(raw)) {
    return { problems: ['A configuração deve ser um objeto JSON.'] };
  }
  const problems: string[] = [];
  const tickets = parseFonte(raw, problems);

  const fila = raw.fila;
  if (!isRecord(fila)) {
    problems.push('fila é obrigatório.');
  } else {
    textoObrigatorio(fila.entrada, 'fila.entrada', problems);
    textoObrigatorio(fila.resultados, 'fila.resultados', problems);
  }

  const repositorio = raw.repositorio;
  if (!isRecord(repositorio)) {
    problems.push('repositorio é obrigatório.');
  } else {
    textoObrigatorio(repositorio.owner, 'repositorio.owner', problems);
    textoObrigatorio(repositorio.repo, 'repositorio.repo', problems);
    if (repositorio.baseRef !== undefined && typeof repositorio.baseRef !== 'string') {
      problems.push('repositorio.baseRef precisa ser texto.');
    }
  }

  const sandbox = raw.sandbox;
  let comandosDaSandbox: SandboxCommand[] | undefined;
  if (!isRecord(sandbox)) {
    problems.push('sandbox é obrigatório.');
  } else {
    comandosDaSandbox = parseComandosDaSandbox(sandbox, problems);
    if (sandbox.projectDir !== undefined && typeof sandbox.projectDir !== 'string') {
      problems.push('sandbox.projectDir precisa ser texto.');
    }
    if (
      sandbox.timeoutMs !== undefined &&
      (!Number.isInteger(sandbox.timeoutMs) || (sandbox.timeoutMs as number) < 1)
    ) {
      problems.push('sandbox.timeoutMs precisa ser um inteiro positivo.');
    }
    const maxMb = sandbox.maxSnapshotMb;
    if (maxMb !== undefined && (!Number.isInteger(maxMb) || (maxMb as number) < 1 || (maxMb as number) > 1024)) {
      problems.push('sandbox.maxSnapshotMb precisa ser um inteiro entre 1 e 1024.');
    }
  }

  const modo = raw.modo ?? 'planejar';
  if (modo !== 'planejar' && modo !== 'executar') {
    problems.push('modo precisa ser "planejar" ou "executar".');
  }

  const limite = raw.limite ?? 1;
  if (!Number.isInteger(limite) || (limite as number) < 1 || (limite as number) > 20) {
    problems.push('limite precisa ser um inteiro entre 1 e 20.');
  }

  if (problems.length > 0) return { problems };

  return {
    problems: [],
    config: {
      tickets: tickets as FonteDeChamados,
      fila: {
        entrada: String((fila as Record<string, unknown>).entrada),
        resultados: String((fila as Record<string, unknown>).resultados),
      },
      repositorio: {
        owner: String((repositorio as Record<string, unknown>).owner),
        repo: String((repositorio as Record<string, unknown>).repo),
        ...(typeof (repositorio as Record<string, unknown>).baseRef === 'string'
          ? { baseRef: String((repositorio as Record<string, unknown>).baseRef) }
          : {}),
      },
      sandbox: {
        ...(typeof (sandbox as Record<string, unknown>).projectDir === 'string'
          ? { projectDir: String((sandbox as Record<string, unknown>).projectDir) }
          : {}),
        commands: comandosDaSandbox as SandboxCommand[],
        ...(typeof (sandbox as Record<string, unknown>).timeoutMs === 'number'
          ? { timeoutMs: (sandbox as { timeoutMs: number }).timeoutMs }
          : {}),
        ...(typeof (sandbox as Record<string, unknown>).maxSnapshotMb === 'number'
          ? { maxSnapshotMb: (sandbox as { maxSnapshotMb: number }).maxSnapshotMb }
          : {}),
      },
      modo: modo as ModoDaCelula,
      limite: limite as number,
    },
  };
}

function redator(): (texto: string) => string {
  return (texto: string) => redactSensitiveData(texto).redactedText;
}

async function main(): Promise<number> {
  const configPath = process.argv[2];
  if (!configPath || configPath.startsWith('--')) {
    console.error(
      'Uso: processar-fila <config.json> [--confirmar]\n' +
        'O modo padrão é "planejar"; "executar" exige --confirmar.'
    );
    return 2;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch {
    console.error(`Não foi possível ler o JSON em ${configPath}.`);
    return 2;
  }

  const { config, problems } = parseFilaConfig(raw);
  if (!config) {
    for (const problem of problems) console.error(`configuração: ${problem}`);
    return 2;
  }

  const pilotProblems=pilotApproval(config,process.argv,process.env);
  if(pilotProblems.length){for(const issue of pilotProblems)console.error(issue);return 2;}

  if (config.modo === 'executar' && !process.argv.includes('--confirmar')) {
    console.error('Modo "executar" escreve no GitHub. Repita com --confirmar para prosseguir.');
    return 2;
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.error('Defina GITHUB_TOKEN com permissão de leitura (e escrita, no modo executar).');
    return 2;
  }

  let selection: ModelSelection;
  let limits: RuntimeLimits;
  try {
    selection = selectionFromEnv(process.env);
    limits = limitsFromEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Configuração de modelo inválida.');
    return 2;
  }

  const budget = new ModelBudget({ maxCalls: limits.maxCalls, maxTotalTokens: limits.maxTotalTokens });
  const { diagnosis, complete } = createModels(selection, {
    budget,
    limit: limits,
    onUsage: (usage) => {
      const custo = estimarCustoUsd(usage, limits);
      console.error(
        JSON.stringify({
          event: 'model_usage',
          provider: selection.provider,
          model: selection.model,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          ...(custo === undefined ? {} : { estimatedCostUsd: custo }),
        })
      );
    },
    onRedaction: (event) => {
      console.error(
        JSON.stringify({
          event: 'pii_redacted',
          scope: event.scope,
          path: event.path,
          totalMatches: event.totalMatches,
          categories: event.categories,
        })
      );
    },
  });

  let connection: Awaited<ReturnType<typeof connectStdioToolCaller>> | undefined;
  let tickets: TicketSourcePort;
  if (config.tickets.tipo === 'mcp') {
    try {
      connection = await connectStdioToolCaller({
        command: config.tickets.connector.command,
        args: config.tickets.connector.args,
        env: config.tickets.connector.env,
      });
    } catch {
      console.error('Não foi possível iniciar o conector MCP.');
      return 2;
    }
    tickets = new McpTicketSource(connection, config.tickets.mcp);
  } else {
    tickets = new SentryIncidentTicketSource(config.tickets.caminho);
  }

  try {
    const configGithub = {
      owner: config.repositorio.owner,
      repo: config.repositorio.repo,
      token,
      defaultRef: config.repositorio.baseRef,
    };
    const baseSha = await new GitHubAdapter(configGithub).resolveBase();
    if(process.argv.includes('--piloto') && baseSha!==process.env.HEXATRIAGE_PILOT_BASE_SHA){
      console.error('SHA remoto diverge da autorização do piloto.');return 2;
    }
    const github = new GitHubAdapter({ ...configGithub, pinnedSha: baseSha });
    const redact = redator();
    const model = createLanguageModelPort({
      diagnoser: diagnosis,
      complete,
      redact,
    });
    const sandbox = new SandboxRunner(
      new DockerSandboxOps({
        projectDir: resolve(config.sandbox.projectDir ?? '.'),
        ...(config.sandbox.maxSnapshotMb ? { maxSnapshotBytes: config.sandbox.maxSnapshotMb * 1_000_000 } : {}),
      }),
      {
        commands: config.sandbox.commands,
        timeoutMs: config.sandbox.timeoutMs,
      }
    );

    const resultados = await processarFila({
      fila: new FilaArquivoJson(resolve(config.fila.entrada), resolve(config.fila.resultados)),
      limite: config.limite,
      modo: config.modo,
      deps: {
        tickets,
        repository: github,
        model,
        sandbox,
        pullRequests: github,
        redact,
        baseRef: config.repositorio.baseRef,
        baseSha,
      },
    });

    for (const resultado of resultados) {
      console.log(`${resultado.ticketId}\t${resultado.status}\t${resultado.detalhe}`);
    }
    const consumo = budget.snapshot();
    console.error(
      JSON.stringify({ event: 'model_budget', calls: consumo.calls, tokens: consumo.tokens })
    );
    return resultados.some((resultado) => resultado.status === 'erro') ? 1 : 0;
  } finally {
    await connection?.close();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename);

if (isDirectExecution) {
  main().then((code) => process.exit(code));
}
