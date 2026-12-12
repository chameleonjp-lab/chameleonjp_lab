import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://chameleonjp-lab.github.io';
const clock0=Date.parse('2026-12-10T14:59:59Z');
const uuid='176f5e27-8899-4b57-9b8b-7a59e4da951d';
const slug='rotation_reversi';
const retryKey='chameleonjp-lab:play-start-legacy-retry:v2';
const retained='chameleonjp-lab:play-start-retained:v2:'+uuid;
const marker='      const copied=primaryMatches(row)||(save(keep,batch,false)&&primaryMatches(row));';
const source=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
const journal=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
const pathAnchor=/^const path = .*;$/m;
assert.equal(source.split(marker).length,2);
assert.match(source,pathAnchor);
const readAnchor='    const retry=await module.readLegacyRetry();';
const retryRestore='    if(retry?.due>legacyCooldown.due)delayLegacy(retry.due,retry.attempts);';
const emptyReturn='    if(!rows.length){';
const retryBlock='    recover();\n'+readAnchor+'\n'+retryRestore;
assert.equal(source.split(emptyReturn).length,2);
assert.equal(source.split(retryBlock).length,2);
assert.equal(source.split(retryRestore).length,2);
const candidateRestore=`    if(retry?.due>legacyCooldown.due){
      let recorded;
      try{recorded=JSON.parse(localStorage.getItem(retryKey)||'null');}catch{}
      if(Number.isSafeInteger(recorded?.due) && recorded.due>=retry.due && Number.isSafeInteger(recorded.attempts) && recorded.attempts>=0){
        legacyCooldown=recorded;
      }else{
        delayLegacy(retry.due,retry.attempts);
      }
    }`;
assert.equal(source.split(readAnchor).length,2);
const guard=`      if(!batch && retry?.due>Date.now()){
        const readFloor=()=>{try{return JSON.parse(localStorage.getItem(retryKey)||'null')?.due;}catch{}};
        const required=Math.max(retry.due,legacyCooldown.due);
        if(!(readFloor()>=required))
          delayLegacy(required,Math.max(retry.attempts||0,legacyCooldown.attempts||0));
        const storedFloor=readFloor();
        if(!Number.isSafeInteger(storedFloor)||storedFloor<required){
          legacy.set(row.id,keep);journalLegacy.add(row.id);wake=true;continue;
        }
      }`;
