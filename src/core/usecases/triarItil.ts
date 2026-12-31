// Orquestração dos agentes ITIL para um chamado:
//   N1 classifica → N2 busca a causa no código → N3 projeta a solução → revisor aprova, pede ajuste ou escala.
// Só leitura: nenhuma porta de escrita entra aqui. O código decide prioridade, evidência válida e
// aprovações humanas; o modelo não consegue mudar essas três coisas.

import {
  bloco,
  conferirAndamento,
  conferirEvidencias,
  INSTRUCAO_N1,
  INSTRUCAO_N2,
  INSTRUCAO_N3,
  INSTRUCAO_REVISOR,
  lerRespostaN1,
  lerRespostaN2,
  lerRespostaN3,
  lerRespostaRevisor,
  RespostaInvalidaError,
  textoDosComentarios,
  type EvidenciaConferida,
  type RespostaN1,
  type RespostaN2,
  type RespostaN3,
  type RespostaRevisor,
} from '../domain/agentesItil';
import {
  aprovacoesExigidas,
  chamadosParecidos,
  prioridadeDaMatriz,
  prioridadeDeclarada,
  type ChamadoComComentarios,
  type ChamadoItil,
  type GatilhoDeAprovacao,
} from '../domain/classificacaoItil';
import type { TicketPriority } from '../domain/triageClassification';
import type { ArquivoEncontrado, BuscaDeCodigoPort, TurnoDeAgente } from '../ports/itilPorts';

export type SituacaoDoDossie = 'solucao_pronta' | 'precisa_decisao' | 'falta_informacao' | 'ja_atendido';

export interface Dossie {
  numero: number;
  situacao: SituacaoDoDossie;
  /** Por que o dossiê não está pronto para implementar. Vazio em `solucao_pronta`. */
  pendencias: string[];
  prioridade: TicketPriority;
  prioridadeDeclarada?: TicketPriority;
  n1: Omit<RespostaN1, 'andamento'> & { andamento: ReturnType<typeof conferirAndamento> };
  n2?: Omit<RespostaN2, 'evidencias'> & { evidencias: EvidenciaConferida[]; evidenciasDescartadas: number };
  n3?: RespostaN3;
  revisao?: RespostaRevisor;
  aprovacoes: string[];
  arquivosLidos: string[];
}

export interface DependenciasItil {
  agente: TurnoDeAgente;
  codigo: BuscaDeCodigoPort;
  gatilhos: GatilhoDeAprovacao[];
  /** Informado a cada etapa, para o operador acompanhar. */
  aoAvancar?: (etapa: string) => void;
}

const MAX_CORPO = 16_000;
const MAX_POR_ARQUIVO = 14_000;
/** Primeira leitura do N2. Se faltar prova, ele pede o que falta em vez de receber tudo de saída. */
const MAX_CONTEXTO_INICIAL = 36_000;
const MAX_CONTEXTO = 50_000;
/** N3 e revisor partem da causa já provada: só os arquivos dela, em volta dos trechos. */
const MAX_CONTEXTO_DA_SOLUCAO = 24_000;
const MAX_POR_ARQUIVO_DA_SOLUCAO = 8_000;
const MAX_ARQUIVOS = 8;
const MAX_POR_LEITURA = 6;
const MAX_LEITURAS_EXTRAS = 2;
const MAX_NA_LISTA = 60;
const MAX_REVISOES = 2;
const LINHAS_EM_VOLTA = 30;
/** Mais folga em volta da causa: é ali que a mudança será escrita. */
const LINHAS_EM_VOLTA_DA_CAUSA = 80;

/** Chama o agente e valida a resposta; uma resposta fora do contrato ganha uma segunda chance. */
async function turno<T>(agente: TurnoDeAgente, instrucao: string, dados: string, ler: (bruto: string) => T): Promise<T> {
  try {
    return ler(await agente(instrucao, dados));
  } catch (erro) {
    if (!(erro instanceof RespostaInvalidaError)) throw erro;
    return ler(await agente(instrucao, `${dados}\n\nA resposta anterior foi recusada. ${erro.message} Responda de novo no formato pedido.`));
  }
}

