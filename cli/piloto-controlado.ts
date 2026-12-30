// Piloto estritamente local: MCP stdio real, Git temporário, modelo determinístico.
// Com --docker, sandbox REAL (sem rede), sem token e sem adaptador de escrita externo.
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectStdioToolCaller } from '../src/adapters/mcp/stdioToolCaller';
import { McpTicketSource } from '../src/adapters/mcp/mcpTicketSource';
import { DockerSandboxOps } from '../src/adapters/sandbox/dockerSandbox';
import { SandboxRunner } from '../src/adapters/sandbox/sandboxRunner';
import { processarFila } from '../src/core/usecases/processarFila';
import { patchIdentity, sha256 } from '../src/core/domain/patchIdentity';
import type { RepositoryPort, PullRequestPort, SandboxPort, LanguageModelPort } from '../src/core/ports/triagePorts';
import type { ResultadoDaFila } from '../src/core/ports/filaPort';
import { redactSensitiveData } from '../src/oss/piiRedactor';

const FILE='total.js', ORIGINAL='module.exports=0;\n', CORRIGIDO='module.exports=1;\n';
const items=['PILOT-OK','PILOT-SCOPE','PILOT-FAIL'].map(ticketId=>({ticketId,candidatePaths:[FILE]}));
const fixture=items.map(i=>({id:i.ticketId,titulo:i.ticketId,descricao:'Chamado sintético sem dados pessoais.'}));
const git=(dir:string,...args:string[])=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:15000});
export async function runLocalPilot(docker:boolean) {
  const dir=await mkdtemp(join(tmpdir(),'hexa-pilot-repo-'));
  const data=await mkdtemp(join(tmpdir(),'hexa-pilot-tickets-'));
  let mcp:Awaited<ReturnType<typeof connectStdioToolCaller>>|undefined;
  try {
    git(dir,'init'); await writeFile(join(dir,FILE),ORIGINAL);
    await writeFile(join(dir,'total.test.js'),"const test=require('node:test'); const assert=require('node:assert/strict'); test('regressao',()=>assert.equal(require('./total'),1));\n");
    git(dir,'add','.'); git(dir,'-c','user.name=Pilot Fixture','-c','user.email=fixture@example.invalid','commit','-m','synthetic baseline');
    const baseSha=git(dir,'rev-parse','HEAD').trim();
    const ticketFile=join(data,'tickets.json'); await writeFile(ticketFile,JSON.stringify(fixture));
    mcp=await connectStdioToolCaller({command:process.execPath,args:['--import','tsx',resolve('connectors/exemplo-json/server.ts'),ticketFile]});
    const tickets=new McpTicketSource(mcp,{listTool:'listar_chamados',getTool:'ver_chamado',listPath:'chamados',fields:{id:'id',title:'titulo',description:'descricao'}});
    const list=await tickets.listTickets(10);
    if(list.length!==3 || list.some((t,i)=>t.id!==items[i].ticketId))throw Error('Contrato MCP divergente.');
    let missingRejected=false;
    try{await tickets.fetchTicket('PILOT-INEXISTENTE');}catch{missingRejected=true;}
    if(!missingRejected)throw Error('Chamado ausente foi aceito.');
    let invalidRejected=false;
    try{const result=await mcp.callTool('listar_chamados',{limite:0}) as {isError?:boolean};invalidRejected=result.isError===true;}catch{invalidRejected=true;}
    if(!invalidRejected)throw Error('Contrato de entrada inválida foi aceito.');
    let writes=0;
    const deny=async():Promise<never>=>{writes++;throw Error('Escrita externa recusada no piloto local.');};
    const repository:RepositoryPort={
      async readFile(path){if(path!==FILE)throw Error('Escopo não autorizado');return git(dir,'show',baseSha+':'+path);},
      createBranch:deny,commitFiles:deny,
    };
    const pullRequests:PullRequestPort={openPullRequest:deny};
    let scenario='';
    const model:LanguageModelPort={
      async diagnose(ticket){scenario=ticket.id;return {rootCause:'fixture controlada',blastRadiusFiles:scenario==='PILOT-SCOPE'?['fora.js']:[FILE]};},
      async proposePatch(){return [{path:FILE,content:scenario==='PILOT-FAIL'?'module.exports=2;\n':CORRIGIDO}];}
    };
    const runner=new SandboxRunner(new DockerSandboxOps({projectDir:dir}),{testCommand:['node','--test'],timeoutMs:120000});
    let sandboxCalls=0;
    // Sem Docker, apenas teste de transporte + simulação explícita.
    const sandbox:SandboxPort={
      async verify(patch,binding){
        sandboxCalls++;
        if(docker)return runner.verify(patch,binding);
        const passed=patch[0].content===CORRIGIDO;
        return {passed,summary:'SIMULAÇÃO sem Docker',...(binding&&passed?{evidence:{baseSha:binding.baseSha,patchSha256:binding.patchSha256,checks:[{name:'fixture-simulada',exitCode:0,durationMs:0,outputSha256:sha256('mock'),timedOut:false}]}}:{})};
      }
    };
    const registros:ResultadoDaFila[]=[];
    const resultados=await processarFila({fila:{pendentes:async()=>items,registrar:async r=>{registros.push(r);}},limite:3,modo:'planejar',deps:{tickets,repository,model,sandbox,pullRequests,baseSha,baseRef:'main',redact:s=>redactSensitiveData(s).redactedText}});
    const valid=resultados.length===3&&resultados[0].status==='planejado'&&resultados[1].status==='escalado'&&resultados[2].status==='escalado'&&writes===0&&sandboxCalls===4&&registros.length===3&&
      resultados[0].evidence?.baseSha===baseSha&&resultados[0].evidence?.patchSha256===patchIdentity([{path:FILE,content:CORRIGIDO}])&&git(dir,'rev-parse','HEAD').trim()===baseSha&&git(dir,'status','--porcelain').trim()===''&&await readFile(join(dir,FILE),'utf8')===ORIGINAL;
    if(!valid)throw Error('Aceite do piloto local falhou.');
    return {tipo:'piloto-local-sintetico',transporteMcp:'stdio-real',modelo:'fixture-deterministica-sem-LLM',sandbox:docker?'docker-real':'simulada',publicacao:'nenhuma',baseSha,contratos:{listagem:true,chamadoAusenteRecusado:missingRejected,argumentoInvalidoRecusado:invalidRejected},writes,sandboxCalls,resultados,G3:'não avaliado em piloto real',G4:'não avaliado em piloto real'};
  } finally {await mcp?.close();await rm(dir,{recursive:true,force:true});await rm(data,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  runLocalPilot(process.argv.includes('--docker')).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{console.error('Piloto local falhou; nenhuma escrita externa autorizada.');process.exitCode=1;});
}
