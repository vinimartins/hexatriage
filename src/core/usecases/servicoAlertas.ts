// Ciclo autônomo do serviço de alertas: lê a fonte, tria, deduplica com
// estado persistente, avalia problema + correlação com missão antiga,
// planeja com gates, executa só ações seguras (medir/reportar), prepara
// SMITH quando pertinente e só notifica a dona quando importa.
//
// Eficiência (orçamento por ciclo, não por alerta): candidatas e medição
// são cacheadas por serviço dentro do ciclo, o enriquecimento BYOK roda só
// no alerta mais severo, o estado grava o lote inteiro numa escrita e o
// cursor da fonte só avança com o ciclo confirmado. Sem novidade, o ciclo
// não chama GitHub, medidor nem modelo.
import { deduplicarAlertas, triarCaixa, type AlertaTriado, type Severidade } from '../domain/alertaEmail';
import { avaliar, termosDoServico, type MissaoCandidata, type Veredito } from '../domain/correlacaoMissao';
import { planejar, type PlanoDeAcao } from '../domain/decisaoAlerta';
import type {
  BuscaMissoesPort, EnriquecedorPort, EstadoAlertasPort,
  FonteDeAlertasPort, FonteTriadaPort, MedidorPort, SmithPort,
} from '../ports/alertaPort';

/** Chamadas externas do ciclo — prova do orçamento, sem percentual inventado. */
export interface ConsumoCiclo {
  buscasGithub: number;
  /** Consultas das fontes triadas (ex.: GraphQL da cota): 1 por fonte por ciclo. */
  consultasFontes: number;
  medicoes: number;
  enriquecimentos: number;
  escritasEstado: number;
}

/** Teto declarado: cron 1h ⇒ Outlook 24/dia; o resto só com alerta novo. */
export const ORCAMENTO_REQ_DIA = {
  outlook: 24,
  fontesTriadas: '1 consulta por fonte por ciclo (cron 1h ⇒ 24/dia)',
  github: '≤ 1 por serviço com alerta novo por ciclo',
  medidor: '≤ 1 por serviço com alerta novo por ciclo',
  byok: '≤ 1 por ciclo com novidade',
  estado: '1 escrita por ciclo com novidade',
} as const;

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
  consumo: ConsumoCiclo;
  orcamentoReqDia: typeof ORCAMENTO_REQ_DIA;
  /** Checkpoint para a dona só quando há crítico/aprovação pendente. */
  checkpoint?: string;
  /** Fontes triadas que falharam neste ciclo (o resto do ciclo seguiu). */
  falhasFontes?: string[];
  /** Busca de missões que falhou: o alerta sai mesmo assim, sem correlação. */
  falhaBusca?: string;
}

export interface DependenciasServico {
  fonte: FonteDeAlertasPort;
  /** Fontes que já entregam alertas triados (ex.: medição da cota por API). */
  fontesTriadas?: FonteTriadaPort[];
  estado: EstadoAlertasPort;
  buscaMissoes?: BuscaMissoesPort;
  enriquecedor?: EnriquecedorPort;
  medidor?: MedidorPort;
  smith?: SmithPort;
  agora?: () => string;
}

const PESO: Record<Severidade, number> = { info: 0, aviso: 1, critico: 2 };

