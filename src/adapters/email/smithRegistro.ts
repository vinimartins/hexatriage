// Porta de saída para o SMITH (registro com gate): prepara a missão —
// reativar existente ou abrir nova — e registra a intenção em arquivo.
// Escrita de verdade no GitHub/SMITH só com aprovação humana; este adaptador
// nunca escreve fora do registro local. autoMerge segue false.
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { AlertaTriado } from '../../core/domain/alertaEmail';
import type { Veredito } from '../../core/domain/correlacaoMissao';
import type { PlanoDeAcao } from '../../core/domain/decisaoAlerta';
import type { SmithPort } from '../../core/ports/alertaPort';

export class SmithRegistro implements SmithPort {
  constructor(private readonly caminhoRegistro: string) {}

  async prepararMissao(alerta: AlertaTriado, veredito: Veredito, plano: PlanoDeAcao) {
    const intencao = {
      em: new Date().toISOString(),
      rota: veredito.rotaSmith,
      missaoExistente: veredito.missaoExistente?.missao.numero,
      tituloSugerido: veredito.rotaSmith === 'abrir-nova'
        ? `[HexaTriage] ${alerta.resumo}` : undefined,
      evidencia: veredito.evidencia,
      aguardandoAprovacao: plano.aguardandoAprovacao.map((a) => a.acao),
      escritaExecutada: false,
    };
    await mkdir(dirname(this.caminhoRegistro), { recursive: true });
    await appendFile(this.caminhoRegistro, JSON.stringify(intencao) + '\n');
    return {
      registrado: veredito.rotaSmith === 'reativar-existente'
        ? `reativar #${veredito.missaoExistente?.missao.numero} (aguardando aprovação para escrever)`
        : 'abrir missão nova (aguardando aprovação para escrever)',
      escritaExecutada: false,
    };
  }
}
