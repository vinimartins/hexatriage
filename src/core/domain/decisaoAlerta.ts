// Decisão autônoma com gates: o serviço age sozinho só no que é seguro e
// reversível (medir, reportar, preparar). Escrita em produção, gasto e
// contingência que muda tráfego pedem aprovação humana. Nada aqui executa
// link de e-mail nem sonda em rajada.
import type { AlertaTriado } from './alertaEmail';

export type NivelDeAcao = 'automatica-segura' | 'com-aprovacao';

export interface AcaoDecidida {
  acao: string;
  nivel: NivelDeAcao;
  motivo: string;
}

const AUTOMATICAS: Record<string, string> = {
  'medir-invocacoes-por-api': 'leitura por API com orçamento, sem sonda em rajada',
  'nao-sondar-em-rajada': 'regra de contenção, nenhum efeito externo',
  'identificar-maior-consumidor': 'leitura de métricas por API',
  'preparar-contingencia': 'preparação local reversível, sem mudar tráfego',
  'aguardar-reset-e-remedir': 'agenda leitura futura, nenhum efeito agora',
  'reportar-checkpoint': 'relatório para a dona, sem escrita externa',
};

const COM_APROVACAO: Record<string, string> = {
  'subir-contingencia-fora-da-cota': 'muda tráfego/produção',
  'contratar-plano-pago': 'gasto recorrente',
  'alterar-configuracao-producao': 'escrita em produção',
  'responder-email': 'comunicação externa em nome da dona',
};

export function nivelDaAcao(acao: string): AcaoDecidida {
  if (Object.hasOwn(AUTOMATICAS, acao)) return { acao, nivel: 'automatica-segura', motivo: AUTOMATICAS[acao] };
  if (acao in COM_APROVACAO) return { acao, nivel: 'com-aprovacao', motivo: COM_APROVACAO[acao] };
  // Ação desconhecida nunca roda sozinha: gate fechado por padrão.
  return { acao, nivel: 'com-aprovacao', motivo: 'ação não catalogada: exige aprovação até ser classificada' };
}

export interface PlanoDeAcao {
  automaticas: AcaoDecidida[];
  aguardandoAprovacao: AcaoDecidida[];
  /** Checkpoint só quando importa: crítico ou ação esperando aprovação. */
  notificarDona: boolean;
  motivoNotificacao?: string;
}

export function planejar(alerta: AlertaTriado): PlanoDeAcao {
  const decididas = alerta.acoes.map(nivelDaAcao);
  const aguardandoAprovacao = decididas.filter((d) => d.nivel === 'com-aprovacao');
  const notificarDona = alerta.severidade === 'critico' || aguardandoAprovacao.length > 0;
  return {
    automaticas: decididas.filter((d) => d.nivel === 'automatica-segura'),
    aguardandoAprovacao,
    notificarDona,
    motivoNotificacao: notificarDona
      ? alerta.severidade === 'critico'
        ? 'alerta crítico novo'
        : 'ação aguardando aprovação'
      : undefined,
  };
}
