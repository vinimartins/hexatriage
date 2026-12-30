import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { comRetomada, impressaoDoChamado, lerConfigItil, lerNumeros } from './triagem-itil';

test('configuração de exemplo é válida e resolve caminhos a partir da pasta dela', () => {
  const config = lerConfigItil(JSON.parse(readFileSync('connectors/github-issues/itil.exemplo.json', 'utf8')), '/base/connectors/github-issues');
  assert.equal(config.saida, '/base/data/itil');
  assert.equal(config.metas.P1.respostaHoras, 4);
});

test('configuração inválida lista todos os problemas de uma vez', () => {
  assert.throws(
    () => lerConfigItil({ limite: 99, metas: { P9: {} } }, '/base'),
    (e: Error) => ['repositorio.owner', 'codigo.ref', 'saida', 'limite', 'metas.P9'].every((c) => e.message.includes(c))
  );
});

test('números de issue aceitam # e recusam o que não é número', () => {
  assert.deepEqual(lerNumeros('#12, 34,12'), [12, 34]);
  assert.throws(() => lerNumeros('12,abc'), /números/);
});

test('impressão muda com o texto do chamado e com comentário novo', () => {
  const chamado = { titulo: 'a', corpo: 'b', comentarios: [] };
  const comentario = { criadoEm: '2026-12-02T00:00:00Z', corpo: 'Entregue.', daEquipe: true };
  assert.equal(impressaoDoChamado(chamado), impressaoDoChamado({ ...chamado }));
  assert.notEqual(impressaoDoChamado(chamado), impressaoDoChamado({ ...chamado, corpo: 'c' }));
  assert.notEqual(impressaoDoChamado(chamado), impressaoDoChamado({ ...chamado, comentarios: [comentario] }));
});

test('retomada não repete turno respondido nem guarda falha', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'hexatriage-turnos-'));
  try {
    let chamadas = 0;
    const agente = comRetomada(async (_instrucao, dados) => {
      chamadas += 1;
      if (dados === 'sem cota' && chamadas === 2) throw new Error('HTTP 429');
      return `resposta ${chamadas}`;
    }, pasta);
    assert.equal(await agente('n1', 'a'), 'resposta 1');
    await assert.rejects(agente('n2', 'sem cota'), /429/);
    assert.equal(await agente('n1', 'a'), 'resposta 1');
    assert.equal(await agente('n2', 'sem cota'), 'resposta 3');
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
