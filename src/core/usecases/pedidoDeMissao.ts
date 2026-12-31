// Pedido de missão: o dossiê pronto, resumido no contrato que o SMITH aceita em `criar_missao`.
// O executor recebe causa, arquivos e testes já conferidos e não gasta modelo refazendo a análise.
// Função pura, sem modelo e sem rede: quem envia é uma pessoa ou o cliente MCP dela.

import type { ChamadoItil } from '../domain/classificacaoItil';
import type { Dossie } from './triarItil';

export interface PedidoDeMissao {
  objetivo: string;
  modo: 'executar';
  criteriosAceite: string[];
  /** Mesma issue com o mesmo texto gera a mesma chave: reenviar não duplica a missão. */
  chaveSolicitacao: string;
}

const MAX_OBJETIVO = 10_000;
const MAX_CRITERIO = 300;
const MAX_CRITERIOS = 10;
/** O conector recusa objetivo que proíbe merge ou deploy. Linha acessória sai com aviso; passo e aprovação são erro. */
const PROIBE_INTEGRACAO = /\b(?:n[ãa]o|nem|sem|nunca)\s+(?:\S+\s+){0,3}?(?:merge|deploy)\b/iu;

const umaLinha = (t: string) => t.replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();

export function pedidoDeMissao(chamado: ChamadoItil, dossie: Dossie, impressao: string): { pedido: PedidoDeMissao; retiradas: string[] } {
  const { n2, n3, revisao } = dossie;
  if (dossie.situacao !== 'solucao_pronta' || !n2 || !n3) {
    throw new Error(`#${chamado.numero}: só dossiê com solução pronta vira missão.`);
  }
  const retiradas: string[] = [];
  const essenciais = [n3.titulo, ...dossie.aprovacoes, ...n3.passos.map((p) => p.mudanca)].map(umaLinha);
  if (essenciais.some((l) => PROIBE_INTEGRACAO.test(l))) {
    throw new Error(`#${chamado.numero}: título, passo ou aprovação proíbe merge ou deploy, e o SMITH recusa. Ajuste o dossiê.`);
  }
  const permitidas = (linhas: string[]) =>
    linhas.filter((l) => {
      if (!PROIBE_INTEGRACAO.test(l)) return true;
      retiradas.push(l);
      return false;
    });
  const secao = (titulo: string, linhas: string[]) => {
    const ficam = permitidas(linhas.map(umaLinha).filter(Boolean));
    return ficam.length > 0 ? ['', `${titulo}:`, ...ficam.map((l) => `- ${l}`)] : [];
  };
  const objetivo = [
    umaLinha(`${dossie.prioridade}: ${n3.titulo} (issue #${chamado.numero})`),
    ...permitidas([umaLinha(n3.resumo)]),
    '',
    `Atende a issue existente #${chamado.numero}. A análise já foi feita e conferida no código: comece pelos passos abaixo e só reabra a investigação se o código atual divergir.`,
    ...secao('Causa', [n2.causaRaiz, ...n2.evidencias.map((e) => `${e.arquivo}:${e.linha} ${e.explicacao}`)]),
    ...secao('Aprovação humana exigida antes de aplicar', dossie.aprovacoes),
    ...secao('Passos', n3.passos.map((p) => `${p.arquivo}${p.novo ? ' (novo)' : ''}: ${p.mudanca}`)),
    ...secao('Testes', n3.testes),
    ...secao('Riscos', n3.riscos.map((r) => `${r.risco} Mitigação: ${r.mitigacao}`)),
    ...secao('Reversão', [n3.reversao]),
    ...secao('Conferência humana', revisao?.verificacoesHumanas ?? []),
  ].join('\n');
  // O conector avalia o texto inteiro, inclusive de uma linha para a outra.
  if (PROIBE_INTEGRACAO.test(objetivo)) throw new Error(`#${chamado.numero}: o pedido ainda proíbe merge ou deploy. Ajuste o dossiê.`);
  if (objetivo.length > MAX_OBJETIVO) throw new Error(`#${chamado.numero}: o pedido passa de ${MAX_OBJETIVO} caracteres; divida a solução.`);

  const fonte = n3.criteriosDeAceite.length > 0 ? n3.criteriosDeAceite : n3.testes;
  const criterios = [...new Set(fonte.map(umaLinha).filter(Boolean))];
  // Cortar critério mudaria o aceite em silêncio.
  if (criterios.length > MAX_CRITERIOS || criterios.some((c) => c.length > MAX_CRITERIO)) {
    throw new Error(`#${chamado.numero}: o SMITH aceita até ${MAX_CRITERIOS} critérios de ${MAX_CRITERIO} caracteres; ajuste o dossiê.`);
  }
  return {
    pedido: { objetivo, modo: 'executar', criteriosAceite: criterios, chaveSolicitacao: `hexatriage-${chamado.numero}-${impressao}` },
    retiradas,
  };
}
