// Modelo pelo Claude Code oficial instalado na máquina do operador, com o login dele.
// Uso local e individual: o HexaTriage não lê, guarda nem repassa credencial, e não deve oferecer
// este provedor a terceiros em serviço hospedado (docs/modelos.md). O processo roda sem ferramentas,
// sem MCP e fora do repositório: o agente só enxerga o texto enviado.

import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import type { Ticket } from '../../core/ports/triagePorts';
import type { ModelBudget, TokenUsage } from './budget';
import { buildDiagnosisPrompt, ContextFile, Diagnosis, parseDiagnosis, SYSTEM_PROMPT } from './diagnosisProtocol';
import type { CompletionModel } from './providers';
import type { DiagnosisModel } from './redactingModel';

export type ExecutarClaude = (
  args: string[],
  entrada: string,
  opcoes: { timeoutMs: number; env: NodeJS.ProcessEnv }
) => Promise<{ codigo: number | null; saida: string }>;

export interface ClaudeCodeOptions {
  model: string;
  env?: NodeJS.ProcessEnv;
  executar?: ExecutarClaude;
  timeoutMs?: number;
  onUsage?: (usage: TokenUsage) => void;
  budget?: ModelBudget;
}

const DEFAULT_TIMEOUT_MS = 300_000;
/** Só o necessário para achar o binário e o login. Chave de API fica de fora: evita cobrança avulsa. */
const VARIAVEIS_PERMITIDAS = ['HOME', 'PATH', 'USER', 'LANG', 'TMPDIR', 'CLAUDE_CONFIG_DIR'];

function executarClaude(binario: string): ExecutarClaude {
  return (args, entrada, { timeoutMs, env }) =>
    new Promise((resolve, reject) => {
      const processo = spawn(binario, args, {
        cwd: tmpdir(),
        env,
        stdio: ['pipe', 'pipe', 'ignore'],
        timeout: timeoutMs,
      });
      let saida = '';
      processo.stdout.setEncoding('utf8').on('data', (parte: string) => (saida += parte));
      processo.on('error', () => reject(new Error('Claude Code não encontrado. Instale-o e faça login com `claude`.')));
      processo.on('close', (codigo) => resolve({ codigo, saida }));
      processo.stdin.on('error', () => {}); // o processo pode encerrar antes de ler tudo; `close` relata a falha
      processo.stdin.end(entrada);
    });
}

export class ClaudeCodeModel implements DiagnosisModel, CompletionModel {
  private readonly executar: ExecutarClaude;
  private readonly env: NodeJS.ProcessEnv;

  constructor(private readonly options: ClaudeCodeOptions) {
    if (!options.model.trim() || options.model.startsWith('-')) throw new Error('Modelo do Claude Code é obrigatório.');
    const origem = options.env ?? process.env;
    this.executar = options.executar ?? executarClaude(origem.HEXATRIAGE_CLAUDE_BIN?.trim() || 'claude');
    this.env = Object.fromEntries(VARIAVEIS_PERMITIDAS.flatMap((n) => (origem[n] ? [[n, origem[n]]] : [])));
  }

  async diagnose(ticket: Ticket, files: ContextFile[]): Promise<Diagnosis> {
    const texto = await this.complete(SYSTEM_PROMPT, buildDiagnosisPrompt(ticket, files));
    return parseDiagnosis(texto, files.map((f) => f.path));
  }

  async complete(system: string, user: string): Promise<string> {
    this.options.budget?.beforeCall();
    const { codigo, saida } = await this.executar(
      [
        '-p',
        '--output-format', 'json',
        '--model', this.options.model,
        '--tools', '',
        '--strict-mcp-config',
        '--mcp-config', '{"mcpServers":{}}',
        '--setting-sources', '',
        '--no-session-persistence',
        '--system-prompt', system,
      ],
      user,
      { timeoutMs: this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS, env: this.env }
    );
    let dados: { is_error?: boolean; result?: unknown; api_error_status?: unknown; usage?: Record<string, unknown> };
    try {
      dados = JSON.parse(saida);
    } catch {
      throw new Error(`Claude Code encerrou sem resposta válida (código ${codigo ?? 'tempo esgotado'}).`);
    }
    const tokens = (campo: string) => (typeof dados.usage?.[campo] === 'number' ? (dados.usage[campo] as number) : 0);
    const uso = {
      inputTokens: tokens('input_tokens') + tokens('cache_creation_input_tokens') + tokens('cache_read_input_tokens'),
      outputTokens: tokens('output_tokens'),
    };
    this.options.onUsage?.(uso);
    this.options.budget?.record(uso);
    if (codigo !== 0 || dados.is_error || typeof dados.result !== 'string') {
      const status = typeof dados.api_error_status === 'number' ? `, HTTP ${dados.api_error_status}` : '';
      throw new Error(`Claude Code recusou a chamada (código ${codigo}${status}). Confira o login e a cota com \`claude\`.`);
    }
    return dados.result;
  }
}