async function until(check, label) {
 const deadline=Date.now()+9_000;
 do {
  if(await check())return;
  await delay(25);
 }while(Date.now()<deadline);
 assert.fail(label);
}
const engine=process.argv.includes('--webkit')?webkit:chromium;
const b=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}); 
try {
 for(const [guarded,denyRetry,stronger,emptyJournal] of [[false,true,false,false],[true,false,false,false],[true,true,false,false],[true,false,true,false],[false,true,false,true],[true,true,false,true]]){
  const c=await b.newContext({serviceWorkers:'block'});
  try {
   const ids=new Set(),calls=[],unexpected=[];
   await c.routeWebSocket('**/*',s=>s.close());
   await c.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin!==origin){unexpected.push(u.origin);return r.abort();}
    if(u.pathname==='/fixture.html')return r.fulfill({contentType:'text/html',body:
      u.searchParams.has('writer')?'<title>Isolated retry writer</title>':
       '<script type="module">import {recordPlayStart,fixtureRecover,fixtureIdle} from "/play-start.js";window.fixture={recordPlayStart,fixtureRecover,fixtureIdle};</script>'});
    if(u.pathname==='/play-start.js'){
     let src=guarded?source.replace(retryRestore,candidateRestore).replace(marker,guard+'\n'+marker):source;
     if(emptyJournal&&guarded){
      const candidateBlock='    recover();\n'+readAnchor+'\n'+candidateRestore;
      assert.equal(src.split(candidateBlock).length,2);
      src=src.replace(candidateBlock,'').replace(emptyReturn,candidateBlock+'\n'+emptyReturn);
     }
     if(stronger)src=src.replace(readAnchor,readAnchor+`
    if(window.pauseRetryRestore){
      await new Promise(resolve=>{window.releaseRetryRestore=resolve;});
    }`);
     return r.fulfill({contentType:'text/javascript',body:src.replace(pathAnchor,"const path = '/fixture/';")+'\nexport const fixtureRecover=recoverFallback;\nexport const fixtureIdle=()=>!legacyBusy&&!shadowBusy;\n'});
    }
    if(u.pathname==='/play-start-backup.mjs')return r.fulfill({contentType:'text/javascript',body:journal});
    if(u.pathname==='/fixture/lab_record_play_start_list_v1'&&req.method()==='POST'){
     const input=req.postDataJSON();
     calls.push(input);
     for(const id of input.p_play_ids)ids.add(id);
     // Receiver accepts the first request, but the sender loses the response.
     if(calls.length===1&&!emptyJournal)return r.abort();
     return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(input.p_play_ids)});
    }
    unexpected.push(u.pathname);
    return r.abort();
   });
   await c.addInitScript(({clock0,retryKey,denyRetry})=>{
    const reopen=new URL(location.href).searchParams.get('reopen');
    window.clock=clock0;
    window.network=false;
    Date.now=()=>window.clock;
    Math.random=()=>0.5;
    Object.defineProperty(navigator,'onLine',{get:()=>window.network});
    const native=Storage.prototype.setItem;
    window.denyAll=!reopen;
    Storage.prototype.setItem=function(key,value){
     if(window.denyAll||(denyRetry&&key===retryKey))throw new DOMException('isolated quota','QuotaExceededError');
     return native.call(this,key,value);
    };
   },{clock0,retryKey,denyRetry});
   const open=async(reopen=false)=>{
    const page=await c.newPage();
    await page.goto(origin+'/fixture.html'+(reopen?'?reopen=1':''));
    await page.waitForFunction(()=>Boolean(window.fixture),{},{timeout:6000});
    return page;
   };
   const goOnline=(page,clock)=>page.evaluate(t=>{
    window.clock=t;window.network=true;window.dispatchEvent(new Event('online'));
   },clock);
   if(emptyJournal){
    const writer=await c.newPage();
    await writer.goto(origin+'/fixture.html?reopen=1&writer=1');
    const due=clock0+125_000;
    const seed=await writer.evaluate(async ({uuid,slug,clock0,due,retained,retryKey})=>{
     const m=await import('/play-start-backup.mjs');
     const row={id:uuid,slug,time:clock0,mode:'default',batch:false};
     if(!await m.saveFallback(row))throw Error('failed to seed journal');
     const {claim}=await m.reserveLegacyRetry(row,clock0+60_000,clock0+120_000);
     if(!claim)throw Error('failed to reserve journal');
     await m.finishLegacyRetry(claim,due,1);
     localStorage.setItem(retained,JSON.stringify(row));
     await m.removeFallback(row);
     return {count:(await m.listFallback()).length,due:(await m.readLegacyRetry())?.due,copied:!!localStorage.getItem(retained),floor:localStorage.getItem(retryKey)};
    },{uuid,slug,clock0,due,retained,retryKey});
    assert.deepEqual(seed,{count:0,due,copied:true,floor:null});
    await writer.close();
    const reopened=await open(true);
    await goOnline(reopened,due-1);
    if(guarded){
     await reopened.evaluate(async()=>{await window.fixture.fixtureRecover();window.dispatchEvent(new Event('pagehide'));});
     await reopened.waitForTimeout(150);
     assert.equal(calls.length,0,'empty journal still carries the pending cooldown');
     assert.equal(await reopened.evaluate(key=>!!localStorage.getItem(key),retained),true);
     await goOnline(reopened,due);
    }
    await until(()=>reopened.evaluate(key=>!localStorage.getItem(key),retained),'empty journal replay must be confirmed');
    assert.deepEqual(calls,[{p_game_slug:slug,p_play_ids:[uuid]}]);
    assert.equal(ids.size,1);
    assert.deepEqual(unexpected,[]);
    console.log(engine.name()+': '+(guarded?'honor':'reproduce lost')+' retry floor when journal has only metadata');
    continue;
   }
   const p=await open();
   assert.equal(await p.evaluate(({slug,uuid,clock0})=>window.fixture.recordPlayStart.durable(slug,{id:uuid,startedAt:clock0,legacyOwned:true}),{slug,uuid,clock0}),true);
   await goOnline(p,clock0+60_000);
   // Reservation and final failure can both expose attempts=1. Advance only
   // after the aborted fetch is settled and the seeded backoff is committed.
   const finalDue=clock0+60_000+65_000;
   await until(()=>p.evaluate(async due=>{
    const retry=await (await import('/play-start-backup.mjs')).readLegacyRetry();
    return retry?.attempts===1 && retry.due===due;
   },finalDue),'IndexedDB must commit the final retry deadline');
   // The transaction may commit before the sender has finished updating its
   // cached deadline and unwound. No older response handler may still write.
   await p.evaluate(()=>{window.network=false;});
   await until(()=>p.evaluate(()=>window.fixture.fixtureIdle()),'sender and background recovery must settle');
   const {due}=await p.evaluate(async()=>(await import('/play-start-backup.mjs')).readLegacyRetry());
   assert.equal(calls.length,1);
   assert.equal(due,finalDue);
   const effectiveDue=stronger?due+20_000:due;
   if(stronger){
    const writer=await c.newPage();
    await writer.goto(origin+'/fixture.html?reopen=1&writer=1');
    // Drive the two tabs with separate evaluations. The recovering tab pauses
    // after reading IndexedDB and resumes only when its own storage view
    // observes the competing write (not merely when the writer returns).
    await p.evaluate(()=>{
     window.network=false;window.denyAll=false;
     window.pauseRetryRestore=true;
     window.fixtureTransfer=window.fixture.fixtureRecover();
    });
    await until(()=>p.evaluate(()=>typeof window.releaseRetryRestore==='function'),'release barrier must be reached');
    await writer.evaluate(({retryKey,effectiveDue})=>{
     localStorage.setItem(retryKey,JSON.stringify({due:effectiveDue,attempts:4}));
    },{retryKey,effectiveDue});
    await until(()=>p.evaluate(({retryKey,effectiveDue})=>{
     const state=JSON.parse(localStorage.getItem(retryKey)||'null');
     return state?.due===effectiveDue&&state.attempts===4;
    },{retryKey,effectiveDue}),'recovering tab must observe the competing write');
    await p.evaluate(async()=>{
     window.pauseRetryRestore=false;
     window.releaseRetryRestore();
     await window.fixtureTransfer;
    });
   }
   const transfer=await p.evaluate(async({retained,retryKey,stronger})=>{
    if(!stronger){
      window.network=false;window.denyAll=false;
      await window.fixture.fixtureRecover();
    }
    const retry=JSON.parse(localStorage.getItem(retryKey)||'null');
     return {floor:retry?.due??null,attempts:retry?.attempts??null,
     primary:!!localStorage.getItem(retained),rows:(await (await import('/play-start-backup.mjs')).listFallback()).length};
   },{retained,retryKey,stronger});
   assert.deepEqual(transfer,{floor:guarded&&!denyRetry?effectiveDue:null,attempts:guarded&&!denyRetry?(stronger?4:1):null,primary:!(guarded&&denyRetry),rows:guarded&&denyRetry?1:0});
   await p.close();
   const reopened=await open(true);
   await goOnline(reopened,effectiveDue-1);
   if(guarded){
    // Pass an event-loop window and a second lifecycle cue, then verify no early attempt.
    await reopened.evaluate(async()=>{await window.fixture.fixtureRecover();window.dispatchEvent(new Event('pagehide'));});
    await reopened.waitForTimeout(150);
    assert.equal(calls.length,1,'still too early, so no second attempt');
    await goOnline(reopened,effectiveDue);
   }
   await until(()=>reopened.evaluate(async({retained,uuid})=>{
    return !localStorage.getItem(retained)&&!(await (await import('/play-start-backup.mjs')).listFallback()).some(r=>r.id===uuid);
   },{retained,uuid}),'reopen must consume both copies only after accepted replay');
   assert.deepEqual(calls,Array.from({length:2},()=>({p_game_slug:slug,p_play_ids:[uuid]})));
   assert.equal(ids.size,1);
   assert.deepEqual(unexpected,[]);
   console.log(engine.name()+': '+(!guarded?'baseline retries early':denyRetry?'retain native journal until its floor expires':stronger?'preserve another tab’s stronger floor':'copy verified floor before handoff')+'; two attempts, one isolated ID, cleared after verified ACK');
  } finally {await c.close();}
 }
} finally {await b.close();}
