// Dublês da triagem ITIL: agentes com respostas fixas e código em memória. Sem rede, git ou modelo.

import { INSTRUCAO_N1, INSTRUCAO_N2, INSTRUCAO_N3, INSTRUCAO_REVISOR } from '../core/domain/agentesItil';
import type { ChamadoComComentarios } from '../core/domain/classificacaoItil';
import type { BuscaDeCodigoPort, TurnoDeAgente } from '../core/ports/itilPorts';

export function chamadoFalso(dados: Partial<ChamadoComComentarios> = {}): ChamadoComComentarios {
  return {
    numero: 10,
    titulo: 'Relatório mostra data do dia seguinte',
    corpo: 'Depois das 21h o relatório sai com a data errada.',
    rotulos: [],
    criadoEm: '2026-12-01T12:00:00Z',
    url: 'https://exemplo.invalid/issues/10',
    comentarios: [],
    ...dados,
  };
}

export const RESPOSTAS = {
  n1: {
    pratica: 'incidente', impacto: 'medio', urgencia: 'alto', servicoAfetado: 'Relatórios', resumo: 'Data errada à noite.',
    justificativa: 'Atinge quem usa à noite.', relacionadas: [], podeSeguir: true, informacaoFaltante: [],
    andamento: { estado: 'nenhum', resumo: '', trecho: '' }, termosDeBusca: ['gerarRelatorio'],
  },
  n2: {
    causaRaiz: 'A data é calculada em UTC.', situacao: 'confirmada', confianca: 'alta',
    evidencias: [{ arquivo: 'src/relatorio.ts', trecho: 'new Date().toISOString().slice(0, 10)', explicacao: 'Usa UTC.' }],
    arquivosAfetados: ['src/relatorio.ts'], hipotesesDescartadas: [], precisaVer: [] as string[],
  },
  n3: {
    titulo: 'Calcular a data no fuso local', resumo: 'Troca UTC pelo fuso do cliente.',
    opcoes: [{ nome: 'Usar o fuso', vantagens: 'Simples', desvantagens: 'Nenhuma relevante' }], escolhida: 'Usar o fuso',
    justificativa: 'Menor mudança.', passos: [{ arquivo: 'src/relatorio.ts', mudanca: 'Formatar no fuso local.', novo: false }],
    testes: ['Relatório às 22h traz a data do dia.'], criteriosDeAceite: ['Data correta às 22h.'],
    riscos: [{ risco: 'Outro fuso.', mitigacao: 'Ler da configuração.' }], reversao: 'Reverter o commit.', contornoImediato: '',
    tipoDeMudanca: 'normal', esforco: 'PP',
  },
  revisor: { veredito: 'aprovado', objecoes: [] as string[], verificacoesHumanas: ['Conferir o fuso.'] },
};

export type Papel = keyof typeof RESPOSTAS;

const PAPEIS: Record<string, Papel> = {
  [INSTRUCAO_N1]: 'n1',
  [INSTRUCAO_N2]: 'n2',
  [INSTRUCAO_N3]: 'n3',
  [INSTRUCAO_REVISOR]: 'revisor',
};

/** Cada papel devolve suas respostas em ordem; a última se repete. Texto é devolvido como veio. */
export function agentesFalsos(respostas: Partial<Record<Papel, unknown[]>> = {}): {
  agente: TurnoDeAgente;
  turnos: Array<{ papel: Papel; dados: string }>;
} {
  const turnos: Array<{ papel: Papel; dados: string }> = [];
  return {
    turnos,
    agente: async (instrucao, dados) => {
      const papel = PAPEIS[instrucao];
      const fila = respostas[papel] ?? [RESPOSTAS[papel]];
      const resposta = fila[Math.min(turnos.filter((t) => t.papel === papel).length, fila.length - 1)];
      turnos.push({ papel, dados });
      return typeof resposta === 'string' ? resposta : JSON.stringify(resposta);
    },
  };
}

export class CodigoFalso implements BuscaDeCodigoPort {
  constructor(private readonly arquivos: Record<string, string>) {}
  async existe(path: string) {
    return path in this.arquivos;
  }
  async existentes(caminhos: string[]) {
    return caminhos.filter((c) => Object.keys(this.arquivos).some((p) => p === c || p.startsWith(`${c}/`)));
  }
  async localizar(termos: string[]) {
    return Object.keys(this.arquivos).filter((p) => termos.some((t) => p === t || this.arquivos[p].includes(t)));
  }
  async ler(caminhos: string[]) {
    return caminhos.map((path) => ({ path, content: this.arquivos[path] }));
  }
}
