import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const mobile=process.argv.includes('--webkit');
const source=await readFile(new URL('../play-start-batch.mjs',import.meta.url));
const oldSource=await readFile(new URL('./fixtures/play-start-125-baseline.mjs',import.meta.url));
const now=Date.parse('2026-12-06T14:59:45.000Z');
const server=http.createServer((q,r)=>{
 if(q.url==='/candidate.mjs'||q.url==='/baseline.mjs')
 return r.writeHead(200,{'Content-Type':'text/javascript'}).end(q.url==='/candidate.mjs'?source:oldSource);
 return r.writeHead(200,{'Content-Type':'text/html'}).end(`<meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><script type=module>
 import * as m from '/candidate.mjs'; import * as original from '/baseline.mjs';
 Object.assign(window,{m,original,queue:m.createIndexedPlayOutbox({indexedDB,uuid:()=>crypto.randomUUID()})});
 </script>`);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await (mobile?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
 const context=await browser.newContext({serviceWorkers:'block',...(mobile?{viewport:{width:402,height:700},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{})});
 const wire=[]; const replies=[];
 await context.route('**/*',async route=>{
  if(route.request().url()===base+'/mock-rpc'){
   wire.push(route.request().postDataJSON());
   const reply=replies.shift(); assert.ok(reply);
   if(reply==='lose-response')return route.abort('connectionreset');
   return route.fulfill({json:reply});
  }
  return route.request().url().startsWith(base+'/')?route.continue():route.abort();
 });
 const page=async()=>{const p=await context.newPage();await p.goto(base);await p.waitForFunction(()=>window.queue);return p;};
 let a=await page(), b=await page();
 if(mobile)await b.setViewportSize({width:700,height:402});
 async function record(p,id,tm=now,slug='iroate',old=false){
  return p.evaluate(([id,tm,slug,old])=>(old?original.createIndexedPlayOutbox({indexedDB,uuid:()=>crypto.randomUUID()}):queue).append(slug,id,tm),
    [id,tm,slug,old]);
 }
 const view=(p,id,tm=now,slug='iroate')=>p.evaluate(([id,tm,slug])=>queue.confirmation(slug,id,tm),[id,tm,slug]).then(v=>v.status);
 const claim=(p,t,o)=>p.evaluate(([t,o])=>queue.claim(t,o,true),[t,o]);
 const settle=(p,row,t,outcome)=>p.evaluate(([row,t,outcome])=>queue.settle(row,t,outcome,()=>0.5),[row,t,outcome]);
 const send=(p,row)=>p.evaluate(async ([ep,row])=>{try{return await m.sendCumulativePlay({fetch:window.fetch.bind(window),endpoint:ep,publishableKey:'isolated'},row);}
   catch{return {status:'retry'};}},[base+'/mock-rpc',row]);

 assert.equal(await record(a,'legacy',now,'iroate',true),true);
 const dup=await Promise.all([record(a,'alpha'),record(b,'alpha')]);
 assert.equal(dup.filter(Boolean).length,1);
 assert.equal(await record(b,'beta'),true);
 assert.equal(await view(a,'alpha'),'pending');
 assert.equal(await view(a,'legacy'),'untracked');
 assert.equal(await view(a,'alpha',now+1),'untracked');
 assert.equal(await view(a,'alpha',now,'ironarabe'),'untracked');
 assert.equal(wire.length,0,'database handoff + read-only status sends no network');

 const first=await claim(a,now,'lease-one');
 assert.equal(first.total,3);
 const thirdTime=now+1000;
 assert.equal(await record(b,'gamma',thirdTime),true);
 replies.push({status:'accepted',accepted_total:2,retry_after_seconds:0});
 await settle(a,first,now,await send(a,first));
 assert.equal(await view(b,'alpha'),'confirmed');
 assert.equal(await view(b,'beta'),'pending');
 assert.equal(await view(b,'gamma',thirdTime),'pending');
 assert.equal(await view(b,'legacy'),'untracked');
 assert.equal(wire.length,1);
 assert.equal(wire[0].p_play_day,'2026-12-06');

 const t=now+70000;
 const second=await claim(b,t,'lease-two');
 assert.equal(second.total,4);
 await settle(a,first,t,{status:'accepted',acceptedTotal:3});
 assert.equal(await view(a,'beta'),'pending','stale lease cannot write current watermark');
 await settle(b,{...second,producer:crypto.randomUUID()},t,{status:'accepted',acceptedTotal:4});
 assert.equal(await view(a,'beta'),'pending','wrong producer cannot write current watermark');
 replies.push('lose-response');
 await settle(b,second,t,await send(b,second));
 assert.equal(await view(a,'beta'),'pending','lost response after possible credit stays pending');

 await a.close(); a=await page();
 assert.equal(await view(a,'alpha'),'confirmed','confirmed status persists through reload');
 assert.equal(await view(a,'beta'),'pending','pending and its receipt identity persist');
 const final=await claim(a,t+180000,'lease-three');
 replies.push({status:'accepted',accepted_total:4});
 await settle(a,final,t+180000,await send(a,final));
 assert.equal(await view(b,'beta'),'confirmed');
 assert.equal(await view(b,'gamma',thirdTime),'confirmed');
 assert.equal(wire.length,3,'one accepted request covers both play ids, with no per-play status calls');
 assert.equal(new Set(wire.map(r=>r.p_producer_id)).size,1);

 const next=now+20_000;
 assert.equal(await record(b,'new-day',next),true);
 assert.equal(await record(b,'other-color',next,'ironarabe'),true);
 assert.equal(await view(b,'new-day',next),'pending','prior day watermark cannot confirm other day');
 assert.equal(await view(b,'other-color',next,'ironarabe'),'pending','prior slug watermark cannot confirm other slug');
 const nextClaim=await claim(b,t+181000,'lease-four');
 assert.equal(nextClaim.day,'2026-12-07');
 replies.push({status:'invalid',reason:'invalid_input'});
 await settle(b,nextClaim,t+181000,await send(b,nextClaim));
 const slug=nextClaim.slug;
 assert.equal(await view(a,slug==='iroate'?'new-day':'other-color',next,slug),'terminal');
 assert.equal(await view(a,'beta'),'confirmed');
 assert.equal(wire.length,4);
 const overshootTime=next+86400000;
 const over=await page();
 await over.evaluate(()=>{window.queue=m.createIndexedPlayOutbox({indexedDB,uuid:()=>crypto.randomUUID(),dbName:'isolated-overshoot'});});
 assert.equal(await record(over,'in-flight',overshootTime),true);
 const bounded=await claim(over,t+86400000,'overshoot-lease');
 assert.equal(bounded.total,1);
 assert.equal(await record(over,'tail',overshootTime),true);
 replies.push({status:'accepted',accepted_total:2});
 await settle(over,bounded,t+86400000,await send(over,bounded));
 assert.equal(await view(over,'in-flight',overshootTime),'confirmed','server lower bound covers only requested prefix');
 assert.equal(await view(over,'tail',overshootTime),'pending','concurrent unrequested tail stays pending');
 assert.equal(wire.length,5);
 assert.ok(wire.every(r=>Object.keys(r).sort().join(',')==='p_game_slug,p_play_day,p_producer_id,p_total'));
 console.log('PASS '+(mobile?'WebKit mobile emulation':'Chromium')+' IndexedDB: 2 tabs, reload, old marker unknown, partial ACK, concurrent append, wrong producer/stale lease, lost response, day/slug isolation, terminal, 5 existing RPC calls only / no status GET or metadata leakage');

 // Reuse the previous 1-of-2 watermark. Never turn a pre-rollout tail into
 // a new day's play or treat an uncorrelated failure as a committed hold.
 const at=t+86400000+60000;
 const expired=await claim(over,at,'expired-owner');
 assert.equal(expired.total,2);
 replies.push({status:'invalid',reason:'day_before_rollout'});
 const warnings=await over.evaluate(async ([ep,clock])=>{
   const report=[],uuid=()=>crypto.randomUUID();
   const sender=m.createPlayBatchSender({store:queue,uuid,now:()=>clock,
     send:row=>m.sendCumulativePlay({fetch:window.fetch.bind(window),endpoint:ep,publishableKey:'isolated'},row),
     report:e=>report.push(e)});
   await sender.flush();
   return report;
 },[base+'/mock-rpc',at+20001]);
 assert.deepEqual(warnings,[{code:'day_before_rollout'}]);
 await settle(over,expired,at+20002,{status:'accepted',acceptedTotal:2});
 await over.close();
 const reopened=await page();
 await reopened.evaluate(()=>{window.queue=m.createIndexedPlayOutbox({indexedDB,uuid:()=>crypto.randomUUID(),dbName:'isolated-overshoot'});});
 assert.equal(await view(reopened,'in-flight',overshootTime),'confirmed');
 assert.equal(await view(reopened,'tail',overshootTime),'terminal','legacy confirmation contract remains intact');
 assert.equal(await claim(reopened,at+86400000,'next-day'),null,'no automatic resubmission');
 assert.deepEqual(await reopened.evaluate(async ([day,tm])=>{
   await queue.append('iroate','other-mode',tm,'practice');
   return Promise.all([queue.inspectDay('iroate',day),queue.inspectDay('iroate',day,'practice'),
     queue.inspectDay('ironarabe',day),queue.inspectDay('iroate','2026-12-09')]);
 },[expired.day,overshootTime]),[{status:'held',reason:'day_before_rollout',ack:1,total:2},
   {status:'pending',ack:0,total:1},{status:'untracked'},{status:'untracked'}]);
 assert.equal(await a.evaluate(async slug=>(await queue.inspectDay(slug,'2026-12-07')).status,slug),'terminal');
 await assert.rejects(reopened.evaluate(()=>m.createIndexedPlayOutbox({indexedDB:null}).inspectDay('iroate','2026-12-08')),/Durable play count storage unavailable/);
 // A diagnostic read must not install a database on a fresh device.
 assert.deepEqual(await reopened.evaluate(async()=>{
   const dbName='unused-'+crypto.randomUUID();
   const result=await m.createIndexedPlayOutbox({indexedDB,dbName}).inspectDay('iroate','2026-12-08');
   const prior=await new Promise((resolve,reject)=>{
     const q=indexedDB.open(dbName);
     let version;
     q.onupgradeneeded=e=>{version=e.oldVersion; q.transaction.abort();};
     q.onerror=()=>q.error?.name==='AbortError' && version===0 ? resolve(version) : reject(q.error);
     q.onsuccess=()=>{const n=q.result.version;q.result.close();resolve(n);};
     q.onblocked=()=>reject(new Error('Unexpected open inspection handle'));
   });
   return {result,prior};
 }),{result:{status:'untracked'},prior:0});
 assert.equal(wire.length,6,'no extra transport for inspection, reload or expired ACK');
 assert.deepEqual(wire[5],{...wire[4],p_total:2});
 console.log('PASS: pre-rollout hold survives late ACK and reload; one mock POST, zero inspection requests.');
} finally{await browser?.close();await new Promise(r=>server.close(r));}

// Extend both the default Chromium run and the standalone WebKit run with a real fixture RPC.
await import('./test-play-start-tab-close-browser.mjs');
