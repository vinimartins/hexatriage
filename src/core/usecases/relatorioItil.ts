// Textos da triagem ITIL: dossiê de um chamado e painel da fila. Recebe dados, devolve Markdown.

import type { Dossie } from './triarItil';
import {
  chamadoDeOrigem,
  pullRequestsPorChamado,
  situacaoDaMeta,
  triarPorRegras,
  type ChamadoItil,
  type MetaDeAtendimento,
  type PullRequestAberto,
  type TriagemN1,
} from '../domain/classificacaoItil';
import type { TicketPriority } from '../domain/triageClassification';

export const NOME_PRATICA = { incidente: 'Incidente', problema: 'Problema', mudanca: 'Mudança', requisicao: 'Requisição' } as const;
const NOME_NIVEL = { alto: 'alto', medio: 'médio', baixo: 'baixo' } as const;
const NOME_URGENCIA = { alto: 'alta', medio: 'média', baixo: 'baixa' } as const;
const NOME_CONFIANCA = { alta: 'alta', media: 'média', baixa: 'baixa' } as const;
const NOME_MUDANCA = { padrao: 'padrão', normal: 'normal', emergencial: 'emergencial' } as const;
export const NOME_SITUACAO = {
  solucao_pronta: 'Solução pronta para implementar',
  precisa_decisao: 'Precisa de decisão humana',
  falta_informacao: 'Falta informação',
  ja_atendido: 'Já atendido segundo os comentários',
} as const;

const TITULO_DAS_PENDENCIAS = {
  solucao_pronta: 'Pendências antes de implementar',
  precisa_decisao: 'Pendências antes de implementar',
  falta_informacao: 'O que falta informar',
  ja_atendido: 'O que falta para encerrar',
} as const;

export type Metas = Record<TicketPriority, MetaDeAtendimento>;

const celula = (t: string) => t.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
const itens = (lista: string[], marcador = '-') => lista.map((i) => `${marcador} ${i}`);

function secao(titulo: string, linhas: string[]): string[] {
  return linhas.length === 0 ? [] : ['', `## ${titulo}`, '', ...linhas];
}

