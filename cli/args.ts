// Leitura de opções `--nome valor` dos CLIs: opção sem valor falha com
// mensagem clara em vez de seguir com `undefined` e quebrar mais adiante.
export function lerArgumento(argv: string[], nome: string): string | undefined {
  const i = argv.indexOf(nome);
  if (i < 0) return undefined;
  const valor = argv[i + 1];
  if (valor === undefined || valor.startsWith('--')) throw new Error(`${nome} precisa de um valor`);
  return valor;
}
