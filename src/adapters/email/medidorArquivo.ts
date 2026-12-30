// Medidor ligado no CLI pelo mesmo padrão do spool: o processo autorizado
// mede por API (conector Cloudflare, orçamento de requisições, sem sonda em
// rajada) e deposita o resultado em arquivo; o HexaTriage só lê. Sem
// arquivo, a medição é declarada ausente — nunca inventada.
import { readFile } from 'node:fs/promises';
import type { MedidorPort } from '../../core/ports/alertaPort';

export class MedidorArquivo implements MedidorPort {
  constructor(private readonly caminho: string) {}

  async medir(): Promise<string> {
    try {
      const conteudo = (await readFile(this.caminho, 'utf8')).trim();
      if (!conteudo) return 'medição ausente (arquivo vazio)';
      try {
        const parsed = JSON.parse(conteudo) as { texto?: string };
        return parsed.texto?.slice(0, 500) ?? conteudo.slice(0, 500);
      } catch {
        return conteudo.slice(0, 500);
      }
    } catch {
      return 'medição ausente (processo autorizado ainda não mediu por API)';
    }
  }
}