function cerca(trecho: string): string[] {
  const maior = Math.max(2, ...(trecho.match(/`+/g) ?? []).map((c) => c.length));
  const crases = '`'.repeat(maior + 1);
  return [crases, trecho, crases];
}

export function renderDossie(chamado: ChamadoItil, dossie: Dossie, metas: Metas): string {
  const { n1, n2, n3, revisao } = dossie;
  const meta = metas[dossie.prioridade];
  const divergente = dossie.prioridadeDeclarada && dossie.prioridadeDeclarada !== dossie.prioridade;
  return [
    `# #${chamado.numero}: ${n3?.titulo ?? chamado.titulo}`,
    '',
    `**${NOME_SITUACAO[dossie.situacao]}.** ${n3?.resumo ?? n1.resumo}`,
    '',
    '| Campo | Valor |',
    '| :--- | :--- |',
    `| Chamado | [${celula(chamado.titulo)}](${chamado.url}) |`,
    `| Prática ITIL | ${NOME_PRATICA[n1.pratica]} |`,
    `| Prioridade | ${dossie.prioridade} (impacto ${NOME_NIVEL[n1.impacto]}, urgência ${NOME_URGENCIA[n1.urgencia]})${divergente ? `; o chamado declara ${dossie.prioridadeDeclarada}` : ''} |`,
    `| Serviço afetado | ${celula(n1.servicoAfetado)} |`,
    `| Meta sugerida | resposta em ${meta.respostaHoras} h, solução em ${meta.solucaoHoras} h |`,
    ...(n3 ? [`| Mudança | ${NOME_MUDANCA[n3.tipoDeMudanca]}, esforço ${n3.esforco} |`] : []),
    ...(n1.relacionadas.length > 0 ? [`| Relacionados | ${n1.relacionadas.map((n) => `#${n}`).join(', ')} |`] : []),
    ...secao(TITULO_DAS_PENDENCIAS[dossie.situacao], itens(dossie.pendencias)),
    ...secao(
      'Andamento nos comentários',
      n1.andamento.estado === 'nenhum'
        ? []
        : [
            n1.andamento.resumo || 'Há andamento registrado nos comentários.',
            ...(n1.andamento.registradoEm
              ? ['', `Registro da equipe em ${n1.andamento.registradoEm.slice(0, 10)}:`, '', ...cerca(n1.andamento.trecho)]
              : ['', 'O agente não indicou um trecho que prove isso: conferir na issue.']),
          ]
    ),
    ...secao('Aprovações exigidas', itens(dossie.aprovacoes)),
    ...secao('Classificação (N1)', [n1.justificativa]),
    ...(n2
      ? secao('Causa raiz (N2)', [
          `**${n2.situacao === 'confirmada' ? 'Confirmada no código' : 'Hipótese'}**, confiança ${NOME_CONFIANCA[n2.confianca]}.`,
          '',
          n2.causaRaiz,
          ...n2.evidencias.flatMap((e) => ['', `\`${e.arquivo}:${e.linha}\`: ${e.explicacao}`, '', ...cerca(e.trecho)]),
          ...(n2.evidenciasDescartadas > 0
            ? ['', `${n2.evidenciasDescartadas} evidência(s) descartada(s): o trecho citado não existe no arquivo.`]
            : []),
          ...(n2.hipotesesDescartadas.length > 0 ? ['', 'Hipóteses descartadas:', '', ...itens(n2.hipotesesDescartadas)] : []),
        ])
      : []),
    ...(n3
      ? [
          ...secao('Contorno imediato', n3.contornoImediato ? [n3.contornoImediato] : []),
          ...secao('Solução (N3)', [
            `**${n3.escolhida}.** ${n3.justificativa}`,
            '',
            '| Opção | Vantagens | Desvantagens |',
            '| :--- | :--- | :--- |',
            ...n3.opcoes.map((o) => `| ${celula(o.nome)} | ${celula(o.vantagens)} | ${celula(o.desvantagens)} |`),
          ]),
          ...secao('Passos', n3.passos.map((p, i) => `${i + 1}. \`${p.arquivo}\`${p.novo ? ' (novo)' : ''}: ${p.mudanca}`)),
          ...secao('Testes a escrever', itens(n3.testes)),
          ...secao('Critérios de aceite', itens(n3.criteriosDeAceite, '- [ ]')),
          ...secao('Riscos', itens(n3.riscos.map((r) => `${r.risco} Mitigação: ${r.mitigacao}`))),
          ...secao('Reversão', [n3.reversao]),
        ]
      : []),
    ...secao('Conferir antes de implementar', itens(revisao?.verificacoesHumanas ?? [])),
    '',
    '---',
    '',
    `_Dossiê gerado pelo HexaTriage (${['N1', n2 && 'N2', n3 && 'N3', revisao && 'revisor'].filter(Boolean).join(', ')}). Nenhum código foi alterado e nenhum teste foi executado._`,
    '',
  ].join('\n');
}

export interface LinhaDaFila {
  chamado: ChamadoItil;
  triagem: TriagemN1;
  origem?: number;
  impedimentos: string[];
  /** Pull requests abertos que citam o chamado. */
  emAndamento: number[];
}

const ORDEM: Record<TicketPriority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** Classifica a fila inteira por regras, sem modelo, e ordena por prioridade e idade. */
export function classificarFila(chamados: ChamadoItil[], rotulosDeImpedimento: string[], prs: PullRequestAberto[] = []): LinhaDaFila[] {
  const porChamado = pullRequestsPorChamado(prs);
  return chamados
    .map((chamado) => ({
      chamado,
      triagem: triarPorRegras(chamado),
      origem: chamadoDeOrigem(chamado),
      impedimentos: chamado.rotulos.filter((r) => rotulosDeImpedimento.includes(r)),
      emAndamento: (porChamado.get(chamado.numero) ?? []).map((pr) => pr.numero),
    }))
    .sort(
      (a, b) =>
        ORDEM[a.triagem.prioridade] - ORDEM[b.triagem.prioridade] ||
        Date.parse(a.chamado.criadoEm) - Date.parse(b.chamado.criadoEm)
    );
}

/** Fila para os agentes: fora os impedidos, os que já têm PR aberto e as continuações, que se resolvem pela issue de origem. */
export function candidatosAosAgentes(fila: LinhaDaFila[]): ChamadoItil[] {
  return fila.filter((l) => l.impedimentos.length === 0 && l.emAndamento.length === 0 && l.origem === undefined).map((l) => l.chamado);
}

export interface EntradaDoPainel {
  repositorio: string;
  geradoEm: Date;
  fila: LinhaDaFila[];
  dossies: Dossie[];
  metas: Metas;
}

export function renderPainel({ repositorio, geradoEm, fila, dossies, metas }: EntradaDoPainel): string {
  const conta = (filtro: (l: LinhaDaFila) => boolean) => fila.filter(filtro).length;
  const vencida = (l: LinhaDaFila) => situacaoDaMeta(l.chamado.criadoEm, metas[l.triagem.prioridade], geradoEm).vencida;
  const porOrigem = new Map<number, number[]>();
  for (const l of fila) {
    if (l.origem !== undefined) porOrigem.set(l.origem, [...(porOrigem.get(l.origem) ?? []), l.chamado.numero]);
  }
  const prioridades: TicketPriority[] = ['P0', 'P1', 'P2', 'P3'];
  return [
    `# Triagem ITIL: ${repositorio}`,
    '',
    `${fila.length} chamados abertos em ${geradoEm.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
    '',
    '| Prioridade calculada | Chamados | Fora da meta sugerida |',
    '| :--- | ---: | ---: |',
    ...prioridades.map(
      (p) => `| ${p} | ${conta((l) => l.triagem.prioridade === p)} | ${conta((l) => l.triagem.prioridade === p && vencida(l))} |`
    ),
    '',
    `- Declarados P0 ou P1 por quem abriu: ${conta((l) => l.triagem.prioridadeDeclarada === 'P0' || l.triagem.prioridadeDeclarada === 'P1')}.`,
    `- Continuações de outra issue: ${conta((l) => l.origem !== undefined)}.`,
    `- Já com pull request aberto: ${conta((l) => l.emAndamento.length > 0)}.`,
    `- Parados por rótulo de impedimento: ${conta((l) => l.impedimentos.length > 0)}.`,
    ...secao(
      'Dossiês dos agentes',
      dossies.map((d) => `- [#${d.numero}](issue-${d.numero}.md): ${d.prioridade}, ${NOME_SITUACAO[d.situacao].toLowerCase()}. ${d.n3?.titulo ?? d.n1.resumo}`)
    ),
    ...secao(
      'Issues com várias retomadas',
      [...porOrigem]
        .filter(([, filhas]) => filhas.length > 1)
        .sort((a, b) => b[1].length - a[1].length)
        .map(([origem, filhas]) => `- #${origem}: ${filhas.length} chamados abertos (${filhas.map((n) => `#${n}`).join(', ')})`)
    ),
    ...secao('Fila completa', [
      'Classificação por regras, sem modelo. Serve para ordenar a fila; revise antes de agir.',
      '',
      '| Chamado | Prioridade | Declarada | Prática | Idade (dias) | Observação | Título |',
      '| :--- | :--- | :--- | :--- | ---: | :--- | :--- |',
      ...fila.map((l) => {
        const idade = Math.floor(situacaoDaMeta(l.chamado.criadoEm, metas[l.triagem.prioridade], geradoEm).idadeHoras / 24);
        const observacao = [l.origem !== undefined ? `continua #${l.origem}` : '', ...l.emAndamento.map((n) => `PR #${n} aberto`), ...l.impedimentos].filter(Boolean).join(', ');
        return `| [#${l.chamado.numero}](${l.chamado.url}) | ${l.triagem.prioridade} | ${l.triagem.prioridadeDeclarada ?? ''} | ${NOME_PRATICA[l.triagem.pratica]} | ${idade} | ${observacao} | ${celula(l.chamado.titulo)} |`;
      }),
    ]),
    '',
  ].join('\n');
}
