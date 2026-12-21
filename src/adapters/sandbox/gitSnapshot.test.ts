import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, symlink } from 'node:fs/promises';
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
test('snapshot recusa entradas não regulares e não deixa workspace parcial', async()=>{
  const {dir,git}=await fixture();
  try {
    await symlink('a.js',join(dir,'link'));
    git('add','link'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','link');
    const ops=new DockerSandboxOps({projectDir:dir,runner:async()=>{throw Error('não executar')}});
    await assert.rejects(ops.prepareWorkspace(git('rev-parse','HEAD')),/entrada não permitida/);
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
