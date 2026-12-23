import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SmithRegistro } from './smithRegistro';
import { triarEmailDeAlerta } from '../../core/domain/alertaEmail';
import { avaliar } from '../../core/domain/correlacaoMissao';
import { planejar } from '../../core/domain/decisaoAlerta';

const alerta = triarEmailDeAlerta({
  remetente: 'noreply@notify.cloudflare.com',
  assunto: 'Limite diário de solicitações do Workers excedido',
  corpoTexto: 'Sua conta excedeu o limite diário de 100 mil solicitações para Workers.',
  recebidoEm: '2026-12-22T21:21:56-03:00',
})!;

test('mesma chave registrada duas vezes (ciclo refeito) grava uma intenção só', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'smith-'));
  const caminho = join(dir, 'registro.jsonl');
  const smith = new SmithRegistro(caminho);
  const veredito = avaliar(alerta, []);
  const primeira = await smith.prepararMissao(alerta, veredito, planejar(alerta));
  const segunda = await new SmithRegistro(caminho).prepararMissao(alerta, veredito, planejar(alerta));
  const linhas = (await readFile(caminho, 'utf8')).trim().split('\n');
  assert.equal(linhas.length, 1);
  assert.equal(JSON.parse(linhas[0]).chaveDedupe, alerta.chaveDedupe);
  assert.equal(segunda.registrado, primeira.registrado);
  assert.equal(segunda.escritaExecutada, false);
});
