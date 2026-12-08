#!/usr/bin/env node
// Gera wrangler.generated.toml a partir do template versionado (wrangler.toml).
//
// Por que existe: o repositório não deve carregar o ID real do D1 nem os
// identificadores do Cloudflare Access. O deploy injeta esses valores por
// variáveis de ambiente (GitHub Actions vars ou ambiente local) e gera um
// arquivo efêmero, ignorado pelo git.
//
// Uso:
//   D1_DATABASE_ID=... ACCESS_TEAM_DOMAIN=... ACCESS_AUD=... npm run render:wrangler
//
// O script falha com mensagem clara se alguma variável estiver ausente e nunca
// imprime os valores recebidos.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const templatePath = path.join(root, 'wrangler.toml');
const outputPath = path.join(root, 'wrangler.generated.toml');

const placeholders = [
  ['SUBSTITUA_PELO_ID_DO_SEU_D1', process.env.D1_DATABASE_ID, 'D1_DATABASE_ID'],
  ['SUA_EQUIPE.cloudflareaccess.com', process.env.ACCESS_TEAM_DOMAIN, 'ACCESS_TEAM_DOMAIN'],
  ['SEU_AUD_DO_ACCESS', process.env.ACCESS_AUD, 'ACCESS_AUD'],
];

const missing = placeholders
  .filter(([, value]) => !value || !value.trim())
  .map(([, , name]) => name);

if (missing.length > 0) {
  console.error(
    `[render-wrangler] Variáveis ausentes: ${missing.join(', ')}. ` +
      'Defina-as no ambiente ou nos vars do GitHub Actions.'
  );
  process.exit(1);
}

let template = await readFile(templatePath, 'utf8');

for (const [placeholder, value, name] of placeholders) {
  if (!template.includes(placeholder)) {
    console.error(
      `[render-wrangler] Placeholder "${placeholder}" não encontrado em wrangler.toml. ` +
        'Atualize o template ou este script.'
    );
    process.exit(1);
  }
  if (/[\r\n]/.test(value)) {
    console.error(`[render-wrangler] ${name} contém quebra de linha; valor recusado.`);
    process.exit(1);
  }
  template = template.split(placeholder).join(value.trim());
}

if (/SUBSTITUA_PELO_ID_DO_SEU_D1|SUA_EQUIPE\.cloudflareaccess\.com|SEU_AUD_DO_ACCESS/.test(template)) {
  console.error('[render-wrangler] Ainda há placeholders no arquivo gerado; abortando.');
  process.exit(1);
}

await writeFile(outputPath, template, { mode: 0o600 });
console.log('[render-wrangler] wrangler.generated.toml gerado (modo 600, fora do git).');
