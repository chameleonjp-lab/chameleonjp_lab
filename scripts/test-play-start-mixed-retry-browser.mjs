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
}finally{await browser.close();}
