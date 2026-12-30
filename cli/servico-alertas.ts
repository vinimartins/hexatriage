// Serviço autônomo de alertas por e-mail (um ciclo por execução; agende
// com cron/hook). Uso:
//   outlook-mail search 'cloudflare.com' | npx tsx cli/servico-alertas.ts \
//     --spool <spool.jsonl> --estado <estado.json> --smith <registro.jsonl> \
//     [--candidatas <missoes.json>] [--coletar]
// --coletar lê o JSON do conector Outlook do stdin e deposita no spool.
// --medir-cota mede a cota diária pela GraphQL Analytics API da Cloudflare
// (CLOUDFLARE_WORKERS_API_TOKEN + CLOUDFLARE_ACCOUNT_ID): alerta em 75%, 90%
// e excedido antes do e-mail, com fonte autenticada; 1 consulta por ciclo.
// TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID (opcionais): o checkpoint vai ao
// Telegram, inclusive quando a própria medição falha (1x por dia; saída 4).
// Falha de entrega fica pendente em <spool>.telegram-pendente e é reenviada
// no ciclo seguinte (saída 3).
// --graph coleta direto do Microsoft Graph (coletor próprio, com os
// cabeçalhos de autenticação) e deposita no spool; exige GRAPH_CLIENT_ID e
// um graph-login prévio (docs/coletor-graph.md). [--graph-horas 48]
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
import { configCota, configGraph, configTelegram, lerArgumento } from './args';
import { entregarCheckpoint, NotificadorTelegram } from '../src/adapters/notificacao/notificadorTelegram';
import { MedidorCotaCloudflare } from '../src/adapters/cloudflare/medidorCotaCloudflare';
import { ColetorGraph } from '../src/adapters/email/coletorGraph';
import { TokenGraphArquivo } from '../src/adapters/email/graphToken';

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

if (process.argv.includes('--graph')) {
  let config;
  try { config = configGraph(process.argv, process.env); }
  catch (erro) { console.error(`erro: ${(erro as Error).message}`); process.exit(2); }
  const horas = Number(arg('--graph-horas') ?? 48);
  const token = new TokenGraphArquivo(config.caminhoToken, config.clientId, config.tenant);
  try {
    const emails = await new ColetorGraph(() => token.obter()).coletar(Number.isFinite(horas) && horas > 0 ? horas : 48);
    const depositados = await depositarNoSpool(spool, emails);
    console.error(`coletor Graph: ${depositados} alerta(s) novo(s) no spool`);
  } catch (erro) {
    console.error(`erro no coletor Graph: ${(erro as Error).message}`);
    process.exit(1);
  }
}

let candidatas: MissaoCandidata[] = [];
const caminhoCandidatas = arg('--candidatas');
if (caminhoCandidatas) {
  try { candidatas = JSON.parse(await readFile(caminhoCandidatas, 'utf8')) as MissaoCandidata[]; }
  catch { console.error(`aviso: candidatas ilegíveis em ${caminhoCandidatas}; seguindo sem correlação`); }
}

let telegram: NotificadorTelegram | undefined;
try {
  const tg = configTelegram(process.env);
  if (tg) telegram = new NotificadorTelegram(tg.token, tg.chatId);
} catch (erro) { console.error(`erro: ${(erro as Error).message}`); process.exit(2); }

let medidorCota: MedidorCotaCloudflare | undefined;
if (process.argv.includes('--medir-cota')) {
  try {
    const cota = configCota(process.env);
    medidorCota = new MedidorCotaCloudflare(cota.token, cota.accountId, undefined, { limite: cota.limite });
  } catch (erro) { console.error(`erro: ${(erro as Error).message}`); process.exit(2); }
}

const resultado = await executarCiclo({
  fonte: new SpoolEmailAlertSource(spool),
  estado: new EstadoArquivo(estado),
  buscaMissoes: repo ? new BuscaMissoesGithub(repo) : { buscarCandidatas: async () => candidatas },
  fontesTriadas: medidorCota ? [medidorCota] : [],
  medidor: medicao ? new MedidorArquivo(medicao) : medidorCota,
  enriquecedor: new EnriquecedorByok(),
  smith: new SmithRegistro(smith),
});
console.log(JSON.stringify(resultado, null, 2));
if (resultado.falhaBusca) console.error(`AVISO: ${resultado.falhaBusca}`);
if (resultado.falhasFontes?.length) {
  console.error(`AVISO: fonte(s) falharam: ${resultado.falhasFontes.join(' | ')}`);
  process.exitCode = 4; // ciclo sem medição não pode parecer sucesso no systemd
}
if (resultado.checkpoint) console.error(`CHECKPOINT:\n${resultado.checkpoint}`);
if (telegram) {
  const entrega = await entregarCheckpoint(telegram, resultado.checkpoint, `${spool}.telegram-pendente`);
  if (entrega.enviado) console.error('telegram: checkpoint entregue');
  if (entrega.pendente) {
    console.error(`telegram: entrega falhou, fica pendente para o próximo ciclo (${entrega.erro})`);
    process.exitCode = 3;
  }
}