/** Textos do corpo com forma de caminho (arquivo ou pasta). Quem diz se existem é a busca de código. */
export function caminhosCitados(corpo: string): string[] {
  const semLinks = corpo.replace(/https?:\/\/\S+/g, ' ');
  const achados = semLinks.match(/(?:[\w.@-]+\/)+[\w.@-]*\w/g) ?? [];
  return [...new Set(achados)].slice(0, 40);
}

/** Arquivo inteiro quando cabe; senão, janelas em volta das linhas que citam os termos. */
export function recortar(conteudo: string, termos: string[], maximo: number, emVolta = LINHAS_EM_VOLTA): string {
  if (conteudo.length <= maximo) return conteudo;
  const linhas = conteudo.split('\n');
  const alvos = termos.map((t) => t.toLowerCase());
  const incluidas = new Set<number>();
  let tamanho = 0;
  const acertos = linhas.flatMap((l, i) => (alvos.some((a) => l.toLowerCase().includes(a)) ? [i] : []));
  for (const acerto of acertos.length > 0 ? acertos : [0]) {
    for (let i = Math.max(0, acerto - emVolta); i <= Math.min(linhas.length - 1, acerto + emVolta); i += 1) {
      if (incluidas.has(i)) continue;
      tamanho += linhas[i].length + 1;
      if (tamanho > maximo) break;
      incluidas.add(i);
    }
    if (tamanho > maximo) break;
  }
  const ordenadas = [...incluidas].sort((a, b) => a - b);
  return ordenadas
    .map((n, i) => (i === 0 || ordenadas[i - 1] !== n - 1 ? `[... a partir da linha ${n + 1} ...]\n${linhas[n]}` : linhas[n]))
    .join('\n');
}

function blocosDeCodigo(
  arquivos: ArquivoEncontrado[],
  termos: string[],
  maximo = MAX_CONTEXTO,
  porArquivo = MAX_POR_ARQUIVO,
  emVolta = LINHAS_EM_VOLTA
): string {
  let restante = maximo;
  const blocos: string[] = [];
  for (const arquivo of arquivos) {
    if (restante < 500) break;
    const recorte = recortar(arquivo.content, termos, Math.min(porArquivo, restante), emVolta);
    restante -= recorte.length;
    blocos.push(bloco('arquivo', recorte, ` caminho="${arquivo.path}"`));
  }
  return blocos.join('\n\n') || '(nenhum arquivo relevante encontrado no código)';
}

/** Contexto do N3 e do revisor: arquivos com evidência conferida primeiro, depois os demais afetados. */
export function codigoDaSolucao(arquivos: ArquivoEncontrado[], n2: Pick<RespostaN2, 'arquivosAfetados'> & { evidencias: EvidenciaConferida[] }, termos: string[]): string {
  const caminhos = [...new Set([...n2.evidencias.map((e) => e.arquivo), ...n2.arquivosAfetados])];
  const escolhidos = caminhos.flatMap((p) => arquivos.find((a) => a.path === p) ?? []);
  const trechos = n2.evidencias.map((e) => e.trecho.split('\n').map((l) => l.trim()).find((l) => l.length > 3) ?? '').filter(Boolean);
  const outros = arquivos.filter((a) => !escolhidos.includes(a)).map((a) => a.path);
  const blocos = blocosDeCodigo(escolhidos, trechos.length > 0 ? trechos : termos, MAX_CONTEXTO_DA_SOLUCAO, MAX_POR_ARQUIVO_DA_SOLUCAO, LINHAS_EM_VOLTA_DA_CAUSA);
  return outros.length > 0 ? `${blocos}\n\nArquivos lidos na análise e não mostrados aqui: ${outros.join(', ')}` : blocos;
}

