import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright');
const engine=process.argv.includes('--webkit')?webkit:chromium;
const origin='https://chameleonjp-lab.github.io';
const [core,backup,batch]=await Promise.all(['../play-start.js','../play-start-backup.mjs','../play-start-batch.mjs'].map(f=>readFile(new URL(f,import.meta.url),'utf8')));
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
const id='12345678-1234-4123-8123-123456789abc', startedAt=Date.parse('2026-12-07T14:59:59Z');
try{
for(const variant of ["transient","early-return","late-return","early-foreground","early-online"]){
 const transient=variant==="transient", early=variant.startsWith("early-");
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:402,height:700},isMobile:true,hasTouch:true});
 let seed=true, restored=false;const calls=[],assets=[],unexpected=[];
 await ctx.routeWebSocket("**/*", ws=>{unexpected.push(ws.url());void ws.close();});
 await ctx.route('**/*',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==origin){
     if(!u.pathname.endsWith('/lab_record_play_start_batch_v1')){unexpected.push(u.pathname);return route.abort();}
     const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST,OPTIONS',
       'access-control-allow-headers':request.headers()['access-control-request-headers']??'apikey,content-type'};
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(request.method()!=='POST'){unexpected.push(u.pathname);return route.abort();}
     const body=request.postDataJSON();calls.push(body);return route.fulfill({headers,json:{status:'accepted',accepted_total:body.p_total}});
   }
   if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<script type="module">import "/play-start.js";</script>'});
   if(u.pathname==='/seed')return route.fulfill({contentType:'text/html',body:'<html></html>'});
   if(u.pathname==='/play-start.js')return route.fulfill({contentType:'text/javascript',body:core});
   if(u.pathname==='/play-start-backup.mjs')return route.fulfill({contentType:'text/javascript',body:backup});
   if(u.pathname==='/play-start-batch.mjs'){
     if(!seed)assets.push(u.search);
     return !seed&&(!transient&&!restored||transient&&assets.length===1)?route.fulfill({status:503,body:'unavailable'}):route.fulfill({contentType:'text/javascript',body:batch});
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
   for(let i=0;i<100&&assets.length<4;i++)await new Promise(resolve=>setTimeout(resolve,50));
   assert.deepEqual(assets,['','?retry=1','?retry=2','?retry=3']);
   assert.deepEqual(calls,[]);
   assert.deepEqual(await readBuckets(),[original]);
   assert.deepEqual(unexpected,[]);
   // The backoff has expired, but the capped asset load must remain idle
   // until a real page lifecycle signal, without creating a new start.
   if(!early)await new Promise(resolve=>setTimeout(resolve,1600));
   restored=true;
   await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:false})));
   await new Promise(resolve=>setTimeout(resolve,100));
   assert.equal(assets.length,4,'a simulated ordinary pageshow is not a cached return');
   await p.evaluate(signal=>{
     for(let i=0;i<2;i++){
       if(signal==="early-foreground")document.dispatchEvent(new Event("visibilitychange"));
       else if(signal==="early-online")window.dispatchEvent(new Event("online"));
       else window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
     }
   },variant);
   if(early){
     await new Promise(resolve=>setTimeout(resolve,200));
     assert.equal(assets.length,4,'explicit wake must not shorten the outstanding backoff');
     assert.deepEqual(calls,[]);
   }
   for(let i=0;i<65&&!calls.length;i++)await new Promise(resolve=>setTimeout(resolve,50));
   assert.deepEqual(assets,['','?retry=1','?retry=2','?retry=3','?retry=4']);
   assert.deepEqual(calls.map(x=>[x.p_producer_id,x.p_game_slug,x.p_play_day,x.p_total]),
     [[original.producer,'fixture_game','2026-12-07',1]]);
   await p.waitForFunction(async()=>{
     const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('chameleonjp-lab-play-start-batch-v2');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
     try{return await new Promise(resolve=>{const r=db.transaction('buckets').objectStore('buckets').getAll();r.onsuccess=()=>resolve(r.result.some(row=>row.ack===1));r.onerror=()=>resolve(false);});}
     finally{db.close();}
   });
   await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
   await new Promise(resolve=>setTimeout(resolve,200));
   assert.equal(calls.length,1,'a subsequent cached return must not re-credit an acknowledged receipt');
   assert.deepEqual(unexpected,[]);
   await ctx.close();
   console.log('PASS '+engine.name()+': '+variant+' recovers the original count once without starting again or bypassing backoff');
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
 console.log('PASS '+engine.name()+': recovered the canonical outbox without a new start, same day, total 1');
}}finally{await browser.close();}
