// Isolated storage only: no receiver, network or game writes. Run: node scripts/test-kakomare-hold-race.mjs node|chromium|webkit /path/to/game
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const [engine,game]=process.argv.slice(2);
const handoff=readFileSync(join(game,'src/app/start-handoff.mjs'),'utf8');
assert.equal(createHash('sha256').update(handoff).digest('hex'),'0c6b228dac20402f4fd8cd85270a0acea68defe808a9cbda8c3e0939dba13ba7');
const oldSrc=handoff.replace(/^export /gm,'')+';return makeStartHandoff';
const uid=n=>'12345678-1234-4123-8123-'+String(n).padStart(12,'0');
const before=Date.parse('2026-12-31T14:59:59.999Z');
const row=n=>({id:uid(n),run:uid(500),startedAt:before,slug:'kakomare'});
// The split between prepare and commit forces both readers to observe absence
// before either writer runs. Never split an actual game function.
function actor(store){
 const base='isolated:kakomare:named-hold:';
 const v1=base+'v1:',v2=base+'v2:';
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
 function encode(r){
    if(!r||!uuid(r.id)||!uuid(r.run)||r.slug!=='kakomare'||!Number.isSafeInteger(r.startedAt)||
       r.startedAt<=0||r.startedAt>8640000000000000||Object.keys(r).length!==4)throw Error('invalid');
    return JSON.stringify({id:r.id,run:r.run,startedAt:r.startedAt,slug:r.slug});
 }
 const key=(r,legacy)=>legacy?v1+r.id:v2+r.id+':'+r.run+':'+r.startedAt;
 let pending;
 return async function({op,r,legacy,fault,old}){
   if(op==='prepare'){
     pending=null;
     try{
       const value=encode(r),k=key(r,legacy),found=store.getItem(k);
       if(found!==null)return found===value?'same':'conflict';
       pending={k,value}; return 'empty';
     }catch{return 'hold'}
   }
   if(op==='commit'){
     if(!pending)return 'hold';
     const {k,value}=pending; pending=null;
     try{
       if(fault==='quota')throw Error('quota');
       if(fault!=='noop')store.setItem(k,value);
       return store.getItem(k)===value?'stored':'hold';
     }catch{return 'hold'}
   }
   if(op==='corrupt'){store.setItem(key(r,false),fault);return true}
   if(op==='reader'){
     const calls=[];
     const a=Function(old)()({slug:'kakomare',host:{location:{origin:'https://chameleonjp.com'},navigator:{onLine:true}},
       storage:store,enabled:true,legacyOnly:true,newId:()=>r.id,now:()=>r.startedAt,
       load:async()=>({recordPlayStart:Object.assign((slug,rec)=>{calls.push(rec.id);return true},{batchOnlyProtocol:1})})});
     await a.resume();const before=calls.length;
     a.recordStart();await a.resume();a.dispose();return {before,calls};
   }
   if(op!=='scan'||!uuid(r.id))throw Error('op');
   const entries=[],distinct=new Set();
   try{
     const length=store.length;
     for(let i=0;i<length;i++){
       const k=store.key(i);if(!k)throw Error('missing');
       if(k!==v1+r.id&&!k.startsWith(v2+r.id+':'))continue;
       const raw=store.getItem(k),item=JSON.parse(raw);
       if(encode(item)!==raw||item.id!==r.id||key(item,k===v1+r.id)!==k)throw Error('bad');
       distinct.add(raw);entries.push([k,raw]);
     }
     if(store.length!==length||entries.some(([k,x])=>store.getItem(k)!==x))throw Error('changed');
     return {state:['missing','observed-only'][distinct.size]??'conflict',entries:entries.sort(),send:false};
   }catch{return {state:'unreadable',send:false}}
 };
}
if(process.send){
 const dispatch=actor(localStorage);
 process.on('message',async input=>process.send(await dispatch(input)));
}else{
 assert.ok(['node','chromium','webkit'].includes(engine));
 const dir=mkdtempSync(join(tmpdir(),'hold-race-')),unexpected=[];
 let ctx;
 async function tab(){
   if(engine==='node'){
     const proc=fork(fileURLToPath(import.meta.url),[engine,game],{execArgv:['--experimental-webstorage','--disable-warning=ExperimentalWarning','--localstorage-file='+join(dir,'holds.db')]});
     return {call:async input=>{
       const next=once(proc,'message',{signal:AbortSignal.timeout(5000)});proc.send(input);return (await next)[0];
     },close:async()=>{const end=once(proc,'exit');proc.disconnect();assert.deepEqual(await end,[0,null])}};
   }
   if(!ctx){
     const tool=createRequire(join(process.cwd(),'package.json'))('playwright')[engine];
     ctx=await tool.launchPersistentContext(dir,{headless:true,serviceWorkers:'block'});
     await ctx.routeWebSocket('**/*',ws=>{unexpected.push('socket');return ws.close()});
     await ctx.route('**/*',rt=>{
       const req=rt.request();
       if(req.url()==='http://127.0.0.1:4173/'&&req.method()==='GET'&&req.resourceType()==='document')
         return rt.fulfill({contentType:'text/html',body:'<!doctype html><title>fixture</title>'});
       unexpected.push(req.url());return rt.abort();
     });
   }
   const p=await ctx.newPage();await p.goto('http://127.0.0.1:4173/');
   await p.evaluate(code=>{window.probe=Function('return ('+code+')(localStorage)')()},actor.toString());
   return {call:input=>p.evaluate(x=>window.probe(x),input),close:()=>p.close()};
 }
 const close=async tabs=>{await Promise.all(tabs.map(t=>t.close()));if(ctx){await ctx.close();ctx=null}assert.deepEqual(unexpected,[])};
 let id=0,legacyLost=0,conflicts=0,equal=0;
 const checks=[],sizes={};let tabs=[];
 try{
  tabs.push(await tab());await tabs[0].call({op:'scan',r:row(0)});tabs.push(await tab());
  const prepare=(t,r,legacy=false)=>tabs[t].call({op:'prepare',r,legacy});
  const commit=(t,fault)=>tabs[t].call({op:'commit',fault});
  async function expect(r,state,values){
    const data=await tabs[0].call({op:'scan',r});
    assert.equal(data.send,false);assert.equal(data.state,state);
    if(values)assert.deepEqual(data.entries.map(e=>e[1]).sort(),values.map(v=>JSON.stringify(v)).sort());
    checks.push([r,data]);return data;
  }
  for(const legacy of [true,false])for(const diff of ['same','time','run'])for(const first of [0,1]){
     const a=row(++id),b={...a};
     if(diff==='time')b.startedAt++;
     if(diff==='run')b.run=uid(501);
     assert.deepEqual(await Promise.all([prepare(0,a,legacy),prepare(1,b,legacy)]),['empty','empty']);
     assert.equal(await commit(first),'stored');
     const partial=await tabs[first].call({op:'scan',r:a});assert.equal(partial.state,'observed-only');assert.equal(partial.send,false);
     assert.equal(await commit(1-first),'stored');
     const separate=!legacy&&diff!=='same';
     const d=await expect(a,separate?'conflict':'observed-only',separate?[a,b]:[first?a:b]);
     if(diff==='same')equal++;else if(legacy)legacyLost++;else conflicts++;
     if(diff==='same'){
       assert.equal(await prepare(0,a,legacy),'same');
       const [k,raw]=d.entries[0];sizes[legacy?'v1':'v2']={key:Buffer.byteLength(k),value:Buffer.byteLength(raw)};
     }
  }
  for(const fault of ['quota','noop']){
     const a=row(++id),b={...a,startedAt:before+1};
     assert.deepEqual(await Promise.all([prepare(0,a),prepare(1,b)]),['empty','empty']);
     assert.equal(await commit(0),'stored');assert.equal(await commit(1,fault),'hold');
     const d=await tabs[0].call({op:'scan',r:a});assert.equal(d.state,'observed-only');assert.equal(d.send,false);
     assert.equal(await prepare(1,b),'empty');assert.equal(await commit(1),'stored');
     await expect(a,'conflict',[a,b]);
  }
  for(const same of [true,false]){
    const a=row(++id),b={...a,startedAt:before+(same?0:1)};
    assert.equal(await prepare(0,a,true),'empty');assert.equal(await commit(0),'stored');
    assert.equal(await prepare(1,b),'empty');assert.equal(await commit(1),'stored');
    await expect(a,same?'observed-only':'conflict',[a,b]);
  }
  const a=row(++id);
  for(const bad of [{...a,startedAt:null},{...a,run:''},{...a,id:'bad'},{...a,slug:'other'},...Object.keys(a).map(k=>Object.fromEntries(Object.entries(a).filter(([j])=>k!==j)))]){
     assert.equal(await prepare(0,bad),'hold');assert.equal(await commit(0),'hold');
  }
  await expect(a,'missing',[]);
  for(const kind of ['json','run','missing']){
    const r=row(++id);
    const fault=kind==='json'?'{':kind==='run'?JSON.stringify({...r,run:uid(501)}):JSON.stringify({slug:r.slug,id:r.id});
    await tabs[1].call({op:'corrupt',r,fault});await expect(r,'unreadable');
  }
  await close(tabs);tabs=[];
  tabs.push(await tab());
  const old=await tabs[0].call({op:'reader',r:row(900),old:oldSrc});
  assert.deepEqual(old,{before:0,calls:[uid(900)]});
  assert.deepEqual([equal,legacyLost,conflicts,checks.length],[4,4,4,20]);
  assert.deepEqual(sizes,{v1:{key:68,value:134},v2:{key:119,value:134}});
  for(const [r,data] of checks)assert.deepEqual(await tabs[0].call({op:'scan',r}),data);
  console.log(JSON.stringify({engine,equal,legacyLost,conflicts,sizes,reopened:checks.length,old}));
 }finally{await close(tabs)}
}

