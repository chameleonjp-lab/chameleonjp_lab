import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium,webkit} from 'playwright';
const fixture=await readFile(new URL('./fixtures/rotation-idb-list-rehearsal.mjs',import.meta.url));
const legacySource=await readFile(new URL('../play-start-backup.mjs',import.meta.url));
const server=createServer((request,response)=>{
 if(request.url==='/fixture.mjs')response.writeHead(200,{'content-type':'text/javascript'}).end(fixture);
 else if(request.url==='/legacy.mjs')response.writeHead(200,{'content-type':'text/javascript'}).end(legacySource);
 else if(request.url==='/')response.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>isolated IndexedDB</title>');
 else response.writeHead(404).end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const root='http://127.0.0.1:'+server.address().port+'/';
const retryServer=createServer((request,response)=>{
 const exposed=request.url==='/exposed';
 if(!exposed&&request.url!=='/hidden')return response.writeHead(404).end();
 const headers={'access-control-allow-origin':new URL(root).origin,'access-control-allow-methods':'POST, OPTIONS',
  'access-control-allow-headers':'apikey, content-type'};
 if(request.method==='OPTIONS')return response.writeHead(204,headers).end();
 if(request.method!=='POST')return response.writeHead(405).end();
 if(exposed)headers['access-control-expose-headers']='retry-after';
 request.resume();response.writeHead(429,{...headers,'retry-after':'120','content-type':'application/json'}).end('{}');
});
const source=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
const backoff=source.slice(source.indexOf('function backoff('),source.indexOf('function canSendLegacy('));
assert.ok(backoff.includes('function legacyRetryDelay('));
await new Promise(resolve=>retryServer.listen(0,'127.0.0.1',resolve));
const retryRoot='http://127.0.0.1:'+retryServer.address().port+'/';
const start=Date.parse('2026-12-09T14:59:59Z'),now=start+60_100;
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const rows=[1,2,3].map(n=>({id:id(n),slug:'rotation_reversi',mode:'default',time:start+n,batch:false}));
try{
 for(const engine of (process.argv.includes('--chromium-only')?[chromium]:[chromium,webkit])){
  const browser=await engine.launch();
  try{
   const c=await browser.newContext({serviceWorkers:'block'});
   const requests=[];
   await c.route('**/*',route=>{
    const url=route.request().url();
    if(url===root||url===root+'fixture.mjs'||url===root+'legacy.mjs'||url===retryRoot+'hidden'||url===retryRoot+'exposed')return route.continue();
    requests.push(url);return route.abort();
   });
   const openTab=async(dbName='isolated-rotation-rehearsal')=>{
    const page=await c.newPage();await page.goto(root);
    await page.evaluate(async dbName=>{
     const {reserveRotationGroup,settleRotationGroup,promoteUnleasedRotationRow}=await import('/fixture.mjs');
     const ask=request=>new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
     });
     const q=indexedDB.open(dbName,1);
     q.onupgradeneeded=()=>q.result.createObjectStore('receipts',{keyPath:'id'});
     const db=await ask(q);
     const tx=async work=>{
      const t=db.transaction('receipts','readwrite');
      const done=new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error??Error('aborted'));});
      const s=t.objectStore('receipts');
      const r=Promise.resolve(work({get:k=>ask(s.get(k)),put:x=>ask(s.put(x)),delete:k=>ask(s.delete(k))})).catch(error=>{
       try{t.abort();}catch{}throw error;
      });
      return (await Promise.all([r,done]))[0];
     };
     window.queue={promote:(row,now,mode)=>promoteUnleasedRotationRow(tx,{row,now,copyAndVerify:saved=>{
       if(mode==='quota')return false;
       const key='fixture-primary:'+saved.id;
       localStorage.setItem(key,JSON.stringify(saved));
       return localStorage.getItem(key)===JSON.stringify(saved);
      }}),
      reserve:x=>reserveRotationGroup(tx,x),settle:x=>settleRotationGroup(tx,x),
      settleWithWriteFailure:(input,failOn)=>settleRotationGroup(work=>tx(s=>work({...s,delete:async id=>{
       if(id===failOn)throw Error('fixture rejects the second deletion');
       return s.delete(id);
      }})),input),
      put:rows=>tx(async s=>{for(const row of rows)await s.put(row);}),
      read:ids=>tx(async s=>{const values=[];for(const id of ids)values.push((await s.get(id))??null);return values;})};
    },dbName);
    return page;
   };
   const [a,b]=await Promise.all([openTab(),openTab()]);
   await a.evaluate(rows=>queue.put(rows),rows);
   const pair=await Promise.all([a,b].map((p,i)=>p.evaluate(opts=>queue.reserve(opts),{candidates:rows,now,token:'tab-'+i})));
   assert.deepEqual(pair.map(x=>x.status).sort(),['cooldown','reserved']);
   const win=pair.find(x=>x.status==='reserved');
   assert.deepEqual(win.ids,rows.map(r=>r.id));
   const arrived={...rows[0],id:id(4),time:now+5};
   await b.evaluate(row=>queue.put([row]),arrived);
   const payload={lease:win.lease,acknowledged:[id(1),id(2)],due:now+60_000};
   assert.deepEqual((await b.evaluate(x=>queue.settle(x),payload)).deleted,[id(1),id(2)]);
   await a.close();await b.close();
   const reopened=await openTab();
   assert.deepEqual(await reopened.evaluate(ids=>queue.read(ids),[id(1),id(2),id(3),id(4)]),[null,null,rows[2],arrived]);
   assert.equal((await reopened.evaluate(x=>queue.settle(x),payload)).status,'stale');
   const nextClock=now+60_020;
   const next=await reopened.evaluate(x=>queue.reserve(x),{candidates:[rows[2],arrived],now:nextClock,token:'after-reopen'});
   assert.deepEqual(next.ids,[id(3),id(4)]);
   const completion={lease:next.lease,acknowledged:next.ids,due:nextClock+60_000};
   const abortMirror=await reopened.evaluate(async({completion,failOn})=>{
    try {await queue.settleWithWriteFailure(completion,failOn);return 'write unexpectedly succeeded';}
    catch (error) {return error.message;}
   },{completion,failOn:id(4)});
   assert.equal(abortMirror,'fixture rejects the second deletion');
   assert.deepEqual(await reopened.evaluate(ids=>queue.read(ids),[id(3),id(4),'legacy-retry']),[rows[2],arrived,next.lease]);
   assert.deepEqual((await reopened.evaluate(x=>queue.settle(x),completion)).deleted,[id(3),id(4)]);
   assert.deepEqual(await reopened.evaluate(ids=>queue.read(ids),[id(3),id(4)]),[null,null]);
   console.log(engine.name()+': failed second delete rolls back the first delete and retains the matching lease.');
   const retry=await reopened.evaluate(async({retryRoot,backoff})=>{
    const delayFor=new Function('minute','Math',backoff+';return legacyRetryDelay;')(60_000,{...Math,min:Math.min, floor:Math.floor,random:()=>0.5});
    const results=[];
    for(const route of ['hidden','exposed']){
     const response=await fetch(retryRoot+route,{method:'POST',headers:{'content-type':'application/json',apikey:'fixture'},body:'{}'});
     const value=response.headers.get('retry-after');
     results.push({status:response.status,value,ms:delayFor(1,Number(value??0))});
    }
    return results;
   },{retryRoot,backoff});
   assert.deepEqual(retry,[{status:429,value:null,ms:65_000},{status:429,value:'120',ms:125_000}]);
   // Test real old/new modules sharing the same IndexedDB store and retry metadata.
   const oldTab=await c.newPage();await oldTab.goto(root);
   const seventeen=Array.from({length:17},(_,i)=>({...rows[0],id:id(i+20),time:now-65_000+i}));
   await oldTab.evaluate(async({rows,now})=>{
    window.legacy=await import('/legacy.mjs');
    for(const row of rows)await legacy.saveFallback(row);
    const prior=await legacy.reserveLegacyRetry(rows[0],now-1,now);
    await legacy.finishLegacyRetry(prior.claim,now,4);
    window.inFlight=(await legacy.reserveLegacyRetry(rows[0],now,now+60_000)).claim;
   },{rows:seventeen,now});
   const newTab=await openTab('chameleonjp-lab-play-start-fallback-v1');
   const claim=at=>newTab.evaluate(opts=>queue.reserve(opts),{candidates:seventeen,now:at,token:'mixed-version'});
   assert.equal((await claim(now+59_999)).status,'cooldown');
   const handover=await claim(now+60_000), due=now+180_000;
   assert.deepEqual(handover.ids,seventeen.slice(0,16).map(row=>row.id));
   // Restored LocalStorage must not divert an ID out of an active group.
   const promoted=newTab.evaluate(async({rows,now})=>{
    const outcomes=[];
    outcomes.push(await queue.promote(rows[1],now,'ok'));
    outcomes.push(await queue.promote(rows[16],now,'quota'));
    outcomes.push(await queue.promote(rows[16],now,'ok'));
    const persisted=JSON.parse(localStorage.getItem('fixture-primary:'+rows[16].id));
    const owned=localStorage.getItem('fixture-primary:'+rows[1].id);
    const after=await queue.read([rows[1].id,rows[16].id]);
    return {outcomes,persisted,owned,after};
   },{rows:seventeen,now:now+60_001});
   assert.deepEqual(await promoted,{outcomes:['leased','retained','promoted'],
     persisted:seventeen[16],owned:null,after:[seventeen[1],null]});
   // Restore the unreserved test row to retain the existing old/new retry scenario.
   await newTab.evaluate(async row=>{
    await queue.put([row]);localStorage.removeItem('fixture-primary:'+row.id);
   },seventeen[16]);
   console.log(engine.name()+': restoring LocalStorage preserves ownership of leased IDs; quota refusal retains unleased IDs.');
   await oldTab.evaluate(now=>legacy.finishLegacyRetry(inFlight,now+80_000,0),now);
   const refused=await newTab.evaluate(x=>queue.settle(x),{lease:handover.lease,acknowledged:[],due});
   assert.deepEqual(refused,{status:'settled',deleted:[],unremoved:16});
   await newTab.close();await oldTab.close();
   const legacyAgain=await c.newPage();await legacyAgain.goto(root);
   const observation=await legacyAgain.evaluate(async({row,due})=>{
    const old=await import('/legacy.mjs');
    const early=await old.reserveLegacyRetry(row,due-1,due+60_000);
    const ready=await old.reserveLegacyRetry(row,due,due+60_000);
    return {early:early.retry?.due,attempts:ready.claim?.attempts,pending:await old.listFallback()};
   },{row:seventeen[16],due});
   assert.deepEqual(observation,{early:due,attempts:4,pending:seventeen});
   console.log(engine.name()+': old -> group -> old preserves retry history and 17 original IndexedDB rows.');
   assert.deepEqual(requests,[]);
   console.log(engine.name()+': loopback cross-origin Retry-After exposed vs hidden: 125000/65000 ms.');
   console.log(engine.name()+': two tabs share a single native IndexedDB reservation; partial ACK and reopen preserve the other IDs.');
  } finally {await browser.close();}
 }
}finally{await Promise.all([server,retryServer].map(s=>new Promise(resolve=>s.close(resolve))));}
