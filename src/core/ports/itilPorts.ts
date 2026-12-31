// Portas da triagem ITIL multiagente.

import type { ChamadoItil, ComentarioItil, PullRequestAberto } from '../domain/classificacaoItil';

export interface CentralDeChamadosPort {
  /** Todos os chamados abertos, sem pull requests. */
  abertos(): Promise<ChamadoItil[]>;
  /** Pull requests abertos, para não analisar de novo o que já está em andamento. */
  pullRequestsAbertos(): Promise<PullRequestAberto[]>;
  /** Comentários do chamado, do mais antigo ao mais novo, sem os dossiês desta ferramenta. */
  comentarios(numero: number): Promise<ComentarioItil[]>;
}

export interface ArquivoEncontrado {
  path: string;
  /** Conteúdo completo na referência pesquisada; o recorte para o modelo é feito pelo caso de uso. */
  content: string;
}

/** Consulta somente leitura ao código do sistema atendido. */
export interface BuscaDeCodigoPort {
  /** Caminhos existentes, do mais ao menos relevante para os termos (texto literal, palavras do caminho ou caminho exato). */
  localizar(termos: string[]): Promise<string[]>;
  ler(caminhos: string[]): Promise<ArquivoEncontrado[]>;
  /** Verdadeiro só para arquivo. */
  existe(path: string): Promise<boolean>;
  /** Dos caminhos recebidos, os que existem como arquivo ou pasta. */
  existentes(caminhos: string[]): Promise<string[]>;
}

/** Um turno de agente: instrução fixa do papel e dados do chamado. Devolve o texto bruto do modelo. */
export type TurnoDeAgente = (instrucao: string, dados: string) => Promise<string>;
