import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright');
const origin='https://chameleonjp-lab.github.io';
const dayBefore=Date.parse('2026-12-06T14:59:59Z'), dayAfter=dayBefore+2000;
const now=dayAfter+10;
const records=[
 {id:'12345678-1234-4123-8123-123456789abc',mode:'normal',startedAt:dayBefore,requireBatch:true},
 {id:'12345678-1234-4123-8123-123456789abd',mode:'easy',startedAt:dayAfter,requireBatch:true},
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const source=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
 assert(source.includes('const BATCH_MODES = Object.freeze({})'));
 const candidate=source.replace('const BATCH_MODES = Object.freeze({})',"const BATCH_MODES = Object.freeze({fixture_game:['normal','easy']})");
 const files={'/play-start-backup.mjs':await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8'),'/play-start-batch.mjs':await readFile(new URL('../play-start-batch.mjs',import.meta.url),'utf8')};
 const calls=[],violations=[];
 await ctx.route('**/*',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==origin){
     if(u.pathname.endsWith('/lab_record_play_start_batch_v1')&&request.method()==='POST'){
       const body=request.postDataJSON();calls.push(body);
       return route.fulfill({json:{status:'accepted',accepted_total:body.p_total}});
     }
     violations.push([request.method(),u.pathname]);return route.abort();
   }
   if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
   if(u.pathname==='/on.js'||u.pathname==='/off.js')return route.fulfill({contentType:'text/javascript',body:u.pathname==='/on.js'?candidate:source});
   if(files[u.pathname])return route.fulfill({contentType:'text/javascript',body:files[u.pathname]});
   if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<script type="module">const q=new URLSearchParams(location.search);const m=await import(q.has("off")?"/off.js":"/on.js");window.record=m.recordPlayStart;window.recordDurable=m.recordPlayStart.durable;window.journal=()=>import("/play-start-backup.mjs").then(m=>m.listFallback());</script>'});
   violations.push([request.method(),u.pathname]);return route.abort();
 });
 await ctx.addInitScript(t=>{
   Date.now=()=>t;
   const parameters=new URLSearchParams(location.search);
   if(parameters.has('denied'))Object.defineProperty(window,'localStorage',{get(){throw new DOMException('unavailable','SecurityError');}});
   if(parameters.has('offline')){
     Object.defineProperty(navigator,'onLine',{get:()=>false});
     // Keep the old fixture focused on recovery when the canonical DB cannot
     // open. The separate persistent test keeps that DB available throughout.
     const originalOpen=indexedDB.open.bind(indexedDB);
     indexedDB.open=(name,...args)=>{
       if(parameters.has('both-db-fail')||name==='chameleonjp-lab-play-start-batch-v2')throw new DOMException('fixture unavailable','UnknownError');
       return originalOpen(name,...args);
     };
   }
 },now);
 async function open(params){const p=await ctx.newPage();await p.goto(origin+'/fixture'+params);await p.waitForFunction(()=>window.record);return p;}
 async function until(check,msg){for(let i=0;i<100;i++){if(await check())return;await new Promise(x=>setTimeout(x,50));}assert.fail(msg);}
 const a=await open('?denied&offline');
 assert.deepEqual(await a.evaluate(rows=>rows.map(row=>record('fixture_game',row)),records),[false,false]);
 await until(async()=>await a.evaluate(async()=>(await journal()).length===2),'durable originals');
 assert.deepEqual((await a.evaluate(()=>journal())).map(r=>[r.id,r.mode,r.time,r.batch]),records.map(r=>[r.id,r.mode,r.startedAt,true]));
 await a.close();
 const stale=await open('?off&denied&offline');
 assert.deepEqual(await stale.evaluate(rows=>rows.map(row=>record('fixture_game',row)),records),[false,false]);
 assert.equal((await stale.evaluate(()=>journal())).length,2);
 assert.equal(calls.length,0);await stale.close();
 const [x,y]=await Promise.all([open('?off'),open('?off')]);
 await until(async()=>await x.evaluate(async()=>(await journal()).length===0&&localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&!Object.keys(localStorage).some(x=>x.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))),'handed off');
 await until(async()=>{
   if(calls.length>=2)return true;
   await Promise.all([x,y].map(page=>page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))));
   return false;
 },'two distinct batches');
 assert.equal(calls.length,2);assert(calls.every(row=>row.p_total===1&&row.p_game_slug==='fixture_game'));
 assert.deepEqual(calls.map(row=>row.p_play_day).sort(),['2026-12-06','2026-12-07']);
 assert.equal(new Set(calls.map(row=>row.p_producer_id)).size,2);
 // Separate browser tabs use the actual fallback transaction as the arbiter.
 const [journalA,journalB]=await Promise.all([open('?denied&offline'),open('?denied&offline')]);
 const handoff={...records[0],id:'12345678-1234-4123-8123-123456789ac1'};
 const outcomes=await Promise.all([journalA,journalB].map((page,i)=>page.evaluate(([r,i])=>
   window.recordDurable('fixture_game',{...r,startedAt:r.startedAt+i}),[handoff,i])));
 assert.equal(outcomes.filter(Boolean).length,1,'two incompatible receipts cannot both be acknowledged');
 const winner=outcomes.indexOf(true);
 assert.deepEqual((await journalA.evaluate(()=>journal())).filter(x=>x.id===handoff.id),
   [{id:handoff.id,slug:'fixture_game',mode:handoff.mode,time:handoff.startedAt+winner,batch:true}]);
 assert.equal(await journalA.evaluate(r=>window.recordDurable('fixture_game',r),{...handoff,startedAt:handoff.startedAt+winner}),true);
 assert.equal((await journalA.evaluate(()=>journal())).filter(x=>x.id===handoff.id).length,1);
 const unusable=await open('?denied&offline&both-db-fail');
 assert.equal(await unusable.evaluate(r=>window.recordDurable('fixture_game',r),{...handoff,id:'12345678-1234-4123-8123-123456789ac2'}),false);
 assert.equal(calls.length,2,'a local acceptance is not a network receipt');
 assert.deepEqual(violations,[]);await ctx.close();
 console.log('PASS: existing V2 mode receipts survive denied storage, disabled policy, two-tab handoff, both original JST dates; no V1 traffic.');
}finally{await browser.close();}

