// Loopback-only browser evidence for the isolated Jungle Gym receipt helper.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {readFile} from 'node:fs/promises';
const origin='https://junglegym-rehearsal.invalid';
const logic=await readFile(new URL('./fixtures/junglegym-acked-start-rehearsal.mjs',import.meta.url),'utf8');
const frontend=`
import {deliverJungleLegacy} from './logic.mjs';
const lockName=id=>'jungle-fixture:'+id;
const db=new Promise((resolve,reject)=>{
  const request=indexedDB.open('start-rehearsal',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('proof');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
async function withStore(mode,cb){
  const target=await db;
  return new Promise((resolve,reject)=>{
    const tx=target.transaction('proof',mode);
    const request=cb(tx.objectStore('proof'),tx);
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=tx.onerror=()=>reject(tx.error??new Error('rehearsal abort'));
  });
}
async function send(path,body){
  const result=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return result.json();
}
globalThis.exercise=(run,score,abort=false)=>deliverJungleLegacy({
  lock:(id,fn)=>navigator.locks.request(lockName(id),fn),
  read:id=>withStore('readonly',s=>s.get(id)),
  write:(id,proof)=>withStore('readwrite',(s,tx)=>{
    const r=s.put(proof,id);
    if(abort)r.onsuccess=()=>tx.abort();
    return r;
  }),
  start:r=>send('/start',r),
  finish:(r,s)=>send('/finish',{...r,score:s}),
},run,score);
globalThis.waiting=async id=>(await navigator.locks.query()).pending.some(x=>x.name===lockName(id));
`;
const createRun=n=>({p_run_id:'00000000-0000-4000-8000-00000000000'+n,
  p_player_key:'00000000-0000-4000-8000-000000000099',p_mode:'oni_hard',p_display_name:'Player'});
for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  const context=await browser.newContext({serviceWorkers:'block'});
  const requests=[],starts=new Map(),storedScores=new Map(),seen=new Set();
  const firstRun=createRun(1), secondRun=createRun(2);
  let unlock, signalFirst;
  const firstArrival=new Promise(r=>{signalFirst=r;});
  const gate=new Promise(r=>{unlock=r;});
  try{
    await context.route('**/*',async route=>{
      const request=route.request();
      const url=request.url();
      if(url===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><script type="module" src="/fixture.mjs"></script>'});
      if(url===origin+'/fixture.mjs')return route.fulfill({contentType:'text/javascript',body:frontend});
      if(url===origin+'/logic.mjs')return route.fulfill({contentType:'text/javascript',body:logic});
      const start=url===origin+'/start';
      if((!start&&url!==origin+'/finish')||request.method()!=='POST')return route.abort();
      const body=request.postDataJSON(), id=body.p_run_id;
      requests.push([start?'start':'finish',id]);
      if(start){
        const row=JSON.stringify([body.p_player_key,body.p_mode,body.p_display_name]);
        if(!starts.has(id))starts.set(id,row);
        if(id===firstRun.p_run_id&&!seen.has(id)){seen.add(id);signalFirst();await gate;}
        return route.fulfill({json:starts.get(id)===row});
      }
      if(starts.has(id)&&!storedScores.has(id))storedScores.set(id,body.score);
      return route.fulfill({json:starts.has(id)&&storedScores.get(id)===body.score});
    });
    const open=async()=>{const p=await context.newPage();await p.goto(origin+'/');await p.waitForFunction(()=>Boolean(globalThis.exercise));return p;};
    const a=await open(), b=await open();
    const pending=a.evaluate(r=>globalThis.exercise(r),firstRun);
    await Promise.race([firstArrival,pending.then(()=>{throw Error('start finished before release');})]);
    const end=b.evaluate(r=>globalThis.exercise(r,91),firstRun);
    await b.waitForFunction(id=>globalThis.waiting(id),firstRun.p_run_id);
    assert.deepEqual(requests,[['start',firstRun.p_run_id]]);
    unlock();
    assert.deepEqual(await Promise.all([pending,end]),[true,true]);
    assert.deepEqual(requests.map(x=>x[0]),['start','finish']);
    // A committed proof is available to a separately opened tab after close.
    await a.close();
    await b.close();
    const c=await open();
    assert.equal(await c.evaluate(r=>globalThis.exercise(r,91),firstRun),true);
    assert.deepEqual(requests.map(x=>x[0]),['start','finish','finish']);
    // A forced abort cannot leave a successful positive proof for other tabs.
    assert.equal(await c.evaluate(r=>globalThis.exercise(r,undefined,true),secondRun),true);
    await c.close();
    const d=await open();
    assert.equal(await d.evaluate(r=>globalThis.exercise(r,82),secondRun),true);
    assert.deepEqual(requests.filter(x=>x[1]===secondRun.p_run_id).map(x=>x[0]),['start','start','finish']);
    assert.equal(starts.size,2);
    assert.equal(storedScores.size,2);
    console.log(engine.name(), 'native cross-tab lock and IndexedDB commit/abort: 2 starts, 2 results; no external requests');
  }finally{
    unlock();
    await context.close();
    await browser.close();
  }
}
