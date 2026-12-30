// Busca de código em um clone local, sempre em uma referência do Git (ex.: origin/main).
// Só usa `git grep`, `git ls-tree` e `git show`: não troca de branch, não lê arquivo não versionado
// (como .env) e não interfere em quem estiver trabalhando no mesmo clone.

import { execFile } from 'node:child_process';
import type { ArquivoEncontrado, BuscaDeCodigoPort } from '../../core/ports/itilPorts';
import { refSegura } from '../github/githubAdapter';

export type ExecutarGit = (args: string[]) => Promise<{ codigo: number; saida: string }>;

export function gitNoDiretorio(diretorio: string): ExecutarGit {
  return (args) =>
    new Promise((resolve, reject) => {
      execFile('git', ['-C', diretorio, ...args], { maxBuffer: 64 * 1024 * 1024, timeout: 120_000 }, (erro, saida) => {
        if (!erro) resolve({ codigo: 0, saida });
        else if (typeof erro.code === 'number') resolve({ codigo: erro.code, saida });
        else reject(new Error('Não foi possível executar o git na busca de código.'));
      });
    });
}

export interface BuscaGitConfig {
  ref: string;
  /** Prefixos fora da busca por termo (gerados, relatórios, histórico). */
  ignorar?: string[];
}

const EXTENSOES = /\.(?:tsx?|jsx?|mjs|cjs|sql|css|json|toml|ya?ml|sh|py)$/;
const TESTE = /(?:^|\/)(?:__tests__|tests?|e2e)\/|\.(?:test|spec)\./;
const TERMO_MINIMO = 4;
/** Caminho exato vale mais que qualquer soma de termos. */
const CITADO = 1000;
const TAMANHO_MAXIMO = 400_000;

export class BuscaGit implements BuscaDeCodigoPort {
  private arvore?: Promise<Set<string>>;

  constructor(
    private readonly git: ExecutarGit,
    private readonly config: BuscaGitConfig
  ) {
    if (!refSegura(config.ref) || config.ref.startsWith('-')) throw new Error('Referência do Git inválida.');
  }

  private arquivos(): Promise<Set<string>> {
    this.arvore ??= this.git(['ls-tree', '-r', '-z', '--name-only', this.config.ref]).then(({ codigo, saida }) => {
      if (codigo !== 0) throw new Error('Referência do Git não encontrada no clone local.');
      return new Set(saida.split('\0').filter(Boolean));
    });
    return this.arvore;
  }

  async existe(path: string): Promise<boolean> {
    return (await this.arquivos()).has(path);
  }

  async existentes(caminhos: string[]): Promise<string[]> {
    const arquivos = await this.arquivos();
    const lista = [...arquivos];
    return caminhos.filter((c) => arquivos.has(c) || lista.some((a) => a.startsWith(`${c}/`)));
  }

  private async contagens(termo: string): Promise<Map<string, number>> {
    const ignorar = (this.config.ignorar ?? []).map((p) => `:(exclude,literal)${p}`);
    const { codigo, saida } = await this.git([
      'grep', '-I', '-i', '-F', '-c', '-z', '-e', termo, this.config.ref, '--', '.', ...ignorar,
    ]);
    if (codigo > 1) throw new Error('A busca de código falhou.');
    const prefixo = `${this.config.ref}:`;
    const contagens = new Map<string, number>();
    for (const linha of saida.split('\n')) {
      const [arquivo, total] = linha.split('\0');
      if (!total || !arquivo.startsWith(prefixo)) continue;
      const path = arquivo.slice(prefixo.length);
      if (EXTENSOES.test(path)) contagens.set(path, Number(total));
    }
    return contagens;
  }

  async localizar(termos: string[]): Promise<string[]> {
    const existentes = await this.arquivos();
    const notas = new Map<string, number>();
    const somar = (path: string, nota: number) => notas.set(path, (notas.get(path) ?? 0) + nota);
    const ignorado = (path: string) => (this.config.ignorar ?? []).some((p) => path === p || path.startsWith(`${p}/`));

    const unicos = [...new Set(termos.map((t) => t.replace(/[\r\n]+/g, ' ').trim()).filter((t) => t.length >= TERMO_MINIMO))];
    const buscas = await Promise.all(unicos.map((termo) => (existentes.has(termo) ? new Map<string, number>() : this.contagens(termo))));
    unicos.forEach((termo, i) => {
      if (existentes.has(termo)) {
        somar(termo, CITADO);
        return;
      }
      // Termo que aparece em muitos arquivos diz pouco sobre qual deles importa.
      const raridade = (total: number) => 10 / (1 + Math.log2(1 + total));
      const peso = (path: string) => (TESTE.test(path) ? 0.5 : 1);
      for (const [path, total] of buscas[i]) {
        somar(path, raridade(buscas[i].size) * peso(path) * (1 + Math.min(3, Math.log2(total)) / 3));
      }
      // "cadastro cliente" também aponta para cliente_cadastro.sql e useClienteCadastro.ts.
      const palavras = termo.toLowerCase().split(/[^a-z0-9]+/).filter((p) => p.length >= TERMO_MINIMO);
      if (palavras.length === 0) return;
      const pelosNomes = [...existentes].filter((path) => {
        const minusculo = path.toLowerCase();
        return EXTENSOES.test(path) && !ignorado(path) && palavras.every((p) => minusculo.includes(p));
      });
      for (const path of pelosNomes) somar(path, raridade(pelosNomes.length) * peso(path) * 1.5);
    });
    return [...notas].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([path]) => path);
  }

  async ler(caminhos: string[]): Promise<ArquivoEncontrado[]> {
    const lidos = await Promise.all(
      caminhos.map(async (path) => {
        const { codigo, saida } = await this.git(['show', `${this.config.ref}:${path}`]);
        return codigo === 0 && saida.length <= TAMANHO_MAXIMO ? [{ path, content: saida }] : [];
      })
    );
    return lidos.flat();
  }
}
