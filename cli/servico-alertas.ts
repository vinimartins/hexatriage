// Serviço autônomo de alertas por e-mail (um ciclo por execução; agende
// com cron/hook). Uso:
//   outlook-mail search 'cloudflare.com' | npx tsx cli/servico-alertas.ts \
//     --spool <spool.jsonl> --estado <estado.json> --smith <registro.jsonl> \
//     [--candidatas <missoes.json>] [--coletar]
// --coletar lê o JSON do conector Outlook do stdin e deposita no spool.
// Para verificar o remetente, o conector deve incluir internetMessageHeaders
// (Graph, com $select); sem isso o alerta entra como "não verificado".
// Candidatas: JSON [{numero,titulo,estado,rotulos,url}] buscado de forma
// sequencial/espaçada no GitHub pelo processo autorizado (anti-429).
// Saída: JSON do ciclo; checkpoint só quando importa. Sem chave BYOK no
// ambiente, o enriquecimento é pulado e o ciclo segue determinístico.
import { readFile } from 'node:fs/promises';
import { SpoolEmailAlertSource } from '../src/adapters/email/spoolEmailAlertSource';
import { EstadoArquivo } from '../src/adapters/email/estadoArquivo';
import { depositarNoSpool, extrairAlertas } from '../src/adapters/email/coletorOutlook';
import { EnriquecedorByok } from '../src/adapters/email/enriquecedorByok';
import { SmithRegistro } from '../src/adapters/email/smithRegistro';
import { BuscaMissoesGithub } from '../src/adapters/email/buscaMissoesGithub';
import { MedidorArquivo } from '../src/adapters/email/medidorArquivo';
import { executarCiclo } from '../src/core/usecases/servicoAlertas';
import type { MissaoCandidata } from '../src/core/domain/correlacaoMissao';
import { lerArgumento } from './args';

const arg = (nome: string) => {
  try { return lerArgumento(process.argv, nome); }
  catch (erro) { console.error(`erro: ${(erro as Error).message}`); process.exit(2); }
};
const spool = arg('--spool') ?? 'alertas-spool.jsonl';
const estado = arg('--estado') ?? 'alertas-estado.json';
const smith = arg('--smith') ?? 'smith-intencoes.jsonl';
const repo = arg('--repo');
const medicao = arg('--medicao');

if (process.argv.includes('--coletar')) {
  const stdin = await new Promise<string>((resolve) => {
    let dados = '';
    process.stdin.on('data', (c) => { dados += c; });
    process.stdin.on('end', () => resolve(dados));
  });
  const depositados = await depositarNoSpool(spool, extrairAlertas(stdin));
  console.error(`coletor: ${depositados} alerta(s) novo(s) no spool`);
}

let candidatas: MissaoCandidata[] = [];
const caminhoCandidatas = arg('--candidatas');
if (caminhoCandidatas) {
  try { candidatas = JSON.parse(await readFile(caminhoCandidatas, 'utf8')) as MissaoCandidata[]; }
  catch { console.error(`aviso: candidatas ilegíveis em ${caminhoCandidatas}; seguindo sem correlação`); }
}

const resultado = await executarCiclo({
  fonte: new SpoolEmailAlertSource(spool),
  estado: new EstadoArquivo(estado),
  buscaMissoes: repo ? new BuscaMissoesGithub(repo) : { buscarCandidatas: async () => candidatas },
  medidor: medicao ? new MedidorArquivo(medicao) : undefined,
  enriquecedor: new EnriquecedorByok(),
  smith: new SmithRegistro(smith),
});
console.log(JSON.stringify(resultado, null, 2));
if (resultado.checkpoint) console.error(`CHECKPOINT:\n${resultado.checkpoint}`);
