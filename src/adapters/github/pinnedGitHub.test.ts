import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubAdapter, type FetchLike } from './githubAdapter';
import { patchIdentity } from '../../core/domain/patchIdentity';

const base='a'.repeat(40), head='b'.repeat(40);
const files=[{path:'a.js',content:'correct'}];
const digest=patchIdentity(files);
const branch='hexatriage/test-'+base.slice(0,12)+'-'+digest.slice(0,16);
function mock(resume=false, divergent=false) {
  let current=resume?head:base; let existing=resume;
  const writes:string[]=[];
  const fetch:FetchLike=async(url,init)=>{
    const u=new URL(url);const path=u.pathname.replace(/^\/repos\/[^/]+\/[^/]+/,'');const m=init.method;
    const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status});
    if(m==='GET'&&path==='/git/ref/heads/main')return json({object:{sha:base}});
    if(m==='GET'&&path==='/git/ref/heads/'+branch)return json({object:{sha:current}});
    if(m==='POST'&&path==='/git/refs'){writes.push(path);return json({},resume?422:201);}
    if(m==='GET'&&path==='/git/commits/'+base)return json({tree:{sha:'t0'}});
    if(m==='GET'&&path==='/git/commits/'+head)return json({tree:{sha:divergent?'different':'t1'},parents:[{sha:base}]});
    if(m==='GET'&&path==='/git/trees/t0')return json({tree:[{path:'a.js',type:'blob',mode:'100755'}]});
    if(m==='POST'&&path==='/git/blobs')return json({sha:'blob'});
    if(m==='POST'&&path==='/git/trees'){assert.equal(JSON.parse(String(init.body)).tree[0].mode,'100755');return json({sha:'t1'});}
    if(m==='POST'&&path==='/git/commits'){writes.push(path);return json({sha:head});}
    if(m==='PATCH'&&path==='/git/refs/heads/'+branch){assert.equal(JSON.parse(String(init.body)).force,false);current=head;writes.push(path);return json({});}
    const pr={html_url:'https://example.invalid/pull/1',draft:true,state:'open',head:{sha:head},base:{sha:base}};
    if(m==='GET'&&path==='/pulls')return json(existing?[pr]:[]);
    if(m==='POST'&&path==='/pulls'){writes.push(path);existing=true;return json(pr);}
    return json({},599);
  };
  return {writes,adapter:new GitHubAdapter({owner:'dono',repo:'repo',token:'test-token',fetch,pinnedSha:base})};
}
const draft={branch,baseRef:'main',title:'x',body:'x',draft:true as const,evidence:{baseSha:base,patchSha256:digest,checks:[{name:'test',exitCode:0,durationMs:1,outputSha256:'c'.repeat(64),timedOut:false}]}};
test('snapshot publica apenas commit filho do SHA e PR draft correspondente',async()=>{
  const {adapter,writes}=mock();
  await adapter.createBranch(branch,'main'); await adapter.commitFiles(branch,files,'x');
  await adapter.openPullRequest(draft); await adapter.openPullRequest(draft);
  assert.equal(writes.filter(x=>x==='/pulls').length,1);
});
test('retomada valida commit e PR existente; divergência recusa alteração de ref',async()=>{
  const {adapter,writes}=mock(true);
  await adapter.createBranch(branch,'main'); await adapter.commitFiles(branch,files,'x'); await adapter.openPullRequest(draft);
  assert.ok(!writes.some(x=>x==='/git/commits'||x==='/pulls'||x.startsWith('/git/refs/heads/')));
  const other=mock(true,true);
  await other.adapter.createBranch(branch,'main');
  await assert.rejects(other.adapter.commitFiles(branch,files,'x'),/diverge/);
  assert.ok(!other.writes.some(x=>x.startsWith('/git/refs/heads/')));
});