await import('./test-play-start-persistent-denial-browser.mjs');

// Same-tab recovery from a cached failure of the backup module, with no real POSTs.
{
const core=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
const backup=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
const root='https://chameleonjp-lab.github.io', prefix='/chameleonjp_lab';
const calls=[], blocks=[];let healthy=false;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
const ctx=await b.newContext({serviceWorkers:'block'});
await ctx.route('**/*',route=>{
 const u=new URL(route.request().url());
 if(u.origin!==root){blocks.push(u.href);return route.abort();}
 if(u.pathname===prefix+'/'){return route.fulfill({contentType:'text/html',body:'<script type="module">import {recordPlayStart} from "./play-start.js";window.keep=recordPlayStart.durable;</script>'});}
 if(u.pathname===prefix+'/play-start.js')return route.fulfill({contentType:'application/javascript',body:core});
 if(u.pathname===prefix+'/play-start-backup.mjs'){calls.push(u.search);return route.fulfill(healthy?{contentType:'application/javascript',body:backup}:{status:503,body:'unavailable'});}
 return route.abort();
});
const p=await ctx.newPage();
await p.addInitScript(()=>{Object.defineProperty(navigator,'onLine',{get:()=>false});const now=Date.now.bind(Date);window.offsetMs=0;Date.now=()=>now()+window.offsetMs;Math.random=()=>0;});
await p.goto(root+prefix+'/');await p.waitForFunction(()=>window.keep);
const at=Date.parse('2026-12-07T14:59:59Z'), id='12345678-1234-4123-8123-123456789abc';
assert.equal(await p.evaluate(([id,at])=>window.keep('lab_fixture',{id,startedAt:at,legacyOwned:true}),[id,at]),false);
healthy=true;
for(let i=0;i<15;i++)assert.equal(await p.evaluate(([id,at])=>window.keep('lab_fixture',{id,startedAt:at,legacyOwned:true}),[id,at]),false);
assert.deepEqual(calls,['']);
await p.evaluate(()=>{window.offsetMs=5000;});
assert.equal(await p.evaluate(([id,at])=>window.keep('lab_fixture',{id,startedAt:at,legacyOwned:true}),[id,at]),true,'same tab must reload shared backup after network recovery');
const stored=await p.waitForFunction(id=>{
  const raw=localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id);
  return raw&&JSON.parse(raw);
},id).then(handle=>handle.jsonValue());
assert.deepEqual([stored.id,stored.time,stored.slug],[id,at,'lab_fixture']);
assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('chameleonjp-lab:play-start-batch-ingress:'))),false);
assert.deepEqual(calls,['','?retry=1']);
assert.deepEqual(blocks,[]);
console.log('PASS cached failure recovered, requests:',calls.join(','));
}finally{await b.close()}

}

