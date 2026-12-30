// Porta de entrada de alertas por e-mail. O adaptador da caixa real
// (Outlook/Gmail/IMAP) fica fora do domínio e só entrega o e-mail já
// redigido: remetente, assunto, corpo em texto e data. Nenhum link do
// corpo é seguido pelo HexaTriage.

export type { EmailDeAlerta } from '../domain/alertaEmail';
import type { EmailDeAlerta } from '../domain/alertaEmail';

export interface FonteDeAlertasPort {
  /** Alertas novos desde o cursor; o adaptador guarda o cursor. */
  buscarNovos(): Promise<EmailDeAlerta[]>;
  /**
   * Confirma o ciclo concluído: só então o cursor avança. Sem confirmação
   * (falha no meio), o próximo ciclo relê e o dedupe protege os concluídos.
   */
  confirmar?(): Promise<void>;
}

import type { AlertaTriado } from '../domain/alertaEmail';
import type { MissaoCandidata, Veredito } from '../domain/correlacaoMissao';
import type { PlanoDeAcao } from '../domain/decisaoAlerta';

/**
 * Fonte que já entrega alertas triados, sem e-mail no meio (ex.: medição
 * da cota pela API da Cloudflare). Falha de uma fonte não derruba o ciclo.
 */
export interface FonteTriadaPort {
  buscarAlertas(): Promise<AlertaTriado[]>;
}

/** Dedupe/cursor persistentes entre execuções do serviço. */
export interface EstadoAlertasPort {
  jaVisto(chaveDedupe: string): Promise<boolean>;
  registrar(chaveDedupe: string, em: string): Promise<void>;
  /** Lote do ciclo inteiro numa escrita só; ausência = registrar um a um. */
  registrarVarios?(chavesDedupe: string[], em: string): Promise<void>;
}

/** Busca de missões/issues candidatas (GitHub): sequencial e espaçada. */
export interface BuscaMissoesPort {
  buscarCandidatas(termos: string[]): Promise<MissaoCandidata[]>;
}

/** Enriquecimento inteligente opcional (BYOK); ausência = determinístico. */
export interface EnriquecedorPort {
  enriquecer(alerta: AlertaTriado): Promise<string | undefined>;
}

/** Medição segura por API (leitura, orçamento de requisições). */
export interface MedidorPort {
  medir(alerta: AlertaTriado): Promise<string>;
}

/**
 * Saída para o SMITH: preparar missão (reativar existente ou abrir nova).
 * Escrita de verdade só com aprovação humana — o adaptador padrão apenas
 * registra a intenção; `autoMerge` segue false.
 */
export interface SmithPort {
  prepararMissao(alerta: AlertaTriado, veredito: Veredito, plano: PlanoDeAcao): Promise<{ registrado: string; escritaExecutada: boolean }>;
}
