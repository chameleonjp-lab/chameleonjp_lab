import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright');
const origin='https://chameleonjp-lab.github.io';
const [core,backup,batch]=await Promise.all(['../play-start.js','../play-start-backup.mjs','../play-start-batch.mjs'].map(f=>readFile(new URL(f,import.meta.url),'utf8')));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const id='12345678-1234-4123-8123-123456789abc', startedAt=Date.parse('2026-12-07T14:59:59Z');
try{
for(const transient of [true,false]){
 const ctx=await browser.newContext({serviceWorkers:'block'});
 let seed=true;const calls=[],assets=[],unexpected=[];
 await ctx.route('**/*',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==origin){
     if(!u.pathname.endsWith('/lab_record_play_start_batch_v1')||request.method()!=='POST'){unexpected.push(u.pathname);return route.abort();}
     const body=request.postDataJSON();calls.push(body);return route.fulfill({json:{status:'accepted',accepted_total:body.p_total}});
   }
   if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<script type="module">import "/play-start.js";</script>'});
   if(u.pathname==='/seed')return route.fulfill({contentType:'text/html',body:'<html></html>'});
   if(u.pathname==='/play-start.js')return route.fulfill({contentType:'text/javascript',body:core});
   if(u.pathname==='/play-start-backup.mjs')return route.fulfill({contentType:'text/javascript',body:backup});
   if(u.pathname==='/play-start-batch.mjs'){
     if(!seed)assets.push(u.search);
     return !seed&&(!transient||assets.length===1)?route.fulfill({status:503,body:'unavailable'}):route.fulfill({contentType:'text/javascript',body:batch});
   }
   return route.abort();
 });
 await ctx.addInitScript(t=>{
   Math.random=()=>0;
   const now=Date.now.bind(Date),start=now(),set=window.setTimeout.bind(window);
   if(location.pathname==='/seed'){
     Date.now=()=>t+1000;
     Object.defineProperty(navigator,'onLine',{get:()=>false});
   }else{
     Date.now=()=>t+600000+(now()-start)*50;
     window.setTimeout=(f,ms,...a)=>set(f,Math.ceil((ms??0)/50),...a);
   }
 },startedAt);
 const p=await ctx.newPage();
 const readBuckets=()=>p.evaluate(async ()=>{
   const wait=q=>new Promise((ok,error)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>error(q.error);});
   const db=await wait(indexedDB.open('chameleonjp-lab-play-start-batch-v2'));
   try{return await wait(db.transaction('buckets').objectStore('buckets').getAll());}
   finally{db.close();}
 });await p.goto(origin+'/seed');
 await p.evaluate(async ([id,t])=>{
   const {startPlayBatchInBrowser}=await import('/play-start-batch.mjs');
   const api=startPlayBatchInBrowser({window,endpoint:'/forbidden',publishableKey:'fixture',report:()=>{}});
   await api.record('fixture_game',id,t,'default');api.disconnect();
   await (await import('/play-start-backup.mjs')).markBatchUsed();
 },[id,startedAt]);
 const [original]=await readBuckets();
 assert.ok(original?.producer);
 seed=false;await p.goto(origin+'/fixture');
 if(!transient){
   await new Promise(resolve=>setTimeout(resolve,3350));
   assert.deepEqual(assets,['','?retry=1','?retry=2','?retry=3']);
   assert.deepEqual(calls,[]);
   assert.deepEqual(await readBuckets(),[original]);
   assert.deepEqual(unexpected,[]);
   await ctx.close();
   console.log('PASS: repeated sender load failure preserves the same outbox and stops asset retries');
   continue;
 }
 for(let i=0;i<65&&!calls.length;i++)await new Promise(resolve=>setTimeout(resolve,50));
 assert.deepEqual(assets,['','?retry=1']);
 assert.deepEqual(calls.map(x=>[x.p_game_slug,x.p_play_day,x.p_total]),[['fixture_game','2026-12-07',1]]);
 assert.equal(calls[0].p_producer_id,original.producer);
 // An observed request is not enough: verify the real IndexedDB ACK commits.
 let acknowledged;
 for(let i=0;i<60&&!acknowledged;i++){
   [acknowledged]=(await readBuckets()).filter(x=>x.ack===1);
   if(!acknowledged)await new Promise(resolve=>setTimeout(resolve,30));
 }
 assert.equal(acknowledged?.producer,original.producer);
 assert.equal(acknowledged?.total,1);
 for(let i=0;i<4;i++)await p.evaluate(()=>window.dispatchEvent(new Event('online')));
 await new Promise(resolve=>setTimeout(resolve,450));
 assert.equal(calls.length,1);
 assert.deepEqual(unexpected,[]);
 await ctx.close();
 console.log('PASS: recovered the canonical outbox without a new start, same day, total 1');
}}finally{await browser.close();}