export async function triarItil(chamado: ChamadoComComentarios, abertos: ChamadoItil[], deps: DependenciasItil): Promise<Dossie> {
  const avisar = deps.aoAvancar ?? (() => {});
  const comentarios = textoDosComentarios(chamado.comentarios);
  const citados = await deps.codigo.existentes(caminhosCitados(`${chamado.corpo}\n${comentarios}`));
  const dadosDoChamado = `${bloco(
    'chamado',
    `#${chamado.numero} ${chamado.titulo}\nRótulos: ${chamado.rotulos.join(', ') || 'nenhum'}\nAberto em: ${chamado.criadoEm}\n\n${chamado.corpo.slice(0, MAX_CORPO)}`
  )}\n\n${bloco('comentarios', comentarios)}`;
  const textoDoChamado = citados.length > 0
    ? `${dadosDoChamado}\n\nCaminhos citados no chamado que existem no repositório: ${citados.join(', ')}`
    : dadosDoChamado;

  avisar('N1 classificação');
  const parecidos = chamadosParecidos(chamado, abertos);
  const listaParecidos = parecidos.map((p) => `#${p.numero} ${p.titulo}`).join('\n') || '(nenhum)';
  const resposta = await turno(deps.agente, INSTRUCAO_N1, `${textoDoChamado}\n\n${bloco('parecidos', listaParecidos)}`, (bruto) =>
    lerRespostaN1(bruto, parecidos.map((p) => p.numero))
  );
  const n1 = { ...resposta, andamento: conferirAndamento(resposta.andamento, chamado.comentarios) };
  const base = {
    numero: chamado.numero,
    prioridade: prioridadeDaMatriz(n1.impacto, n1.urgencia),
    prioridadeDeclarada: prioridadeDeclarada(chamado),
    n1,
  };
  if (n1.andamento.estado === 'atendido') {
    return {
      ...base,
      situacao: 'ja_atendido',
      pendencias: ['Conferir a entrega registrada nos comentários e encerrar o chamado, ou reabrir o que faltar.'],
      aprovacoes: [],
      arquivosLidos: [],
    };
  }
  if (!n1.podeSeguir) {
    return { ...base, situacao: 'falta_informacao', pendencias: n1.informacaoFaltante, aprovacoes: [], arquivosLidos: [] };
  }

  avisar('N2 causa raiz');
  const termos = [...n1.termosDeBusca];
  let localizados = await deps.codigo.localizar([...citados, ...termos]);
  let arquivos = await deps.codigo.ler(localizados.slice(0, MAX_ARQUIVOS));
  const analisar = (final: boolean, maximo = MAX_CONTEXTO) => {
    const naoLidos = localizados.filter((p) => !arquivos.some((a) => a.path === p)).slice(0, MAX_NA_LISTA);
    const rodape = final
      ? 'Esta é a leitura final: conclua com o que há aqui. Em precisaVer, liste só o que ainda impede a prova.'
      : `Outros arquivos encontrados, ainda não lidos:\n${naoLidos.join('\n') || '(nenhum)'}`;
    return turno(
      deps.agente,
      INSTRUCAO_N2,
      `${textoDoChamado}\n\nClassificação N1: ${n1.pratica}. ${n1.resumo}\n\n${blocosDeCodigo(arquivos, termos, maximo)}\n\n${rodape}`,
      lerRespostaN2
    );
  };
  let respostaN2 = await analisar(false, MAX_CONTEXTO_INICIAL);
  for (let leitura = 1; leitura <= MAX_LEITURAS_EXTRAS && respostaN2.precisaVer.length > 0; leitura += 1) {
    avisar('N2 leitura complementar');
    termos.push(...respostaN2.precisaVer);
    const pedidos = await deps.codigo.localizar(respostaN2.precisaVer);
    const novos = await deps.codigo.ler(pedidos.filter((p) => !arquivos.some((a) => a.path === p)).slice(0, MAX_POR_LEITURA));
    if (novos.length === 0) break;
    // Os que sustentaram a análise anterior ficam; os demais cedem espaço aos pedidos agora.
    const usados = new Set([...respostaN2.arquivosAfetados, ...respostaN2.evidencias.map((e) => e.arquivo)]);
    arquivos = [...novos, ...arquivos.filter((a) => usados.has(a.path)), ...arquivos.filter((a) => !usados.has(a.path))];
    localizados = [...new Set([...pedidos, ...localizados])];
    respostaN2 = await analisar(leitura === MAX_LEITURAS_EXTRAS);
  }
  const { conferidas, descartadas } = conferirEvidencias(
    respostaN2.evidencias,
    new Map(arquivos.map((a) => [a.path, a.content]))
  );
  const n2 = {
    ...respostaN2,
    situacao: conferidas.length === 0 ? ('hipotese' as const) : respostaN2.situacao,
    evidencias: conferidas,
    evidenciasDescartadas: descartadas,
  };

  if (n2.evidencias.length === 0 || (n2.situacao === 'hipotese' && n2.confianca === 'baixa')) {
    // Sem causa sustentada, uma solução seria chute com aparência de projeto.
    return {
      ...base,
      situacao: 'precisa_decisao',
      pendencias: ['Causa raiz não localizada no código: investigar antes de projetar a solução.', ...n2.precisaVer.map((p) => `Falta ver: ${p}`)],
      n2,
      aprovacoes: [],
      arquivosLidos: arquivos.map((a) => a.path),
    };
  }

  const analise = bloco(
    'analise',
    JSON.stringify({ causaRaiz: n2.causaRaiz, situacao: n2.situacao, confianca: n2.confianca, evidencias: n2.evidencias, arquivosAfetados: n2.arquivosAfetados })
  );
  const codigo = codigoDaSolucao(arquivos, n2, termos);

  let n3: RespostaN3 | undefined;
  let revisao: RespostaRevisor | undefined;
  let inexistentes: string[] = [];
  for (let rodada = 0; rodada < MAX_REVISOES; rodada += 1) {
    avisar(rodada === 0 ? 'N3 solução' : 'N3 ajuste pedido pelo revisor');
    const retorno: string = n3 && revisao
      ? `\n\n${bloco('solucao', JSON.stringify(n3))}\n\n${bloco('objecoes', revisao.objecoes.join('\n'))}`
      : '';
    n3 = await turno(deps.agente, INSTRUCAO_N3, `${textoDoChamado}\n\n${analise}\n\n${codigo}${retorno}`, lerRespostaN3);

    inexistentes = [];
    for (const passo of n3.passos) {
      if (!passo.novo && !(await deps.codigo.existe(passo.arquivo))) inexistentes.push(passo.arquivo);
    }

    avisar('Revisão independente');
    revisao = await turno(
      deps.agente,
      INSTRUCAO_REVISOR,
      `${textoDoChamado}\n\n${analise}\n\n${bloco('solucao', JSON.stringify(n3))}\n\n${codigo}`,
      lerRespostaRevisor
    );
    if (inexistentes.length > 0 && revisao.veredito !== 'escalar') {
      revisao = {
        ...revisao,
        veredito: 'ajustar',
        objecoes: [...revisao.objecoes, `Arquivos citados não existem no repositório: ${inexistentes.join(', ')}`],
      };
    }
    if (revisao.veredito !== 'ajustar') break;
  }

  const pendencias: string[] = [];
  if (n2.situacao === 'hipotese') pendencias.push('Causa ainda é hipótese: confirmar antes de implementar.');
  if (revisao && revisao.veredito !== 'aprovado') pendencias.push(...revisao.objecoes);
  return {
    ...base,
    situacao: pendencias.length === 0 ? 'solucao_pronta' : 'precisa_decisao',
    pendencias,
    n2,
    n3,
    revisao,
    aprovacoes: aprovacoesExigidas(n3?.passos.map((p) => p.arquivo) ?? [], deps.gatilhos),
    arquivosLidos: arquivos.map((a) => a.path),
  };
}