export async function executarCiclo(deps: DependenciasServico): Promise<ResultadoCiclo> {
  const agora = deps.agora ?? (() => new Date().toISOString());
  const consumo: ConsumoCiclo = { buscasGithub: 0, consultasFontes: 0, medicoes: 0, enriquecimentos: 0, escritasEstado: 0 };
  const triados: AlertaTriado[] = [];
  const falhasFontes: string[] = [];
  for (const fonte of deps.fontesTriadas ?? []) {
    consumo.consultasFontes++;
    try { triados.push(...(await fonte.buscarAlertas())); }
    catch (erro) { falhasFontes.push((erro as Error).message.slice(0, 300)); }
  }
  // Mesma chave (limiar + dia) de e-mail e medição = um alerta só, o mais severo.
  const alertas = deduplicarAlertas([...triarCaixa(await deps.fonte.buscarNovos()), ...triados]);

  // Dedupe antes do trabalho caro: duplicado não busca, mede nem enriquece.
  const pendentes: AlertaTriado[] = [];
  let duplicadosIgnorados = 0;
  for (const alerta of alertas) {
    if (await deps.estado.jaVisto(alerta.chaveDedupe)) duplicadosIgnorados++;
    else pendentes.push(alerta);
  }
  // BYOK: só o mais severo do ciclo (primeiro, em empate).
  const maisSevero = pendentes.reduce<AlertaTriado | undefined>(
    (max, a) => (!max || PESO[a.severidade] > PESO[max.severidade] ? a : max), undefined);

  const candidatasPorServico = new Map<string, MissaoCandidata[]>();
  const medicaoPorServico = new Map<string, string>();
  const novos: ResultadoCiclo['novos'] = [];
  const concluidos: string[] = [];
  const falhasBusca = new Map<string, string>();

  // Fonte que falha deixa a dona sem alerta: avisa uma vez por dia (UTC).
  const chaveFalha = `hexatriage:fonte-falhou:${agora().slice(0, 10)}`;
  const avisarFalha = falhasFontes.length > 0 && !(await deps.estado.jaVisto(chaveFalha));

  const gravarLote = async () => {
    if (!concluidos.length) return;
    if (deps.estado.registrarVarios) {
      await deps.estado.registrarVarios(concluidos, agora());
      consumo.escritasEstado++;
    } else {
      for (const chave of concluidos) { await deps.estado.registrar(chave, agora()); consumo.escritasEstado++; }
    }
    concluidos.length = 0;
  };

  try {
    for (const alerta of pendentes) {
      let candidatas = candidatasPorServico.get(alerta.servico);
      if (!candidatas) {
        candidatas = [];
        if (deps.buscaMissoes) {
          consumo.buscasGithub++;
          // A correlação é acessória: GitHub fora não pode segurar o alerta.
          try { candidatas = await deps.buscaMissoes.buscarCandidatas(termosDoServico(alerta.servico)); }
          catch (erro) { falhasBusca.set(alerta.servico, (erro as Error).message.slice(0, 300)); }
        }
        candidatasPorServico.set(alerta.servico, candidatas);
      }
      const veredito = avaliar(alerta, candidatas);
      const plano = planejar(alerta);

      let medicao = medicaoPorServico.get(alerta.servico);
      if (!medicao && deps.medidor && plano.automaticas.some((a) => a.acao === 'medir-invocacoes-por-api')) {
        consumo.medicoes++;
        // Também acessória: sem medição o alerta sai assim mesmo, marcado.
        try { medicao = await deps.medidor.medir(alerta); }
        catch (erro) { medicao = `medição indisponível (${(erro as Error).message.slice(0, 300)})`; }
        medicaoPorServico.set(alerta.servico, medicao);
      }
      const enriquecimento = deps.enriquecedor && alerta === maisSevero
        ? await deps.enriquecedor.enriquecer(alerta) : undefined;
      if (enriquecimento !== undefined) consumo.enriquecimentos++;

      // Sem correlação não dá para saber se já há missão: não prepara duplicata.
      const smith = deps.smith && veredito.conectarSmith && !falhasBusca.has(alerta.servico)
        ? await deps.smith.prepararMissao(alerta, veredito, plano) : undefined;
      // Concluído em memória; a escrita é o lote ao fim (falha grava os
      // concluídos numa escrita e relança — nenhum alerta se perde).
      concluidos.push(alerta.chaveDedupe);
      novos.push({ alerta, veredito, plano, medicao, enriquecimento, smith });
    }
  } catch (erro) {
    await gravarLote();
    throw erro;
  }
  // Só ao fim: exceção no meio do ciclo não pode consumir o aviso do dia.
  if (avisarFalha) concluidos.push(chaveFalha);
  await gravarLote();
  await deps.fonte.confirmar?.();

  const importa = novos.filter((n) => n.plano.notificarDona);
  const linhas = importa.map((n) => {
    const falhaBusca = falhasBusca.get(n.alerta.servico);
    return `${n.alerta.severidade.toUpperCase()}: ${n.alerta.resumo} ` +
      (falhaBusca
        ? `Veredito: correlação indisponível (${falhaBusca}); conferir missões abertas antes de criar outra.`
        : `Veredito: ${n.veredito.motivo}.`) +
      (n.smith ? ` SMITH: ${n.smith.registrado}.` : '') +
      (n.plano.aguardandoAprovacao.length
        ? ` Aguardando aprovação: ${n.plano.aguardandoAprovacao.map((a) => a.acao).join(', ')}.` : '');
  });
  if (avisarFalha) {
    linhas.push(`MONITORAMENTO FALHOU: ${falhasFontes.join(' | ')} Sem medição, a cota pode estourar sem aviso; nova tentativa no próximo ciclo.`);
  }
  const checkpoint = linhas.length ? linhas.join('\n') : undefined;

  return {
    novos, duplicadosIgnorados, consumo, orcamentoReqDia: ORCAMENTO_REQ_DIA, checkpoint,
    ...(falhasFontes.length ? { falhasFontes } : {}),
    ...(falhasBusca.size ? { falhaBusca: [...falhasBusca.values()].join(' | ') } : {}),
  };
}
