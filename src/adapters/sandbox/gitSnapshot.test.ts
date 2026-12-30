import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, readdir, readlink, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { DockerSandboxOps } from './dockerSandbox';
import { SandboxRunner } from './sandboxRunner';
import { patchIdentity } from '../../core/domain/patchIdentity';

async function fixture() {
  const dir=await mkdtemp(join(tmpdir(),'hexa-pin-'));
  const git=(...args:string[])=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  git('init'); await writeFile(join(dir,'a.js'),'original');
  git('add','a.js'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','base');
  return {dir,git,sha:git('rev-parse','HEAD')};
}
test('materializa apenas bytes do commit fixado e registra a identidade do patch', async()=>{
  const {dir,sha}=await fixture();
  const patch=[{path:'a.js',content:'corrigido'}];
  const binding={baseSha:sha,patchSha256:patchIdentity(patch),candidates:[{path:'a.js',content:'original'}]};
  let checked=false;
  const ops=new DockerSandboxOps({projectDir:dir,runner:async args=>{
    const mount=args[args.indexOf('-v')+1];
    assert.ok(mount.endsWith(':/work:ro'));
    const root=mount.slice(0,-':/work:ro'.length);
    assert.equal(await readFile(join(root,'a.js'),'utf8'),'corrigido');
    await assert.rejects(readFile(join(root,'untracked')));
    checked=true;
    return {exitCode:0,output:'synthetic output',timedOut:false};
  }});
  try {
    await writeFile(join(dir,'a.js'),'dirty working tree');
    await writeFile(join(dir,'untracked'),'not tracked');
    const runner=new SandboxRunner(ops,{testCommand:['node','--test']});
    const result=await runner.verify(patch,binding);
    assert.ok(checked); assert.equal(result.evidence?.baseSha,sha); assert.equal(result.evidence?.patchSha256,binding.patchSha256);
    assert.equal(result.evidence?.checks[0].exitCode,0); assert.match(result.evidence!.checks[0].outputSha256,/^[0-9a-f]{64}$/);
    assert.equal(await readFile(join(dir,'a.js'),'utf8'),'dirty working tree');
    await assert.rejects(runner.verify(patch,{...binding,candidates:[{path:'a.js',content:'different'}]}),/não corresponde/);
    await assert.rejects(runner.verify(patch,{...binding,patchSha256:'x'}),/Identidade/);
  } finally {await rm(dir,{recursive:true,force:true});}
});
const commit=(git:(...a:string[])=>string)=>{
  git('add','-A'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','caso');
  return git('rev-parse','HEAD');
};
const semDocker=(dir:string,extra:Partial<{workRoot:string;maxSnapshotBytes:number}>={})=>
  new DockerSandboxOps({projectDir:dir,runner:async()=>{throw Error('não executar')},...extra});

test('snapshot recria links internos de arquivo e de pasta', async()=>{
  const {dir,git}=await fixture();
  try {
    await mkdir(join(dir,'regras/uma'),{recursive:true}); await writeFile(join(dir,'regras/uma/guia.md'),'guia');
    await mkdir(join(dir,'copia'));
    await symlink('../regras/uma',join(dir,'copia/uma')); await symlink('a.js',join(dir,'atalho.js'));
    const ops=semDocker(dir); const w=await ops.prepareWorkspace(commit(git));
    try {
      assert.equal(await readlink(join(w,'copia/uma')),'../regras/uma');
      assert.equal(await readFile(join(w,'copia/uma/guia.md'),'utf8'),'guia');
      // O patch não pode alterar um arquivo através de um link, nem no fim nem no meio do caminho.
      await assert.rejects(ops.writeFile(w,'atalho.js','x'),/regular/);
      await assert.rejects(ops.writeFile(w,'copia/uma/guia.md','x'),/link simbólico/);
      await assert.rejects(ops.readFile(w,'copia/uma/guia.md'),/link simbólico/);
      assert.equal(await readFile(join(w,'regras/uma/guia.md'),'utf8'),'guia');
    } finally {await ops.removeWorkspace(w);}
  } finally {await rm(dir,{recursive:true,force:true});}
});

for (const [caso,links] of [
  ['absoluto',[['fuga','/etc/hostname']]],
  ['relativo para fora',[['fuga','../../etc/hostname']]],
  ['para fora através de outro link',[['fundo','p/q/r'],['fuga','fundo/../../../../x']]],
  ['quebrado',[['fuga','nao-existe']]],
  ['circular',[['fuga','fuga2'],['fuga2','fuga']]],
] as [string,[string,string][]][]) test(`snapshot recusa link ${caso} e não deixa workspace parcial`, async()=>{
  const {dir,git}=await fixture(); const workRoot=await mkdtemp(join(tmpdir(),'hexa-root-'));
  try {
    await mkdir(join(dir,'p/q/r'),{recursive:true}); await writeFile(join(dir,'p/q/r/f'),'f');
    for (const [nome,alvo] of links) await symlink(alvo,join(dir,nome));
    await assert.rejects(semDocker(dir,{workRoot}).prepareWorkspace(commit(git)),/link/i);
    assert.deepEqual(await readdir(workRoot),[]);
  } finally {await rm(dir,{recursive:true,force:true}); await rm(workRoot,{recursive:true,force:true});}
});

test('snapshot deixa segredos de fora sem recusar o repositório', async()=>{
  const {dir,git}=await fixture();
  try {
    await mkdir(join(dir,'locales')); await mkdir(join(dir,'dist'));
    for (const f of ['.npmrc','.env.production','locales/auth.json','dist/a.js']) await writeFile(join(dir,f),'segredo');
    const ops=semDocker(dir); const w=await ops.prepareWorkspace(commit(git));
    try {
      assert.equal(await readFile(join(w,'a.js'),'utf8'),'original');
      for (const f of ['.npmrc','.env.production','locales/auth.json','dist/a.js']) await assert.rejects(readFile(join(w,f)),{code:'ENOENT'});
    } finally {await ops.removeWorkspace(w);}
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('snapshot aceita dois-pontos no nome, e o patch continua recusando', async()=>{
  const {dir,git}=await fixture();
  try {
    await writeFile(join(dir,'infra:status.mjs'),'ok');
    const ops=semDocker(dir); const w=await ops.prepareWorkspace(commit(git));
    try {
      assert.equal(await readFile(join(w,'infra:status.mjs'),'utf8'),'ok');
      await assert.rejects(ops.writeFile(w,'infra:status.mjs','x'),/inseguro/);
    } finally {await ops.removeWorkspace(w);}
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('snapshot recusa submódulo', async()=>{
  const {dir,git,sha}=await fixture();
  try {
    git('update-index','--add','--cacheinfo',`160000,${sha},sub`);
    git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','sub');
    await assert.rejects(semDocker(dir).prepareWorkspace(git('rev-parse','HEAD')),/entrada não permitida/);
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('limite do snapshot é configurável e a recusa informa o tamanho', async()=>{
  const {dir,git}=await fixture();
  try {
    await writeFile(join(dir,'grande.bin'),Buffer.alloc(3_000_000,7)); const sha=commit(git);
    await assert.rejects(semDocker(dir,{maxSnapshotBytes:2_000_000}).prepareWorkspace(sha),/3\.0 MB.*2\.0 MB/);
    const ops=semDocker(dir,{maxSnapshotBytes:4_000_000}); const w=await ops.prepareWorkspace(sha);
    try {assert.deepEqual(await readFile(join(w,'grande.bin')),Buffer.alloc(3_000_000,7));} finally {await ops.removeWorkspace(w);}
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('snapshot com milhares de arquivos não abre um processo por arquivo', async()=>{
  const {dir,git}=await fixture();
  try {
    await mkdir(join(dir,'n')); for (let i=0;i<3000;i++) await writeFile(join(dir,'n',`${i}.txt`),i%7?`linha ${i}\n`:'');
    const ops=semDocker(dir); const sha=commit(git); const inicio=Date.now(); const w=await ops.prepareWorkspace(sha);
    try {
      assert.ok(Date.now()-inicio<5_000,`levou ${Date.now()-inicio} ms`);
      for (const i of [0,1,2999]) assert.equal(await readFile(join(w,'n',`${i}.txt`),'utf8'),i%7?`linha ${i}\n`:'');
    } finally {await ops.removeWorkspace(w);}
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('smoke real: snapshot fixado valida patch no Docker com volume somente leitura', {skip: process.env.HEXATRIAGE_SMOKE_DOCKER !== '1'},async()=>{
  const {dir,git}=await fixture();
  try {
    await writeFile(join(dir,'a.js'),'module.exports=0;');
    await writeFile(join(dir,'a.test.js'),"const t=require('node:test');const a=require('node:assert/strict');t('regressao',()=>a.equal(require('./a.js'),1));");
    git('add','.'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture');
    const sha=git('rev-parse','HEAD');
    const runner=new SandboxRunner(new DockerSandboxOps({projectDir:dir}),{testCommand:['node','--test'],timeoutMs:120_000});
    const candidate=[{path:'a.js',content:'module.exports=0;'}];
    const patch=[{path:'a.js',content:'module.exports=1;'}];
    const result=await runner.verify(patch,{baseSha:sha,patchSha256:patchIdentity(patch),candidates:candidate});
    assert.equal(result.passed,true,result.summary);
    assert.equal(result.evidence?.patchSha256,patchIdentity(patch));
  } finally {await rm(dir,{recursive:true,force:true});}
});
