import test from 'node:test';
import assert from 'node:assert/strict';
import { pilotApproval } from './pilotApproval';
import type { FilaConfig } from './processar-fila';
const config:FilaConfig={tickets:{tipo:'mcp',connector:{command:'node'},mcp:{listTool:'list',getTool:'get',fields:{id:'id',title:'title',description:'description'}}},fila:{entrada:'in',resultados:'out'},repositorio:{owner:'owner',repo:'synthetic-fixture'},sandbox:{commands:[{name:'test',command:['node','--test']}]},modo:'planejar',limite:1};
const env={HEXATRIAGE_PILOT_REPO:'owner/synthetic-fixture',HEXATRIAGE_PILOT_BASE_SHA:'a'.repeat(40),HEXATRIAGE_PILOT_PROVIDER:'ollama',HEXATRIAGE_PROVIDER:'ollama',HEXATRIAGE_PILOT_MODEL:'model',HEXATRIAGE_MODEL:'model'};
test('piloto exige allowlist, SHA, modelo, MCP e limite de um',()=>{
 assert.deepEqual(pilotApproval(config,['--piloto'],env),[]);
 assert.ok(pilotApproval(config,['--piloto'],{}).length>0);
 assert.ok(pilotApproval({...config,limite:2},['--piloto'],env).length>0);
 assert.ok(pilotApproval({...config,repositorio:{owner:'vinimartins',repo:'hexatriage'}},['--piloto'],{...env,HEXATRIAGE_PILOT_REPO:'vinimartins/hexatriage'}).length>0);
 assert.ok(pilotApproval(config,['--piloto'],{...env,HEXATRIAGE_MODEL:'unapproved'}).length>0);
});
test('escrita piloto requer confirmação separada e modo explícito',()=>{
 const c={...config,modo:'executar' as const};
 assert.ok(pilotApproval(c,['--piloto','--confirmar'],env).length>0);
 assert.ok(pilotApproval(c,['--confirmar-piloto'],env).length>0);
 assert.deepEqual(pilotApproval(c,['--piloto','--confirmar','--confirmar-piloto'],env),[]);
 assert.deepEqual(pilotApproval(config,[],{}),[]);
});
