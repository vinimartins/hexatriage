// Porta de saída para o SMITH (registro com gate): prepara a missão —
// reativar existente ou abrir nova — e registra a intenção em arquivo.
// Escrita de verdade no GitHub/SMITH só com aprovação humana; este adaptador
// nunca escreve fora do registro local. autoMerge segue false.
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { AlertaTriado } from '../../core/domain/alertaEmail';
import type { Veredito } from '../../core/domain/correlacaoMissao';
import type { PlanoDeAcao } from '../../core/domain/decisaoAlerta';
import type { SmithPort } from '../../core/ports/alertaPort';

export class SmithRegistro implements SmithPort {
  constructor(private readonly caminhoRegistro: string) {}

  private async jaRegistrada(chaveDedupe: string): Promise<boolean> {
    let conteudo: string;
    try { conteudo = await readFile(this.caminhoRegistro, 'utf8'); } catch { return false; }
    return conteudo.split('\n').some((linha) => {
      try { return (JSON.parse(linha) as { chaveDedupe?: unknown }).chaveDedupe === chaveDedupe; } catch { return false; }
    });
  }

  async prepararMissao(alerta: AlertaTriado, veredito: Veredito, plano: PlanoDeAcao) {
    const registrado = veredito.rotaSmith === 'reativar-existente'
      ? `reativar #${veredito.missaoExistente?.missao.numero} (aguardando aprovação para escrever)`
      : 'abrir missão nova (aguardando aprovação para escrever)';
    // Ciclo refeito após falha (estado não gravado) não duplica a intenção.
    if (await this.jaRegistrada(alerta.chaveDedupe)) return { registrado, escritaExecutada: false };
    const intencao = {
      em: new Date().toISOString(),
      chaveDedupe: alerta.chaveDedupe,
      remetenteVerificado: alerta.remetenteVerificado,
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
    return { registrado, escritaExecutada: false };
  }
}
