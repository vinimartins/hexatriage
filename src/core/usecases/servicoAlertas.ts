// Ciclo autônomo do serviço de alertas: lê a fonte, tria, deduplica com
// estado persistente, avalia problema + correlação com missão antiga,
// planeja com gates, executa só ações seguras (medir/reportar), prepara
// SMITH quando pertinente e só notifica a dona quando importa.
import { triarCaixa, type AlertaTriado } from '../domain/alertaEmail';
import { avaliar, termosDoServico, type Veredito } from '../domain/correlacaoMissao';
import { planejar, type PlanoDeAcao } from '../domain/decisaoAlerta';
import type {
  BuscaMissoesPort, EnriquecedorPort, EstadoAlertasPort,
  FonteDeAlertasPort, MedidorPort, SmithPort,
} from '../ports/alertaPort';

export interface ResultadoCiclo {
  novos: Array<{
    alerta: AlertaTriado;
    veredito: Veredito;
    plano: PlanoDeAcao;
    medicao?: string;
    enriquecimento?: string;
    smith?: { registrado: string; escritaExecutada: boolean };
  }>;
  duplicadosIgnorados: number;
  /** Checkpoint para a dona só quando há crítico/aprovação pendente. */
  checkpoint?: string;
}

export interface DependenciasServico {
  fonte: FonteDeAlertasPort;
  estado: EstadoAlertasPort;
  buscaMissoes?: BuscaMissoesPort;
  enriquecedor?: EnriquecedorPort;
  medidor?: MedidorPort;
  smith?: SmithPort;
  agora?: () => string;
}

export async function executarCiclo(deps: DependenciasServico): Promise<ResultadoCiclo> {
  const agora = deps.agora ?? (() => new Date().toISOString());
  const alertas = triarCaixa(await deps.fonte.buscarNovos());
  const novos: ResultadoCiclo['novos'] = [];
  let duplicadosIgnorados = 0;

  for (const alerta of alertas) {
    if (await deps.estado.jaVisto(alerta.chaveDedupe)) { duplicadosIgnorados++; continue; }

    const candidatas = deps.buscaMissoes ? await deps.buscaMissoes.buscarCandidatas(termosDoServico(alerta.servico)) : [];
    const veredito = avaliar(alerta, candidatas);
    const plano = planejar(alerta);
    const medicao = deps.medidor && plano.automaticas.some((a) => a.acao === 'medir-invocacoes-por-api')
      ? await deps.medidor.medir(alerta) : undefined;
    const enriquecimento = deps.enriquecedor ? await deps.enriquecedor.enriquecer(alerta) : undefined;
    const smith = deps.smith && veredito.conectarSmith
      ? await deps.smith.prepararMissao(alerta, veredito, plano) : undefined;
    // Registra só depois de processar: falha no meio não perde o alerta.
    await deps.estado.registrar(alerta.chaveDedupe, agora());
    novos.push({ alerta, veredito, plano, medicao, enriquecimento, smith });
  }

  const importa = novos.filter((n) => n.plano.notificarDona);
  const checkpoint = importa.length
    ? importa.map((n) =>
        `${n.alerta.severidade.toUpperCase()}: ${n.alerta.resumo} Veredito: ${n.veredito.motivo}.` +
        (n.smith ? ` SMITH: ${n.smith.registrado}.` : '') +
        (n.plano.aguardandoAprovacao.length
          ? ` Aguardando aprovação: ${n.plano.aguardandoAprovacao.map((a) => a.acao).join(', ')}.` : ''),
      ).join('\n')
    : undefined;

  return { novos, duplicadosIgnorados, checkpoint };
}
