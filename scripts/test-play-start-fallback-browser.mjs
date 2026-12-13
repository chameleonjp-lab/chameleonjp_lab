import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright');
const origin='https://chameleonjp-lab.github.io';
const id='12345678-1234-4123-8123-123456789abc';
const original=Date.now()-86400000;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
 {
  const main=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
  const journal=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const calls=[];let holding=true, exposeRetryAfter=false;
  const obsolete='12345678-1234-4123-8123-123456789abe';
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.pathname.endsWith('/lab_record_play_start_v1')&&r.request().method()==='POST'){
    // Model a slow interception without changing the browser timeout or retry rules.
    if(calls.length===0)await new Promise(resolve=>setTimeout(resolve,350));
    calls.push(r.request().postDataJSON());
    if(calls.at(-1).p_play_id===obsolete)return r.fulfill({status:200,contentType:'application/json',body:'false'});
    return holding?r.fulfill({status:503,headers:{'retry-after':'300',...(exposeRetryAfter?{'access-control-expose-headers':'Retry-After'}:{})},body:'null'}):r.fulfill({status:200,contentType:'application/json',body:'true'});
   }
   if(u.origin!==origin)return r.abort();
   if(u.pathname==='/play-start.js')return r.fulfill({contentType:'text/javascript',body:main});
   if(u.pathname==='/play-start-backup.mjs')return r.fulfill({contentType:'text/javascript',body:journal});
   if(u.pathname==='/fixture')return r.fulfill({contentType:'text/html',body:`
    <script type="module">
     import {recordPlayStart} from '/play-start.js';window.record=recordPlayStart;
     window.journal=()=>import('/play-start-backup.mjs').then(m=>m.listFallback());
     window.retry=()=>import('/play-start-backup.mjs').then(m=>m.readLegacyRetry());
    </script>`});
   return r.abort();
  });
  await ctx.addInitScript(()=>{
   if(location.search.includes('blocked')){
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}});
    Object.defineProperty(navigator,'locks',{get:()=>undefined});
    if(!location.search.includes('online')) Object.defineProperty(navigator,'onLine',{get:()=>false});
   }
  });
  try{
   async function waitUntil(check,label){
    for(let i=0;i<80;i++){if(await check())return;await new Promise(r=>setTimeout(r,50));}
    assert.fail(label);
   }
   async function open(q=''){const p=await ctx.newPage();await p.goto(origin+'/fixture'+q);await p.waitForFunction(()=>window.record);return p;}
   const a=await open('?blocked');
   assert.equal(await a.evaluate(({id,t})=>record('fixture_game',{mode:'normal',id,startedAt:t,legacyOwned:true}),{id,t:original}),false);
   {
    await a.waitForFunction(async()=> (await journal()).length===1);
    assert.deepEqual(await a.evaluate(()=>journal()),[{id,slug:'fixture_game',mode:'normal',time:original,batch:false}]);
   }
   await a.close();assert.equal(calls.length,0);
   const b=await open();
   await b.waitForFunction(id=>localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id),id);
   const restored=await b.evaluate(id=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id)),id);
   assert.equal(restored.id,id);assert.equal(restored.time,original);assert.equal(restored.mode,'normal');
   await b.waitForFunction(async()=> (await journal()).length===0);
   // The journal is cleared once localStorage owns the record, before the POST.
   await waitUntil(()=>calls.length>=1,'reopening should send the retained start');
   assert.deepEqual(calls,[{p_play_id:id,p_game_slug:'fixture_game'}]);
   assert.equal(await b.evaluate(id=>localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id)!==null,id),true);
   await waitUntil(()=>b.evaluate(()=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2'))?.attempts===1),'wait for mocked failure handling');
   const localBackoff=await b.evaluate(()=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2')));
   assert.equal(localBackoff.attempts,1);
   assert.ok(localBackoff.due-Date.now()<=70000,'no readable Retry-After uses default backoff');
   // Keep the same item across a failed real response. This proof uses a
   // synthetic browser clock advance to pass the exponential backoff.
   await b.close();holding=false;
   const c=await ctx.newPage();await c.addInitScript(()=>{const base=Date.now.bind(Date);Date.now=()=>base()+600000;});
   await c.goto(origin+'/fixture');await c.waitForFunction(()=>window.record);
   await c.waitForFunction(id=>!localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id),id);
   assert.deepEqual(calls,[{p_play_id:id,p_game_slug:'fixture_game'},{p_play_id:id,p_game_slug:'fixture_game'}]);
   await c.close();
   const second='12345678-1234-4123-8123-123456789abd';
   const offline=await open('?blocked');
   assert.equal(await offline.evaluate(({id,t})=>record('fixture_game',{mode:'normal',id,startedAt:t,legacyOwned:true}),{id:second,t:original}),false);
   await offline.waitForFunction(async id=>(await journal()).some(x=>x.id===id),second);
   await offline.close();
   holding=true;exposeRetryAfter=true;
   const denied=await open('?blocked&online');
   await denied.waitForFunction(async id=>(await journal()).some(x=>x.id===id),second);
   for(let i=0;i<50&&calls.length<3;i++)await new Promise(r=>setTimeout(r,100));
   assert.deepEqual(calls[2],{p_play_id:second,p_game_slug:'fixture_game'},'online reopen sends without localStorage');
   assert.deepEqual(await denied.evaluate(()=>journal()),[{id:second,slug:'fixture_game',mode:'normal',time:original,batch:false}]);
   await denied.waitForFunction(async()=> (await retry())?.attempts===1);
   const reservation=await denied.evaluate(()=>retry());
   const due=reservation.due;
   assert.ok(due-reservation.startedAt>=300000,'honors server Retry-After beyond default jitter');
   await denied.close();
   holding=false;
   const stillWaiting=await open('?blocked&online');
   await stillWaiting.waitForFunction(async()=> (await retry())?.attempts===1);
   await stillWaiting.evaluate(()=>window.dispatchEvent(new Event('online')));
   await new Promise(r=>setTimeout(r,200));
   assert.equal(calls.length,3,'reopening does not reset Retry-After');
   const atDeadline=async()=>{
    const page=await ctx.newPage();
    await page.addInitScript(due=>{Date.now=()=>due;},due);
    await page.goto(origin+'/fixture?blocked&online');
    return page;
   };
   const [acknowledged, contender]=await Promise.all([atDeadline(),atDeadline()]);
   await acknowledged.waitForFunction(()=>window.record);
   await waitUntil(async()=>calls.length===4,'expected retry when persisted deadline passes');
   await waitUntil(async()=>await acknowledged.evaluate(async()=>(await journal()).length===0),'exact acknowledgement should clear the durable row');
   await new Promise(r=>setTimeout(r,200));
   assert.deepEqual(calls.slice(2),Array(2).fill({p_play_id:second,p_game_slug:'fixture_game'}));
   await Promise.all([acknowledged.close(),contender.close()]);
   // After the preceding committed fixture_game turn, visit fixture_obsolete
   // before fixture_valid so this exercises rejection, not immediate success.
   const healthy='12345678-1234-4123-8123-123456789abf';
   const seed=await open('?blocked');
   await seed.evaluate(async ({obsolete,healthy,original})=>{
    await record.durable('fixture_obsolete',{id:obsolete,startedAt:original-1,legacyOwned:true});
    await record.durable('fixture_valid',{id:healthy,startedAt:original,legacyOwned:true});
   },{obsolete,healthy,original});
   await waitUntil(()=>seed.evaluate(async ({obsolete,healthy})=>
    (await journal()).filter(row=>[obsolete,healthy].includes(row.id)).length===2,{obsolete,healthy}),
    'both fixtures must be committed before the seed tab closes');
   await seed.close();
   const t=Date.now()+3_600_000;
   async function openAt(when){
    const p=await ctx.newPage(); await p.addInitScript(when=>{Date.now=()=>when;},when);
    await p.goto(origin+'/fixture?blocked&online'); await p.waitForFunction(()=>window.record);
    return p;
   }
   const beforeObsolete=calls.length;
   const old=await openAt(t);
   await waitUntil(()=>old.evaluate(async id=>
    (await journal()).some(row=>row.id===id&&row.retryNotBefore>Date.now()+60_000),obsolete),
    'the obsolete receipt has a committed per-item delay before the tab closes');
   assert.deepEqual(calls.slice(beforeObsolete),[{p_play_id:obsolete,p_game_slug:'fixture_obsolete'}]);
   await old.close();
   const beforeHealthy=calls.length;
   const next=await openAt(t+60_000);
   await waitUntil(()=>calls.length>beforeHealthy,'healthy receipt should not wait for a parked receipt');
   await waitUntil(()=>next.evaluate(async id=>!(await journal()).some(row=>row.id===id),healthy),
    'a confirmed response clears only the healthy receipt');
   assert.deepEqual(calls.slice(beforeHealthy),[{p_play_id:healthy,p_game_slug:'fixture_valid'}]);
   assert.ok((await next.evaluate(()=>journal())).some(row=>row.id===obsolete&&row.time===original-1),
    'ambiguous receipt remains preserved with its original start date');
   await next.close();
   console.log('PASS fixed: IndexedDB fallback retains ID/time during storage failure and offline close, reopens, replay uses the same legacy ID only');
  }finally{await ctx.close();}
 }
}finally{await browser.close();}
