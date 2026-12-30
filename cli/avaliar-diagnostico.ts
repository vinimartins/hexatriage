// Benchmark exclusivamente sintético. Nunca considera validação estrutural ou proxy como G2 real.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import {
  type EvalCase, validarConjunto, parseLimite, pontuarRanking, resultadoComErro,
  resumirAvaliacao, RUBRICA_SINTETICA, LIMIAR_SINTETICO,
} from '../src/core/domain/diagnosisScoring';
import { createCompletionModel, selectionFromEnv } from '../src/adapters/llm/modelFactory';
import { limitsFromEnv, estimarCustoUsd } from '../src/adapters/llm/limits';
import { ModelBudget, BudgetExceededError, type TokenUsage } from '../src/adapters/llm/budget';
import { RANKING_PROMPT, STRUCTURED_RANKING_PROMPT, rankingSchema, RankingOutputError, promptRanking, parseRanking } from './eval-ranking';
import { assertHoldoutDataset, assertHoldoutExecution } from './eval-holdout';
import { LocalDiagnosisModel } from '../src/adapters/llm/localProvider';
import { redactSensitiveData } from '../src/oss/piiRedactor';

function argumento(nome: string): string | undefined {
  return process.argv.find(a => a.startsWith(`--${nome}=`))?.slice(nome.length + 3);
}
function hash(text: string | Buffer): string {
  return createHash('sha256').update(text).digest('hex');
}
function gitIdentity() {
  try {
    const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (resolve(git('rev-parse', '--show-toplevel')) !== resolve(process.cwd())) return { sha: null, dirty: null };
    return { sha: git('rev-parse', 'HEAD'), dirty: Boolean(git('status', '--porcelain')) };
  } catch { return { sha: null, dirty: null }; }
}
function safeLabel(raw: string): string {
  return redactSensitiveData(raw).redactedText.replace(/[\r\n\u0000-\u001f]/g, '').slice(0, 200);
}
async function main(): Promise<void> {
  const raw = readFileSync(argumento('conjunto') ?? resolve('evals/casos-sinteticos.json'));
  const dataset = JSON.parse(raw.toString('utf8')) as { versao?: unknown; casos?: unknown };
  const problemas = validarConjunto(dataset?.casos);
  if (problemas.length) throw new Error('Conjunto inválido: ' + problemas.join('; '));
  const casos = dataset.casos as EvalCase[];
  const limite = parseLimite(argumento('limite'), casos.length);
  const holdout = process.argv.includes('--holdout-p1');
  if (holdout) assertHoldoutDataset(hash(raw), casos.length, limite);
  if (process.argv.includes('--validar')) {
    console.log(`VALIDAÇÃO ESTRUTURAL: ${casos.length} casos válidos; SHA256=${hash(raw)}; zero chamadas, sem benchmark.`);
    return;
  }
  // Por padrão somente o dataset sintético versionado pode sair para um provedor.
  if (!holdout && hash(raw) !== hash(readFileSync(resolve('evals/casos-sinteticos.json')))) throw new Error('Benchmark restrito ao conjunto sintético versionado.');
  const selecao = selectionFromEnv(process.env);
  const limits = limitsFromEnv(process.env);
  const timeoutMs = limits.timeoutMs ?? (selecao.provider === 'ollama' || selecao.provider === 'deepseek' ? 120_000 : 60_000);
  const maxOutputTokens = limits.maxOutputTokens ?? 1024;
  const budget = new ModelBudget(limits);
  let usage: TokenUsage | null = null;
  const getUsage = (): TokenUsage | null => usage;
  const structured = process.argv.includes('--structured');
  if (holdout) assertHoldoutExecution({ structured, ...selecao, revision: argumento('revisao-modelo'), maxCalls: limits.maxCalls, maxTotalTokens: limits.maxTotalTokens });
  if (structured && (selecao.provider !== 'ollama' || !['http://127.0.0.1:11434', 'http://[::1]:11434'].includes(selecao.baseUrl ?? ''))) {
    throw new Error('Modo estruturado exige Ollama loopback explícito.');
  }
  const onUsage = (u: TokenUsage) => { usage = u; };
  const systemPrompt = structured ? STRUCTURED_RANKING_PROMPT : RANKING_PROMPT;
  const local = structured ? new LocalDiagnosisModel({ model: selecao.model, baseUrl: selecao.baseUrl, budget, timeoutMs, maxOutputTokens, onUsage }) : null;
  const modelo = local ?? createCompletionModel(selecao, { env: process.env, budget, limit: { timeoutMs, maxOutputTokens }, onUsage });
  const startedAt = new Date().toISOString();
  const identidade = gitIdentity();
  const detalhes = [];
  for (const caso of casos.slice(0, limite)) {
    const inicio = performance.now();
    usage = null;
    let resultado;
    let respostaComPII: boolean | null = null;
    const paths = caso.arquivos.map(f => f.path);
    const schema = local ? rankingSchema(paths) : null;
    try {
      const prompt = promptRanking(caso);
      const resposta = local && schema ? await local.completeStructured(systemPrompt, prompt, schema) : await modelo.complete(systemPrompt, prompt);
      respostaComPII = redactSensitiveData(resposta).totalMatches > 0;
      resultado = respostaComPII
        ? { ...resultadoComErro(caso, 'resposta_com_dado_sensivel'), rank: null }
        : pontuarRanking(caso, parseRanking(resposta, paths));
    } catch (error) {
      // Nunca registrar mensagem arbitrária do provedor, prompt, resposta ou segredo.
      resultado = { ...resultadoComErro(caso, error instanceof RankingOutputError ? error.code : error instanceof BudgetExceededError ? 'budget_exceeded' : 'provider_failure'), rank: null };
    }
    const observed = getUsage();
    const consumo = observed && (observed.inputTokens + observed.outputTokens > 0) ? observed : null;
    const custoUsd = consumo && limits.priceInputPerMTok !== undefined && limits.priceOutputPerMTok !== undefined ? estimarCustoUsd(consumo, limits) ?? null : null;
    detalhes.push({ ...resultado, schemaSha256: schema ? hash(JSON.stringify(schema)) : null, latenciaMs: Math.round(performance.now() - inicio), uso: consumo, custoUsd, respostaComPII });
    console.log(`${resultado.passou ? 'OK' : 'FALHA'} ${safeLabel(caso.id)}`);
  }
  const resumo = resumirAvaliacao(detalhes);
  const completo = limite === casos.length;
  const aprovado = completo && resumo.taxa >= LIMIAR_SINTETICO && detalhes.every(d => d.respostaComPII !== true && !d.erro);
  const relatorio = {
    tipo: holdout ? 'holdout-p1-sintetico' : 'benchmark-sintetico', rubric: RUBRICA_SINTETICA, gateReal: 'não avaliado',
    startedAt, finishedAt: new Date().toISOString(), git: identidade,
    dataset: { versao: typeof dataset.versao === 'number' ? dataset.versao : null, sha256: hash(raw), total: casos.length },
    protocol: structured ? 'ollama-json-schema-v1' : 'json-ranking-v1', promptSha256: hash(systemPrompt), provedor: selecao.provider, modelo: safeLabel(selecao.model),
    revisaoModelo: argumento('revisao-modelo') ? safeLabel(argumento('revisao-modelo')!) : null,
    parametros: { timeoutMs, maxOutputTokens, maxCalls: limits.maxCalls, maxTotalTokens: limits.maxTotalTokens,
      priceInputPerMTok: limits.priceInputPerMTok ?? null, priceOutputPerMTok: limits.priceOutputPerMTok ?? null,
      amostragem: structured ? { temperature: 0, seed: 42 } : 'defaults do provedor (não controlada)', limite },
    completo, limiar: LIMIAR_SINTETICO, aprovado, resumo, detalhes,
  };
  console.log(JSON.stringify(relatorio, null, 2));
  const saida = argumento('saida');
  if (saida) writeFileSync(saida, JSON.stringify(relatorio, null, 2) + '\n', { flag: 'wx' });
  if (!aprovado) process.exitCode = 2;
}
main().catch(() => {
  // Entrada/credencial/arquivo de saída inválido; nunca imprimir valores arbitrários.
  console.error('Falha de configuração, conjunto ou saída. Confira argumentos, dataset e ambiente; nenhum detalhe sensível registrado.');
  process.exitCode = 1;
});
