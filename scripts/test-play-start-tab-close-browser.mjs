import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const mobile=process.argv.includes('--webkit');
import {PGlite} from '@electric-sql/pglite';

const read = p => readFile(new URL(p,import.meta.url),'utf8');
const module = await read('../play-start-batch.mjs');
const db = await PGlite.create();
const mode = 'fixture_lost_reply';
const firstId = 'ab120000-4321-4abc-8abc-012345678901';
const secondId = 'ab120000-4321-4abc-8abc-012345678902';
let status, replayStatus, finishReplay, clock, server, browser;
const wire=[];
const path='/test-rpc';
const accepted=new Promise(resolve=>{status=resolve;});
const replayAccepted=new Promise(resolve=>{replayStatus=resolve;});
const until=(signal,label)=>Promise.race([signal,new Promise((_,reject)=>{
  const t=setTimeout(()=>reject(Error(label)),5000);t.unref();
})]);
try {
  await db.exec(await read('./fixtures/lab-batch-foundation.sql'));
  for(const file of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])await db.exec(await read('../docs/chameleonjp-lab/sql/'+file));
  await db.query("insert into public.games values ($1,true)",[mode]);
  assert.equal((await db.query("select private.enable_lab_counted_starts_v1($1) as ok",[mode])).rows[0].ok,true);
  assert.equal((await db.query("select private.set_lab_play_batch_v1($1,true) as ok",[mode])).rows[0].ok,true);
  clock=Number((await db.query("select extract(epoch from ((now() at time zone 'Asia/Tokyo')::date::timestamp at time zone 'Asia/Tokyo'))*1000+43200000 as t")).rows[0].t);
  const html=`<script type=module>import * as m from '/batch.mjs';
  Object.assign(window,{m,queue:m.createIndexedPlayOutbox({indexedDB,uuid:()=>crypto.randomUUID()})});</script>`;
  server=http.createServer((req,res)=>{
    if(req.url==='/batch.mjs')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(module);
    if(req.url!==path)return res.writeHead(200,{'Content-Type':'text/html'}).end(html);
    if(req.method!=='POST')return res.writeHead(405).end();
    let input='';
    req.setEncoding('utf8');
    req.on('data',v=>{input+=v;});
    req.on('end',async()=>{
      try {
        const p=JSON.parse(input);
        const result=(await db.query("select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as r",[p.p_producer_id,p.p_game_slug,p.p_play_day,p.p_total])).rows[0].r;
        wire.push({p,result});
        if(wire.length===1){status();return;} // DB committed, no reply delivered.
        const reply=()=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
        if(wire.length===2){finishReplay=reply;replayStatus();return;}
        reply();
      }catch{res.writeHead(500).end();}
    });
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await (mobile?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
  const context=await browser.newContext({serviceWorkers:'block',...(mobile?{viewport:{width:402,height:700},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{})});
  await context.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const open = async ()=>{const p=await context.newPage();await p.goto(base);await p.waitForFunction(()=>window.queue);return p;};
  const a=await open();
  const append = (p,id) => p.evaluate(([id,mode,clock])=>queue.append(mode,id,clock),[id,mode,clock]);
  const claim = (p,t,owner) => p.evaluate(([t,owner])=>queue.claim(t,owner,true),[t,owner]);
  assert.equal(await append(a,firstId),true);
  const first=await claim(a,clock,'closing-tab');
  await a.evaluate(([first,path])=>{void m.sendCumulativePlay({fetch:window.fetch.bind(window),endpoint:path,publishableKey:'isolated-fixture'},first).catch(()=>{});},[first,path]);
  await until(accepted,'no committed local RPC from closing tab');
  const credited=async ()=>Number((await db.query('select coalesce(sum(play_count),0) as n from private.lab_play_batch_days_v1 where game_slug=$1',[mode])).rows[0].n);
  assert.equal(await credited(),1);
  assert.equal(wire[0].result.accepted_total,1);
  await a.close();
  const b=await open();
  if(mobile)await b.setViewportSize({width:700,height:402});
  assert.equal(await append(b,firstId),false);
  assert.equal(await claim(b,clock+1000,'too-early'),null,'closing does not erase the lease');
  const retry=await claim(b,clock+120000,'reopened-tab');
  assert.equal(retry.producer,first.producer);
  assert.equal(retry.total,1);
  const send = (p,row,t) => p.evaluate(async ([r,t,p])=>{
    const outcome=await m.sendCumulativePlay({fetch:window.fetch.bind(window),endpoint:p,publishableKey:'isolated-fixture'},r);
    await queue.settle(r,t,outcome,()=>0.5);
    return outcome;
  },[row,t,path]);
  const inFlight=send(b,retry,clock+120050);
  void inFlight.catch(()=>{}); // Propagate below, not as an unhandled error during cleanup.
  await until(replayAccepted,'no committed retry from reopened tab');
  assert.equal(await append(b,secondId),true); // While the retry response is still held.
  finishReplay();
  assert.equal((await inFlight).acceptedTotal,1);
  assert.equal(await credited(),1);
  const tail=await claim(b,clock+240000,'tail');
  assert.equal((await send(b,tail,clock+240050)).acceptedTotal,2);
  assert.equal(await credited(),2);
  assert.deepEqual(wire.map(w=>w.p.p_total),[1,1,2]);
  assert.equal(await claim(b,clock+360000,'idle'),null);
  console.log('PASS browser close after committed RPC, before response: cumulative sends 1,1,2 -> DB 2; same producer, no later retry.');
} finally {
  await browser?.close();
  if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
  await db.close();
}
