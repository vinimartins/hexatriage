// Triagem ITIL multiagente das issues de um repositório GitHub.
//
//   npm run triagem:itil -- <config.json>                      painel da fila, por regras, sem modelo
//   npm run triagem:itil -- <config.json> --agentes            agentes nos próximos chamados da fila
//   npm run triagem:itil -- <config.json> --issues 12,34       agentes nos chamados indicados
//   npm run triagem:itil -- <config.json> --publicar 12,34 --confirmar   comenta dossiês já revisados
//   npm run triagem:itil -- <config.json> --missao 12          pedido pronto para o SMITH, sem modelo e sem envio
//
// Triar nunca escreve no GitHub. Publicar é um comando à parte e só usa dossiês já gravados.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BuscaGit, gitNoDiretorio } from '../src/adapters/codigo/buscaGit';
import { GitHubIssues } from '../src/adapters/github/githubIssues';
import { ModelBudget } from '../src/adapters/llm/budget';
import { limitsFromEnv } from '../src/adapters/llm/limits';
import { createCompletionModel, selecaoDoN1, selectionFromEnv } from '../src/adapters/llm/modelFactory';
import { METAS_PADRAO, type ChamadoComComentarios, type ChamadoItil, type GatilhoDeAprovacao } from '../src/core/domain/classificacaoItil';
import {
  candidatosAosAgentes,
  classificarFila,
  NOME_SITUACAO,
  renderDossie,
  renderPainel,
  type LinhaDaFila,
  type Metas,
} from '../src/core/usecases/relatorioItil';
import { triarItil, type Dossie } from '../src/core/usecases/triarItil';
import { pedidoDeMissao } from '../src/core/usecases/pedidoDeMissao';
import { INSTRUCAO_N1 } from '../src/core/domain/agentesItil';
import { redactSensitiveData } from '../src/oss/piiRedactor';
import type { TurnoDeAgente } from '../src/core/ports/itilPorts';
import { lerArgumento } from './args';

export interface ConfigItil {
  repositorio: { owner: string; repo: string };
  codigo: { diretorio: string; ref: string; ignorar: string[] };
  saida: string;
  limite: number;
  rotulosDeImpedimento: string[];
  aprovacoes: GatilhoDeAprovacao[];
  metas: Metas;
}

type Registro = Record<string, unknown>;
const ehRegistro = (v: unknown): v is Registro => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const ehTexto = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** Valida tudo antes de qualquer rede. Caminhos relativos partem da pasta do arquivo de configuração. */
export function lerConfigItil(bruto: unknown, pasta: string): ConfigItil {
  const problemas: string[] = [];
  const raiz = ehRegistro(bruto) ? bruto : {};
  const repo = ehRegistro(raiz.repositorio) ? raiz.repositorio : {};
  const codigo = ehRegistro(raiz.codigo) ? raiz.codigo : {};
  const texto = (v: unknown, nome: string): string => {
    if (ehTexto(v)) return v.trim();
    problemas.push(`${nome} é obrigatório`);
    return '';
  };
  const textos = (v: unknown, nome: string): string[] => {
    if (v === undefined) return [];
    if (Array.isArray(v) && v.every(ehTexto)) return v;
    problemas.push(`${nome} precisa ser lista de textos`);
    return [];
  };

  const limite = raiz.limite ?? 3;
  if (!Number.isInteger(limite) || (limite as number) < 1 || (limite as number) > 20) {
    problemas.push('limite precisa ser inteiro de 1 a 20');
  }
  const aprovacoes = raiz.aprovacoes ?? [];
  if (!Array.isArray(aprovacoes) || !aprovacoes.every((a) => ehRegistro(a) && ehTexto(a.caminhoContem) && ehTexto(a.motivo))) {
    problemas.push('aprovacoes precisa ser lista de { caminhoContem, motivo }');
  }
  const metas = { ...METAS_PADRAO };
  for (const [prioridade, meta] of Object.entries(ehRegistro(raiz.metas) ? raiz.metas : {})) {
    const valida = ehRegistro(meta) && [meta.respostaHoras, meta.solucaoHoras].every((h) => typeof h === 'number' && h > 0);
    if (!(prioridade in METAS_PADRAO) || !valida) problemas.push(`metas.${prioridade} inválida`);
    else metas[prioridade as keyof Metas] = meta as unknown as Metas['P0'];
  }
  const config: ConfigItil = {
    repositorio: { owner: texto(repo.owner, 'repositorio.owner'), repo: texto(repo.repo, 'repositorio.repo') },
    codigo: {
      diretorio: resolve(pasta, texto(codigo.diretorio, 'codigo.diretorio')),
      ref: texto(codigo.ref, 'codigo.ref'),
      ignorar: textos(codigo.ignorar, 'codigo.ignorar'),
    },
    saida: resolve(pasta, texto(raiz.saida, 'saida')),
    limite: limite as number,
    rotulosDeImpedimento: textos(raiz.rotulosDeImpedimento, 'rotulosDeImpedimento'),
    aprovacoes: aprovacoes as GatilhoDeAprovacao[],
    metas,
  };
  if (problemas.length > 0) throw new Error(`Configuração inválida: ${problemas.join('; ')}.`);
  return config;
}

