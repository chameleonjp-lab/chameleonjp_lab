import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.argv.includes('--webkit')?webkit:chromium;
const moduleBody=await readFile(new URL('../play-start-batch.mjs',import.meta.url));
const listen=server=>new Promise((resolve,reject)=>{
 server.once('error',reject);server.listen(0,'127.0.0.1',resolve);
});
const requestLog=[], totals=new Map();
const app=createServer(async(req,res)=>{
 try {
  if(req.url==='/play-start-batch.mjs')return res.writeHead(200,{'content-type':'text/javascript'}).end(moduleBody);
  if(req.method==='POST' && req.url==='/receipt'){
   let raw='';for await(const chunk of req)raw+=chunk;
   const p=JSON.parse(raw);
   const key=JSON.stringify([p.producer,p.slug,p.day,p.mode]);
   const before=totals.get(key)??0, after=Math.max(before,p.total);
   totals.set(key,after);requestLog.push({total:p.total,delta:after-before,day:p.day});
   return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({status:'accepted',acceptedTotal:after}));
  }
  res.writeHead(200,{'content-type':'text/html'}).end(`<!doctype html><script>
   window.docMarker=crypto.randomUUID();window.restoreEvents=[];
   addEventListener('pageshow',event=>restoreEvents.push(event.persisted));
  </script><script type="module">
   import {createIndexedPlayOutbox} from '/play-start-batch.mjs';
   window.outbox=createIndexedPlayOutbox({indexedDB,uuid:()=>crypto.randomUUID()});
   window.upload=async packet=>(await fetch('/receipt',{method:'POST',body:JSON.stringify(packet)})).json();
  </script>`);
 }catch{res.writeHead(500).end();}
});
const away=createServer((_req,res)=>res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Away</title>'));
let browser;
try {
 await Promise.all([listen(app),listen(away)]);
 const home='http://127.0.0.1:'+app.address().port+'/';
 const offsite='http://localhost:'+away.address().port+'/';
 browser=await engine.launch(engine===chromium?{
   ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chromium'}),
   ignoreDefaultArgs:['--disable-back-forward-cache'],
   args:['--no-sandbox','--site-per-process','--enable-features=BackForwardCache'],
 }:undefined);
 const ctx=await browser.newContext();
 // Do not add request interception: it can change history-cache eligibility.
 // Both servers, all fetches and the game module are loopback-only.
 const [a,b]=await Promise.all([ctx.newPage(),ctx.newPage()]);
 const cdp=engine===chromium?await ctx.newCDPSession(a):null,reasons=[];
 if(cdp){
  await cdp.send('Page.enable');
  cdp.on('Page.backForwardCacheNotUsed',e=>reasons.push(...e.notRestoredExplanations.map(x=>x.reason)));
 }
 for(const p of [a,b]){await p.goto(home);await p.waitForFunction(()=>window.outbox&&restoreEvents.length);}
 const t=Date.parse('2026-12-09T14:59:00Z');
 const append=(p,id,time)=>p.evaluate(([id,time])=>outbox.append('liquid_reversi',id,time),[id,time]);
 const claim=(p,time,id)=>p.evaluate(([time,id])=>outbox.claim(time,id,true),[time,id]);
 const deliver=(p,packet,time)=>p.evaluate(async([packet,time])=>{
  const reply=await upload(packet);await outbox.settle(packet,time,reply,()=>0.5);return reply;
 },[packet,time]);
 await append(a,'started-before-navigation',t);
 const stale=await claim(a,t+1000,'away-tab');
 assert.equal(stale.total,1);
 await a.evaluate(packet=>{window.retainedPacket=packet;},stale);
 const marker=await a.evaluate(()=>docMarker);
 await a.goto(offsite);
 // After lease expiry the second tab sends the exact same cumulative total.
 const sent=await claim(b,t+61000,'second-tab');
 assert.deepEqual([sent.producer,sent.total,sent.day],[stale.producer,1,stale.day]);
 await deliver(b,sent,t+61001);
 // A restored document may fire pageshow without a second load event.
 // Navigate to the actual session entry and wait for its own state instead.
 if(cdp){
  const history=await cdp.send('Page.getNavigationHistory');
  const previous=history.entries[history.currentIndex-1];
  assert.equal(previous?.url,home,'the prior navigation entry is the local test page');
  await cdp.send('Page.navigateToHistoryEntry',{entryId:previous.id});
 }else{
  await a.goBack({waitUntil:'commit',timeout:10_000});
 }
 await a.waitForFunction(({home,marker})=>location.href===home && window.outbox && window.restoreEvents?.length &&
   (window.docMarker!==marker || window.restoreEvents.length>1),{home,marker},{timeout:10_000});
 const found=await a.evaluate(()=>({marker:docMarker,events:restoreEvents,packet:window.retainedPacket}));
 const restored=found.marker===marker&&found.events.at(-1)===true;
 if(restored){
  assert.deepEqual(found.packet,stale,'the earlier JavaScript heap must survive');
  await deliver(a,found.packet,t+62000);
  assert.deepEqual(requestLog.map(x=>x.delta),[1,0],'late send from the restored heap must not count twice');
 }else{
  assert.notEqual(found.marker,marker);
  assert.equal(found.events.at(-1),false);
  assert.equal(found.packet,undefined);
  // The runner can replay the old serialized packet as a control. This
  // exercises dedupe and the stale lease without claiming the old heap survived.
  await deliver(a,stale,t+62000);
  assert.deepEqual(requestLog.map(x=>x.delta),[1,0]);
 }
 assert.equal(await append(a,'started-before-navigation',t),false);
 assert.equal(await append(a,'fresh-after-back',t+63000),true);
 assert.equal(await claim(a,t+121000,'too-early'),null);
 const next=await claim(a,t+121001,'new-day');
 assert.equal(next.producer,stale.producer);
 assert.equal(next.day,'2026-12-10');
 await deliver(a,next,t+121002);
 assert.equal([...totals.values()].reduce((n,x)=>n+x,0),2);
 assert.deepEqual(requestLog.map(x=>[x.delta,x.day]),[[1,'2026-12-09'],[0,'2026-12-09'],[1,'2026-12-10']]);
 assert.equal(await claim(a,t+500000,'after-confirmation'),null);
 if(restored)console.log(engine.name()+': PASS real BFCache restoration, stale total +0, subsequent new day +1.');
 else {
  const message=engine.name()+': NOT VERIFIED: real BFCache restoration; cold navigation control passed. '+reasons.join(', ');
  if(!process.argv.includes('--allow-cold-control'))throw Error(message);
  console.log(message);
 }
}finally{
 await browser?.close();app.close();away.close();
}
