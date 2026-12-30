// Uso: npx tsx cli/triar-alertas-email.ts <spool.jsonl>
// Lê o spool de e-mails de alerta e imprime a triagem em JSON.
import { SpoolEmailAlertSource } from '../src/adapters/email/spoolEmailAlertSource';
import { triarCaixa } from '../src/core/domain/alertaEmail';

const caminho = process.argv[2];
if (!caminho) {
  console.error('uso: triar-alertas-email <spool.jsonl>');
  process.exit(2);
}
const emails = await new SpoolEmailAlertSource(caminho).buscarNovos();
console.log(JSON.stringify(triarCaixa(emails), null, 2));