export function lerNumeros(valor: string): number[] {
  const numeros = valor.split(',').map((n) => Number(n.trim().replace(/^#/, '')));
  if (!numeros.every((n) => Number.isInteger(n) && n > 0)) throw new Error('Informe números de issue separados por vírgula.');
  return [...new Set(numeros)];
}

interface Registrado {
  impressao: string;
  geradoEm: string;
  dossie: Dossie;
}

/** Muda quando o texto ou os comentários mudam; reexecutar sem mudança não gasta modelo. */
export function impressaoDoChamado(chamado: Pick<ChamadoComComentarios, 'titulo' | 'corpo' | 'comentarios'>): string {
  const partes = [chamado.titulo, chamado.corpo, ...chamado.comentarios.map((c) => c.corpo)];
  return createHash('sha256').update(partes.join('\n')).digest('hex').slice(0, 16);
}

/**
 * Guarda cada resposta até o dossiê ficar pronto. Se a cota acabar no meio, a próxima execução
 * repete de graça os turnos já respondidos; qualquer mudança no chamado ou no código gera outra chave.
 */
export function comRetomada(agente: TurnoDeAgente, pasta: string): TurnoDeAgente {
  return async (instrucao, dados) => {
    const chave = createHash('sha256').update(`${instrucao}\0${dados}`).digest('hex');
    const arquivo = join(pasta, `${chave}.txt`);
    if (existsSync(arquivo)) return readFileSync(arquivo, 'utf8');
    const resposta = await agente(instrucao, dados);
    mkdirSync(pasta, { recursive: true, mode: 0o700 });
    gravar(arquivo, resposta);
    return resposta;
  };
}

function lerRegistrados(saida: string): Map<number, Registrado> {
  const arquivos = existsSync(saida) ? readdirSync(saida).filter((n) => /^issue-\d+\.json$/.test(n)) : [];
  return new Map(
    arquivos.map((nome) => {
      const registro = JSON.parse(readFileSync(join(saida, nome), 'utf8')) as Registrado;
      return [registro.dossie.numero, registro];
    })
  );
}

function tokenDoGitHub(): string {
  const doAmbiente = process.env.GITHUB_TOKEN?.trim();
  if (doAmbiente) return doAmbiente;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error('Sem acesso ao GitHub: rode `gh auth login` ou defina GITHUB_TOKEN.');
  }
}

const mascarar = (texto: string) => redactSensitiveData(texto).redactedText;
const gravar = (arquivo: string, conteudo: string) => writeFileSync(arquivo, conteudo, { mode: 0o600 });
const MAX_FALHAS_SEGUIDAS = 2;
const EM_PARALELO = 3;

async function publicar(numeros: number[], confirmar: boolean, saida: string, issues: GitHubIssues): Promise<void> {
  const registrados = lerRegistrados(saida);
  const faltando = numeros.filter((n) => !registrados.has(n));
  if (faltando.length > 0) throw new Error(`Sem dossiê gravado para: ${faltando.join(', ')}.`);
  if (!confirmar) {
    console.log(`Seriam comentadas as issues ${numeros.join(', ')}. Para publicar, repita com --confirmar.`);
    return;
  }
  for (const numero of numeros) {
    const markdown = readFileSync(join(saida, `issue-${numero}.md`), 'utf8');
    const { url, atualizado } = await issues.publicarDossie(numero, mascarar(markdown));
    console.log(`#${numero}: comentário ${atualizado ? 'atualizado' : 'criado'} em ${url}`);
  }
}

/** Confere que o dossiê ainda vale e que ninguém começou o trabalho antes de gerar o pedido. */
async function gerarMissoes(numeros: number[], fila: LinhaDaFila[], saida: string, issues: GitHubIssues): Promise<void> {
  const registrados = lerRegistrados(saida);
  for (const numero of numeros) {
    const linha = fila.find((l) => l.chamado.numero === numero);
    const registrado = registrados.get(numero);
    if (!linha) throw new Error(`#${numero} não está entre as issues abertas.`);
    if (!registrado) throw new Error(`Sem dossiê gravado para #${numero}.`);
    if (linha.emAndamento.length > 0) throw new Error(`#${numero} já tem PR aberto: ${linha.emAndamento.map((n) => `#${n}`).join(', ')}.`);
    const impressao = impressaoDoChamado({ ...linha.chamado, comentarios: await issues.comentarios(numero) });
    if (impressao !== registrado.impressao) throw new Error(`#${numero} mudou depois do dossiê: rode --issues ${numero} antes.`);
    const { pedido, retiradas } = pedidoDeMissao(linha.chamado, registrado.dossie, impressao);
    for (const linhaRetirada of retiradas) console.error(`#${numero}: linha fora do pedido, porque o SMITH recusa: ${mascarar(linhaRetirada)}`);
    const arquivo = join(saida, `missao-${numero}.json`);
    const seguro = { ...pedido, objetivo: mascarar(pedido.objetivo), criteriosAceite: pedido.criteriosAceite.map(mascarar) };
    gravar(arquivo, `${JSON.stringify(seguro, null, 2)}\n`);
    console.log(`#${numero}: pedido em ${arquivo}. Nada foi enviado ao SMITH.`);
  }
}

async function executarAgentes(alvos: ChamadoComComentarios[], abertos: ChamadoItil[], config: ConfigItil, refazer: boolean): Promise<boolean> {
  const limites = limitsFromEnv(process.env);
  const orcamento = new ModelBudget({ maxCalls: limites.maxCalls, maxTotalTokens: limites.maxTotalTokens });
  const consumo = { n1: 0, demais: 0 };
  const criar = (selecao: ReturnType<typeof selectionFromEnv>, papel: keyof typeof consumo) => createCompletionModel(selecao, {
    budget: orcamento,
    onUsage: (uso) => (consumo[papel] += uso.inputTokens + uso.outputTokens),
    // Os padrões dos provedores (1.024 tokens, 60 s) são de diagnóstico curto e cortariam uma solução.
    limit: { timeoutMs: limites.timeoutMs ?? 300_000, maxOutputTokens: limites.maxOutputTokens ?? 8_000 },
  });
  const principal = selectionFromEnv(process.env);
  const modelo = criar(principal, 'demais');
  const modeloN1 = criar(selecaoDoN1(process.env, principal), 'n1');
  const codigo = new BuscaGit(gitNoDiretorio(config.codigo.diretorio), config.codigo);
  const fila = [...alvos];
  let falhasSeguidas = 0;
  let houveFalha = false;
  const atender = async (): Promise<void> => {
    for (let chamado = fila.shift(); chamado; chamado = fila.shift()) {
      const { numero } = chamado;
      const turnos = join(config.saida, 'turnos', String(numero));
      if (refazer) rmSync(turnos, { recursive: true, force: true });
      try {
        const dossie = await triarItil(chamado, abertos, {
          agente: comRetomada((instrucao, dados) => (instrucao === INSTRUCAO_N1 ? modeloN1 : modelo).complete(instrucao, mascarar(dados)), turnos),
          codigo,
          gatilhos: config.aprovacoes,
          aoAvancar: (etapa) => console.error(`#${numero} ${etapa}`),
        });
        const registro: Registrado = { impressao: impressaoDoChamado(chamado), geradoEm: new Date().toISOString(), dossie };
        gravar(join(config.saida, `issue-${numero}.json`), `${JSON.stringify(registro, null, 2)}\n`);
        gravar(join(config.saida, `issue-${numero}.md`), mascarar(renderDossie(chamado, dossie, config.metas)));
        rmSync(turnos, { recursive: true, force: true });
        console.log(`#${numero}: ${NOME_SITUACAO[dossie.situacao]} (${dossie.prioridade})`);
        falhasSeguidas = 0;
      } catch (erro) {
        houveFalha = true;
        falhasSeguidas += 1;
        console.error(`#${numero}: falhou. ${erro instanceof Error ? erro.message : 'Erro desconhecido.'}`);
        if (falhasSeguidas >= MAX_FALHAS_SEGUIDAS && fila.length > 0) {
          console.error('Duas falhas seguidas: os chamados restantes ficam para a próxima execução.');
          fila.length = 0;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(EM_PARALELO, alvos.length) }, atender));
  const { calls, tokens } = orcamento.snapshot();
  console.error(`Consumo: ${calls} chamada(s) ao modelo, ${tokens} tokens (N1: ${consumo.n1}; demais agentes: ${consumo.demais}).`);
  return !houveFalha;
}

export async function main(argv: string[]): Promise<number> {
  const [arquivo] = argv;
  if (!arquivo || arquivo.startsWith('--')) {
    console.error('Uso: npm run triagem:itil -- <config.json> [--agentes | --issues 1,2] [--refazer] | --publicar 1,2 [--confirmar] | --missao 1');
    return 2;
  }
  const caminho = resolve(arquivo);
  const config = lerConfigItil(JSON.parse(readFileSync(caminho, 'utf8')), dirname(caminho));
  const issues = new GitHubIssues(config.repositorio.owner, config.repositorio.repo, tokenDoGitHub());
  mkdirSync(config.saida, { recursive: true, mode: 0o700 });

  const aPublicar = lerArgumento(argv, '--publicar');
  if (aPublicar) {
    await publicar(lerNumeros(aPublicar), argv.includes('--confirmar'), config.saida, issues);
    return 0;
  }

  const abertos = await issues.abertos();
  const fila = classificarFila(abertos, config.rotulosDeImpedimento, await issues.pullRequestsAbertos());
  const paraMissao = lerArgumento(argv, '--missao');
  if (paraMissao) {
    await gerarMissoes(lerNumeros(paraMissao), fila, config.saida, issues);
    return 0;
  }
  const indicados = lerArgumento(argv, '--issues');
  let sucesso = true;
  if (indicados || argv.includes('--agentes')) {
    const registrados = lerRegistrados(config.saida);
    const refazer = argv.includes('--refazer');
    let candidatos = candidatosAosAgentes(fila);
    let limite = config.limite;
    if (indicados) {
      const numeros = lerNumeros(indicados);
      const fechados = numeros.filter((n) => !abertos.some((c) => c.numero === n));
      if (fechados.length > 0) throw new Error(`Não estão entre as issues abertas: ${fechados.join(', ')}.`);
      candidatos = abertos.filter((c) => numeros.includes(c.numero));
      limite = candidatos.length;
    }
    // Um pedido à API por candidato, só até completar o lote.
    const alvos: ChamadoComComentarios[] = [];
    for (const candidato of candidatos) {
      if (alvos.length >= limite) break;
      const completo = { ...candidato, comentarios: await issues.comentarios(candidato.numero) };
      if (refazer || registrados.get(candidato.numero)?.impressao !== impressaoDoChamado(completo)) alvos.push(completo);
    }
    if (alvos.length === 0) console.log('Nada a refazer: os dossiês já correspondem ao texto e aos comentários atuais das issues.');
    else sucesso = await executarAgentes(alvos, abertos, config, refazer);
  }

  const numerosAbertos = new Set(abertos.map((c) => c.numero));
  const dossies = [...lerRegistrados(config.saida).values()].map((r) => r.dossie).filter((d) => numerosAbertos.has(d.numero));
  const painel = join(config.saida, 'painel.md');
  gravar(
    painel,
    mascarar(
      renderPainel({
        repositorio: `${config.repositorio.owner}/${config.repositorio.repo}`,
        geradoEm: new Date(),
        fila,
        dossies: dossies.sort((a, b) => a.prioridade.localeCompare(b.prioridade) || a.numero - b.numero),
        metas: config.metas,
      })
    )
  );
  console.log(`${fila.length} chamados na fila. Painel: ${painel}`);
  return sucesso ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2))
    .then((codigo) => (process.exitCode = codigo))
    .catch((erro: unknown) => {
      console.error(erro instanceof Error ? erro.message : 'Falha desconhecida.');
      process.exitCode = 1;
    });
}
