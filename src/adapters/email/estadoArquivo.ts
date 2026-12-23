// Dedupe persistente em arquivo JSON: sobrevive entre execuções do serviço.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { EstadoAlertasPort } from '../../core/ports/alertaPort';

export class EstadoArquivo implements EstadoAlertasPort {
  private cache: Record<string, string> | undefined;
  constructor(private readonly caminho: string) {}

  private async carregar(): Promise<Record<string, string>> {
    if (this.cache) return this.cache;
    try {
      const parsed = JSON.parse(await readFile(this.caminho, 'utf8')) as unknown;
      this.cache = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>) : {};
    } catch { this.cache = {}; }
    return this.cache;
  }

  async jaVisto(chaveDedupe: string): Promise<boolean> {
    return chaveDedupe in (await this.carregar());
  }

  async registrar(chaveDedupe: string, em: string): Promise<void> {
    const estado = await this.carregar();
    estado[chaveDedupe] = em;
    await mkdir(dirname(this.caminho), { recursive: true });
    const temporario = `${this.caminho}.tmp`;
    await writeFile(temporario, JSON.stringify(estado, null, 2));
    await rename(temporario, this.caminho); // escrita atômica
  }
}
