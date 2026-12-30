import test from 'node:test';
import assert from 'node:assert/strict';
import { runLocalPilot } from './piloto-controlado';

test('piloto real MCP local, fixture Git e planejamento sem escrita', async()=>{
  const r=await runLocalPilot(false);
  assert.equal(r.transporteMcp,'stdio-real');
  assert.equal(r.sandbox,'simulada');
  assert.equal(r.writes,0);
  assert.deepEqual(r.resultados.map(x=>x.status),['planejado','escalado','escalado']);
  assert.equal(r.G4,'não avaliado em piloto real');
});
test('smoke real: piloto MCP e Docker com três resultados e zero escrita externa',{skip:process.env.HEXATRIAGE_SMOKE_DOCKER!=='1'},async()=>{
  const r=await runLocalPilot(true);
  assert.equal(r.sandbox,'docker-real');
  assert.equal(r.writes,0);
  assert.deepEqual(r.resultados.map(x=>x.status),['planejado','escalado','escalado']);
});
