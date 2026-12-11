import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://chameleonjp-lab.github.io';
const files=new Map(await Promise.all(['play-start.js','play-start-batch.mjs','play-start-backup.mjs']
  .map(async name=>[name,await readFile(new URL('../'+name,import.meta.url),'utf8')])));
const original=Date.parse('2026-12-10T14:59:59Z');
const first='93f1e99b-1546-4a6f-8870-001123456789', next='93f1e99b-1546-4a6f-8870-001123456790';
const engine=process.argv.includes('--webkit')?webkit:chromium;
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
try{
 for(const {denyStorage, stalled} of [{denyStorage:false,stalled:false},{denyStorage:true,stalled:false},
    {denyStorage:false,stalled:true},{denyStorage:true,stalled:true}]){
  const c=await browser.newContext({serviceWorkers:'block'});
  const old=[],batched=[],unexpected=[];
  let acceptOld=false;
  await c.route('**/*',route=>{
    const r=route.request(), u=new URL(r.url()), name=u.pathname.slice(1);
    if(u.origin!==origin){unexpected.push(u.origin);return route.abort();}
    if(u.pathname==='/fixture/lab_record_play_start_v1'&&r.method()==='POST'){
      old.push(r.postDataJSON());
      if(stalled&&!acceptOld)return; // Isolate the POST and deliberately withhold its response.
      return route.fulfill({status:acceptOld?200:429,
        headers:{'content-type':'application/json','retry-after':'120'},body:acceptOld?'true':'{}'});
    }
    if(u.pathname==='/fixture/lab_record_play_start_batch_v1'&&r.method()==='POST'){
      const body=r.postDataJSON();batched.push(body);
      return route.fulfill({status:200,contentType:'application/json',
        body:JSON.stringify({status:'accepted',accepted_total:body.p_total})});
    }
    if(files.has(name)){
      const isolated=name==='play-start.js'?files.get(name)
        .replace(/^const path = .*;$/m,"const path = '/fixture/';")
        .replace('Object.freeze({})',"Object.freeze({fixture_retry:['default']})"):files.get(name);
      return route.fulfill({contentType:'text/javascript',body:isolated});
    }
    if(name==='fixture.html')return route.fulfill({contentType:'text/html',body:
      '<script type=module>import {recordPlayStart} from "/play-start.js";window.starts=recordPlayStart;</script>'});
    return route.abort();
  });
  await c.addInitScript(({now,denyStorage,stalled})=>{
    window.now=now;
    Date.now=()=>window.now;
    Math.random=()=>0.5;
    if(stalled){
      AbortSignal.timeout=undefined;
      const nativeTimer=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>nativeTimer(fn,ms===8000?150:ms,...args);
    }
    if(denyStorage)Object.defineProperty(window,'localStorage',{
      get(){throw new DOMException('fixture denies localStorage','SecurityError');}
    });
  },{now:original,denyStorage,stalled});
  const open=async()=>{const p=await c.newPage();await p.goto(origin+'/fixture.html');await p.waitForFunction(()=>window.starts);return p;};
  const check=async(test,label)=>{
    for(let i=0;i<260&&!test();i++)await new Promise(r=>setTimeout(r,30));
    assert.ok(test(),label);
  };
  const page=await open();
  assert.equal(await page.evaluate(async ({id,time})=>window.starts.durable('fixture_retry',{id,startedAt:time,legacyOwned:true}),{id:first,time:original}),true);
  assert.equal(await page.evaluate(async ({id,time})=>window.starts.durable('fixture_retry',{id,startedAt:time,requireBatch:true}),{id:next,time:original}),true);
  await page.evaluate(()=>{window.now+=60_000;window.dispatchEvent(new Event('online'));});
  await check(()=>old.length>=1&&batched.length>=1,'both accepted routes can reach the isolated receiver');
  assert.deepEqual(old,[{p_play_id:first,p_game_slug:'fixture_retry'}]);
  assert.deepEqual(batched.map(r=>[r.p_game_slug,r.p_play_day,r.p_total]),[['fixture_retry','2026-12-10',1]]);
  const storedRetry=async denied=>denied
    ? await (await import('/play-start-backup.mjs')).readLegacyRetry()
    : JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2')||'{}');
  await page.waitForFunction(async ({denied,expected})=>{
    const retry=denied
      ? await (await import('/play-start-backup.mjs')).readLegacyRetry()
      : JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2')||'{}');
    return retry?.attempts>=1 && retry.due===expected;
  },{denied:denyStorage,expected:original+(stalled?125_000:185_000)},{timeout:5000});
  const due=(await page.evaluate(storedRetry,denyStorage)).due;
  assert.equal(due-original,stalled?125_000:185_000);
  await page.close();
  const again=await open();
  await again.evaluate(due=>{window.now=due-1;window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('pagehide'));},due);
  await again.waitForTimeout(100);
  assert.equal(old.length,1);assert.equal(batched.length,1);
  acceptOld=true;
  await again.evaluate(due=>{window.now=due;window.dispatchEvent(new Event('online'));},due);
  await check(()=>old.length===2,'legacy retry reached its own receiver');
  assert.deepEqual(old,[{p_play_id:first,p_game_slug:'fixture_retry'},{p_play_id:first,p_game_slug:'fixture_retry'}]);
  assert.equal(batched.length,1);
  assert.deepEqual(unexpected,[]);
  console.log(engine.name()+(denyStorage?' IDB fallback':' standard storage')+
    (stalled ? ': old HTTP timeout' : ': old 429')+
    ' did not delay batch; reopening preserves old retry and exact identities; zero production requests.');
  await c.close();
 }
 for(const [modeConflict,maskLocal] of [[false,false],[true,false],[false,true]]){
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const requests=[];
 await ctx.routeWebSocket('**/*',s=>s.close());
 await ctx.route('**/*',r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin===origin&&u.pathname==='/fixture')return r.fulfill({contentType:'text/html',body:'<script type="module">import {recordPlayStart} from "/start.js";window.disputedStart=recordPlayStart;window.ready=true;</script>'});
  if(u.origin===origin&&u.pathname==='/start.js')return r.fulfill({contentType:'text/javascript',body:files.get('play-start.js').replace(/^const path = .*;$/m,"const path = '/fixture/';")});
  if(u.origin===origin&&u.pathname.endsWith('/lab_record_play_start_v1')&&req.method()==='POST'){
   requests.push(req.postDataJSON());return r.fulfill({json:true});
  }
  return r.abort();
 });
 const id='11111111-1111-4111-8111-111111111111', ready='22222222-2222-4222-8222-222222222222';
 const old='chameleonjp-lab:play-start:v1:', retained='chameleonjp-lab:play-start-retained:v2:';
 const before=Date.parse('2026-12-06T14:59:59Z');
 await ctx.addInitScript(({id,ready,old,retained,before,modeConflict,maskLocal})=>{
  window.online=false;
  Object.defineProperty(navigator,'onLine',{get(){return window.online;}});
  Object.defineProperty(window,'indexedDB',{get(){return undefined;}});
  Date.now=()=>before+61000;
  localStorage.setItem(old+id,JSON.stringify({slug:'game_a',mode:'default',time:before,id}));
  localStorage.setItem(retained+id,JSON.stringify({slug:modeConflict?'game_a':'game_b',mode:modeConflict?'hard':'default',time:before,id}));
  localStorage.setItem(retained+ready,JSON.stringify({slug:'game_c',mode:'default',time:before+1,id:ready}));
  const get=Storage.prototype.getItem;
  let blocked=maskLocal;
  Storage.prototype.getItem=function(k){
   if(blocked&&k===retained+id)throw new DOMException('Temporarily denied a local twin','SecurityError');
   return get.call(this,k);
  };
  window.unmaskLocal=()=>{blocked=false;};
 },{id,ready,old,retained,before,modeConflict,maskLocal});
 const p=await ctx.newPage();
 await p.goto(origin+'/fixture');await p.waitForFunction(()=>window.ready);
 await p.evaluate(()=>{window.online=true;dispatchEvent(new Event('online'));});
 for(let i=0;i<100&&!requests.length;i++)await new Promise(r=>setTimeout(r,25));
 assert.deepEqual(requests,[{p_play_id:ready,p_game_slug:'game_c'}]);
 if(maskLocal){
  assert.equal(await p.evaluate(id=>window.disputedStart('game_a',{id}),id),false);
  await p.evaluate(()=>{window.unmaskLocal();dispatchEvent(new Event('online'));});
 }
 const left=await p.evaluate(([k,q])=>[JSON.parse(localStorage.getItem(k)),JSON.parse(localStorage.getItem(q))],[old+id,retained+id]);
 assert.equal(left[0].slug,'game_a');
 assert.equal(left[1].slug,modeConflict?'game_a':'game_b');
 assert.equal(left[1].mode,modeConflict?'hard':'default');
 const refused=await p.evaluate(({id,before})=>window.disputedStart('game_a',{id,startedAt:before}),{id,before});
 assert.equal(refused,false,'a repeat handoff cannot overwrite or send a disputed receipt');
 assert.deepEqual(requests,[{p_play_id:ready,p_game_slug:'game_c'}]);
 console.log('PASS only the independent receipt was sent; both disputed receipts preserved');
 await ctx.close();
 }

 // A different IndexedDB receipt may exist even while startup code can read LocalStorage.
 // Delay the journal module and exercise both the cold pump and an immediate pagehide.
 for(const maskPrimary of [false,true]){
  const c=await browser.newContext({serviceWorkers:'block'}), requests=[];
  const id='11111111-1111-4111-8111-111111111111', good='22222222-2222-4222-8222-222222222222';
  const prefix='chameleonjp-lab:play-start-retained:v2:';
  const modulePath='/play-start-backup.mjs';
  let allowJournal;
  const gate=new Promise(resolve=>{allowJournal=resolve;});
  await c.routeWebSocket('**/*',socket=>socket.close());
  await c.route('**/*',async route=>{
   const request=route.request(), url=new URL(request.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/seed')return route.fulfill({contentType:'text/html',body:'<!doctype html><p>seed</p>'});
   if(url.pathname==='/read')return route.fulfill({contentType:'text/html',body:
    '<!doctype html><script type=module>import {recordPlayStart} from "/start.js";window.testStart=recordPlayStart;</script>'});
   if(url.pathname==='/start.js')return route.fulfill({contentType:'text/javascript',
    body:files.get('play-start.js').replace(/^const path = .*;$/m,"const path = '/shim/';")});
   if(url.pathname===modulePath){
    if(!url.searchParams.has('seed'))await gate;
    return route.fulfill({contentType:'text/javascript',body:files.get('play-start-backup.mjs')});
   }
   if(url.pathname==='/shim/lab_record_play_start_v1'&&request.method()==='POST'){
    requests.push(request.postDataJSON());return route.fulfill({json:true});
   }
   return route.abort();
  });
  await c.addInitScript(({maskPrimary,key})=>{
   if(location.pathname!=='/read')return;
   window.warnings=[];
   addEventListener('lab-play-count-warning',event=>window.warnings.push(event.detail.code));
   const get=Storage.prototype.getItem;
   let blocked=maskPrimary;
   Storage.prototype.getItem=function(k){
    if(blocked&&k===key)throw new DOMException('Temporarily denied a single receipt','SecurityError');
    return get.call(this,k);
   };
   window.unmaskPrimary=()=>{blocked=false;};
  },{maskPrimary,key:prefix+id});
  const page=await c.newPage();
  try{
   await page.goto(origin+'/seed');
   await page.evaluate(async({id,good,prefix,modulePath})=>{
    const journal=await import(modulePath+'?seed=1');
    const start={id,slug:'game_a',mode:'default',time:Date.now()-180000};
    await journal.saveFallback({...start,slug:'game_b',batch:false});
    localStorage.setItem(prefix+id,JSON.stringify(start));
    localStorage.setItem(prefix+good,JSON.stringify({...start,id:good,slug:'game_c',time:start.time+1}));
   },{id,good,prefix,modulePath});
   await page.goto(origin+'/read',{waitUntil:'commit'});
   await page.waitForFunction(()=>typeof window.testStart==='function');
   await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));
   await page.waitForTimeout(180);
   assert.deepEqual(requests,[],'must wait for the journal before startup or close sends');
   allowJournal();
   await page.waitForFunction(key=>localStorage.getItem(key)===null,prefix+good);
   assert.deepEqual(requests,[{p_play_id:good,p_game_slug:'game_c'}]);
   if(maskPrimary){
    assert.equal(await page.evaluate(id=>window.testStart('game_a',{id}),id),false);
    await page.evaluate(()=>{window.unmaskPrimary();dispatchEvent(new Event('online'));});
   }
   await page.waitForFunction(()=>window.warnings.includes('fallback_identity_conflict'));
   const kept=await page.evaluate(async({id,prefix,modulePath})=>{
    const journal=await import(modulePath+'?seed=1');
    return [JSON.parse(localStorage.getItem(prefix+id)).slug,(await journal.listFallback()).find(row=>row.id===id)?.slug];
   },{id,prefix,modulePath});
   assert.deepEqual(kept,['game_a','game_b']);
   assert.equal(await page.evaluate(id=>window.testStart('game_a',{id}),id),false,'same ID cannot be handed off again');
   console.log(engine.name()+' waited for the IndexedDB journal, preserved both conflicting originals, and sent only the independent receipt');
  }finally{allowJournal();await c.close();}
 }
}finally{await browser.close();}