// No production mode is enabled: this browser fixture substitutes one synthetic mode.
{
const core=(await readFile(new URL('../play-start.js',import.meta.url),'utf8')).replace('const BATCH_MODES = Object.freeze({})',"const BATCH_MODES = Object.freeze({lab_fixture:['default']})"), backup=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
const root='https://chameleonjp-lab.github.io', prefix='/chameleonjp_lab';
const calls=[], blocks=[];let healthy=false;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
const ctx=await b.newContext({serviceWorkers:'block'});
await ctx.route('**/*',route=>{
 const u=new URL(route.request().url());
 if(u.origin!==root){blocks.push(u.href);return route.abort();}
 if(u.pathname===prefix+'/'){return route.fulfill({contentType:'text/html',body:'<script type="module">import {recordPlayStart} from "./play-start.js";window.keep=recordPlayStart.durable;window.rows=[];</script>'});}
 if(u.pathname===prefix+'/play-start.js')return route.fulfill({contentType:'application/javascript',body:core});
 if(u.pathname===prefix+'/play-start-backup.mjs')return route.fulfill({contentType:'application/javascript',body:backup});
 if(u.pathname===prefix+'/play-start-batch.mjs'){calls.push(u.search);return route.fulfill(healthy?{contentType:'application/javascript',body:'export function startPlayBatchInBrowser(){return {record:async(...r)=>window.rows.push(r),flush:async()=>{}}}'}:{status:503,body:'unavailable'});}
 return route.abort();
});
const p=await ctx.newPage();
await p.addInitScript(()=>{const now=Date.now.bind(Date);window.offsetMs=0;Date.now=()=>now()+window.offsetMs;Math.random=()=>0;window.deferCount=0;window.addEventListener('lab-play-count-warning',e=>{if(e.detail.code==='batch_ingress_deferred')window.deferCount++;});});
await p.goto(root+prefix+'/');await p.waitForFunction(()=>window.keep);
const at=Date.parse('2026-12-07T14:59:59Z'), id='12345678-1234-4123-8123-123456789abc';
assert.equal(await p.evaluate(([id,at])=>window.keep('lab_fixture',{id,startedAt:at,requireBatch:true}),[id,at]),true);
await p.waitForFunction(()=>window.deferCount===1);
healthy=true;
for(let i=0;i<4;i++)await p.evaluate(()=>window.dispatchEvent(new Event('online')));
assert.deepEqual(calls,['']);
await p.evaluate(()=>{window.offsetMs=15_001;window.dispatchEvent(new Event('online'));});
const seen=await p.waitForFunction(()=>window.rows.length>0,undefined,{timeout:1800}).then(h=>p.evaluate(()=>window.rows));
assert.deepEqual(seen,[['lab_fixture',id,at,'default']]);
await p.waitForFunction(id=>!localStorage.getItem('chameleonjp-lab:play-start-batch-ingress:v2:'+id),id);
for(let i=0;i<4;i++)await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));
assert.deepEqual(await p.evaluate(()=>window.rows),seen);
assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('chameleonjp-lab:play-start-retained:'))),false);
assert.deepEqual(calls,['','?retry=1']);
assert.deepEqual(blocks,[]);
console.log('PASS: staged batch module resumes after cached failure, with the same start.');
}finally{await b.close()}

}

await import('./test-play-start-idle-journal-browser.mjs');
await import('./test-play-start-idle-batch-browser.mjs');
