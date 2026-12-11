import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tokyoPlayDay, nextRetryAt } from '../play-start-batch.mjs';

const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserName = process.argv.includes('--webkit') ? 'webkit' : 'chromium';

const source = await readFile(new URL('../play-start-batch.mjs', import.meta.url));
const html = `<meta charset=utf-8><script type=module>
import * as m from "/play-start-batch.mjs";
Object.assign(window,{m});
</script>`;
const replayed = [];
const server = http.createServer((request,response) => {
  if (request.url === '/deadline-retry') {
    let body='';
    request.setEncoding('utf8');
    request.on('data',part=>body+=part);
    request.on('end',()=>{
      const record=JSON.parse(body);
      replayed.push(record);
      // Pretend the first POST was accepted but its reply was lost.
      if(replayed.length===1) return;
      response.writeHead(200,{'Content-Type':'application/json'})
        .end(JSON.stringify({status:'accepted',accepted_total:record.p_total}));
    });
    return;
  }
  if (request.url === '/stall-headers') return;
  if (request.url === '/stall-body') {
    response.writeHead(200,{'Content-Type':'application/json'}).write('{');
    return;
  }
  if (request.url === '/play-start-batch.mjs') {
    response.writeHead(200,{'Content-Type':'text/javascript'}).end(source);
  } else response.writeHead(200,{'Content-Type':'text/html'}).end(html);
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await (browserName === 'webkit' ? webkit : chromium).launch(browserName === 'webkit'
  ? {} : {...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),args:['--no-sandbox']});
const now = Date.parse('2026-12-07T14:59:45.000Z');
assert.equal(tokyoPlayDay(now), '2026-12-07');
assert.equal(tokyoPlayDay(now + 20_000), '2026-12-08');
assert.deepEqual([0,0.5,1].map(r=>nextRetryAt(1000,1,60,()=>r)),[61_000,63_500,66_000]);
assert.equal(new Set(Array.from({length:16},(_,i)=>nextRetryAt(1000,1,60,()=>i/15))).size,16,
  'same server floor must not synchronize different client samples');
assert.equal(nextRetryAt(1000,1,2,()=>0.5),31_000);
assert.equal(nextRetryAt(1000,1,3600,()=>1),3_601_000);
const context = await browser.newContext({serviceWorkers:'block'});
await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort('blockedbyclient'));
let a,b;
async function page(){const p=await context.newPage();await p.goto(base);await p.waitForFunction(()=>window.m);return p;}
const setup = p => p.evaluate(() => {
  window.uuid = () => crypto.randomUUID();
  window.queue = m.createIndexedPlayOutbox({indexedDB,uuid});
});
const append = (p,id,time=now) => p.evaluate(([id,time])=>queue.append('liquid_reversi',id,time),[id,time]);
const claim = (p,t,owner,early=false) => p.evaluate(([t,owner,early])=>queue.claim(t,owner,early),[t,owner,early]);
const settle = (p,row,t,outcome) => p.evaluate(([row,t,outcome])=>queue.settle(row,t,outcome,()=>0.5),[row,t,outcome]);
try {
  [a,b]=await Promise.all([page(),page()]);
  await Promise.all([setup(a),setup(b)]);
  // Read a regular IndexedDB snapshot before the bucket is due, then hold
  // the response as pagehide and visibilitychange arrive in the same tab.
  const closeRace = await a.evaluate(async now=>{
    const start=m.createIndexedPlayOutbox({indexedDB,uuid,dbName:'close-while-read'});
    await start.append('liquid_reversi','close-overlap',now);
    const claims=[],posted=[];
    let announce,unblock;
    const started=new Promise(resolve=>{announce=resolve;});
    const hold=new Promise(resolve=>{unblock=resolve;});
    const store={...start,async claim(current, owner, early){
      claims.push(early);
      const row=await start.claim(current,owner,early);
      if(claims.length===1){announce();await hold;}
      return row;
    }};
    const sender=m.createPlayBatchSender({store,uuid,now:()=>now+1000,
      send:async row=>{posted.push([row.total,row.day]);return {status:'accepted',acceptedTotal:row.total};}});
    const normal=sender.flush();
    await started;
    const hide=sender.flush(true), visibility=sender.flush(true);
    unblock();
    await Promise.all([normal,hide,visibility]);
    await sender.flush(true);
    return {claims,posted};
  },now);
  assert.deepEqual(closeRace.claims,[false,true,true],'overlapping close signals coalesce; manual second close keeps existing pacing');
  assert.deepEqual(closeRace.posted,[[1,'2026-12-07']],'exactly the original pending total and JST day are sent');

  const spaced = await a.evaluate(async now=>{
    const waitFrom=now+60_000;
    const make=i=>m.createIndexedPlayOutbox({indexedDB,uuid,dbName:'independent-retry-sample-'+i});
    const scenarios=[];
    for (const [i,sample] of [0,1].entries()) {
      const store=make(i);
      await store.append('liquid_reversi','sample-start',now);
      const first=await store.claim(waitFrom,uuid(),false);
      await store.settle(first,waitFrom,{status:'retry',retryAfterSeconds:60},()=>sample);
      // New outbox object / lease reads the already selected time from disk.
      const reopened=make(i);
      const before=await reopened.claim(waitFrom+59_999,uuid(),true);
      const atFloor=await reopened.claim(waitFrom+60_000,uuid(),true);
      const atEnd=atFloor??await reopened.claim(waitFrom+65_000,uuid(),true);
      scenarios.push([before===null,atFloor!==null,atEnd?.producer===first.producer,atEnd?.total]);
    }
    return scenarios;
  },now);
  assert.deepEqual(spaced,[[true,true,true,1],[true,false,true,1]],
    'independent clients persist distinct waits and preserve the original backlog');
  const progressStreak = await a.evaluate(async now=>{
    const outbox=m.createIndexedPlayOutbox({indexedDB,uuid,dbName:'partial-progress-cooldown'});
    for(let i=0;i<120;i++) await outbox.append('liquid_reversi','backlog-'+i,now);
    let at=now+60_000;
    const claim=(when,early=false)=>outbox.claim(when,uuid(),early);
    const settle=(row,ack,seconds)=>outbox.settle(row,at,
      {status:'accepted',acceptedTotal:ack,retryAfterSeconds:seconds},()=>0.5);
    const watermark=[];
    for(const ack of [30,60,90]) {
      const row=await claim(at);
      if (!row) return {watermark,missing:'positive progress exceeded the server floor plus spread'};
      watermark.push(row.ack);
      await settle(row,ack,60);
      if (await claim(at+59_999,true)) return {watermark,missing:'close bypassed pacing'};
      at+=62_500;
    }
    const firstStall=await claim(at);
    if (!firstStall) return {watermark,missing:'third partial did not keep cadence'};
    watermark.push(firstStall.ack);
    await settle(firstStall,90,60); at+=62_500;
    const secondStall=await claim(at);
    if (!secondStall) return {watermark,missing:'first no-progress response delayed unexpectedly'};
    await settle(secondStall,90,60);
    if (await claim(at+60_000,true)) return {watermark,missing:'repeated stall failed to back off'};
    at+=120_000;
    const final=await claim(at);
    if (!final) return {watermark,missing:'backed-off receipt did not resume'};
    await settle(final,120,0);
    return {watermark,tailAccepted:!(await claim(at+300_000))};
  },now);
  assert.deepEqual(progressStreak,{watermark:[0,30,60,90],tailAccepted:true},
    'positive partial acknowledgements keep bounded pacing while repeated stalls back off');

  const first = await Promise.all([append(a,'same-match'),append(b,'same-match'),append(a,'solo-2')]);
  assert.equal(first.filter(Boolean).length,2,'cross-tab same start increments once');
  assert.equal(await a.evaluate(now=>queue.append('another-mode','same-match',now),now),false,'same global start cannot count again through a mode alias');
  assert.equal(await claim(a,now+59_999,'a'),null,'not sent before regular 60s');
  const both = await Promise.all([claim(a,now+60_000,'sender-a'),claim(b,now+60_000,'sender-b')]);
  assert.equal(both.filter(Boolean).length,1,'one claim per stream while leased');
  const firstSend = both.find(Boolean);
  assert.equal(firstSend.total,2);
  // New play in another tab while sender uses previous stable snapshot.
  assert.equal(await append(b,'during-upload',now+5_000),true);
  await settle(a,firstSend,now+60_010,{status:'accepted',acceptedTotal:2});
  assert.equal(await claim(a,now+60_010,'no-repeat'),null);
  assert.equal(await claim(b,now+60_050,'close-flush',true),null,'close cannot bypass the accepted send interval');
  const pending = await claim(b,now+120_010,'after-cooldown',true);
  assert.equal(pending.total,3);
  assert.equal(pending.ack,2);
  await settle(a,pending,now+120_100,{status:'retry',retryAfterSeconds:61});
  assert.equal(await claim(b,now+150_000,'too-early',true),null,'closing again does not bypass backoff');

  // Reloaded tab inherits producer and unconfirmed cumulative state.
  await b.close();b=await page();await setup(b);
  const retryAt=nextRetryAt(now+120_100,1,61,()=>0.5);
  assert.equal(await claim(b,retryAt-1,'pre-jitter-bound',true),null);
  const retry = await claim(b,retryAt,'new-tab');
  assert.equal(retry.producer,firstSend.producer);
  assert.equal(retry.total,3);
  assert.equal(retry.ack,2);
  // An old transport completes after this lease expires. It cannot settle a newer lease.
  const retry2 = await claim(a,retryAt+20_001,'next-owner');
  assert.equal(retry2.total,3);
  await settle(b,retry,retryAt+20_002,{status:'invalid',reason:'invalid_input'});
  await settle(a,retry2,retryAt+20_003,{status:'accepted',acceptedTotal:3});
  assert.equal(await claim(b,now+230_000,'no-repeat',true),null);

  const one = await append(b,'same-match',now+20_000);
  assert.equal(one,false,'same existing start crossing JST midnight is not recounted');
  assert.equal(await append(b,'next-day',now+20_000),true);
  const day2=await claim(a,retryAt+80_003,'day2-owner');
  assert.equal(day2.day,'2026-12-08');
  assert.equal(day2.total,1);
  await settle(a,day2,retryAt+80_004,{status:'retry',retryAfterSeconds:61});
  await b.close();b=await page();await setup(b);
  const old = await claim(b,now+365*86400000,'long-offline');
  assert.equal(old.key, day2.key, 'no expiry or capacity trimming of unsent records');
  const isolatedModes = await a.evaluate(async (time) => {
    await queue.append('liquid_reversi','cpu-distinct',time,'cpu');
    await queue.append('liquid_reversi','local-distinct',time,'local_2p');
    const cpu=await queue.claim(time+60_000,'cpu-test',false);
    const local=await queue.claim(time+60_000,'local-test',false);
    return [cpu,local].map(({mode,producer,slug,total})=>({mode,producer,slug,total}));
  },now+510_000);
  assert.deepEqual(isolatedModes.map(x=>x.mode).sort(),['cpu','local_2p']);
  assert.notEqual(isolatedModes[0].producer,isolatedModes[1].producer);
  assert.ok(isolatedModes.every(x=>x.slug==='liquid_reversi'&&x.total===1));
  const crossDay = (p,id,t,mode='default') => p.evaluate(([id,t,mode])=>queue.append('midnight_fixture',id,t,mode),[id,t,mode]);
  assert.equal(await crossDay(a,'midnight-before',now),true);
  const beforeMidnight=await claim(a,now,'midnight-initial',true);
  assert.equal(beforeMidnight.day,'2026-12-07');
  await settle(a,beforeMidnight,now,{status:'accepted',acceptedTotal:1});
  assert.equal(await crossDay(b,'midnight-after',now+20_000),true);
  assert.equal(await claim(b,now+20_001,'midnight-close',true),null,'same mode cooldown survives the JST date change');
  assert.equal(await crossDay(b,'midnight-other',now+20_001,'independent'),true);
  const modeOther=await claim(b,now+20_002,'midnight-other-sender',true);
  assert.equal(modeOther.mode,'independent');
  await settle(b,modeOther,now+20_002,{status:'accepted',acceptedTotal:1});
  const afterMidnight=await claim(a,now+60_000,'midnight-next',true);
  assert.equal(afterMidnight.day,'2026-12-08');
  assert.equal(afterMidnight.producer,beforeMidnight.producer);
  await settle(a,afterMidnight,now+60_001,{status:'accepted',acceptedTotal:1});
  const stalled = (p,id,t) => p.evaluate(([id,t])=>queue.append('retry_fixture',id,t),[id,t]);
  assert.equal(await stalled(a,'retry-before-midnight',now),true);
  const backoff=await claim(a,now,'retry-initial',true);
  assert.equal(backoff.day,'2026-12-07');
  await settle(a,backoff,now,{status:'retry',retryAfterSeconds:123});
  assert.equal(await stalled(b,'retry-after-midnight',now+20_000),true);
  await b.close();b=await page();await setup(b);
  assert.equal(await claim(b,now+122_999,'reopen-retry',true),null,'reopening on another day cannot bypass server backoff');
  const midnightRetry=nextRetryAt(now,1,123,()=>0.5);
  assert.equal(await claim(b,midnightRetry-1,'reopen-before-spread',true),null);
  const next=await claim(b,midnightRetry,'retry-at-boundary',true);
  assert.equal(next.day,'2026-12-08');
  assert.equal(next.producer,backoff.producer);
  await settle(b,next,midnightRetry+1,{status:'accepted',acceptedTotal:1});
  const retained=await claim(b,midnightRetry+60_001,'older-day-retained',true);
  assert.equal(retained.key,backoff.key);
  assert.equal(retained.total,1);
  await settle(b,retained,midnightRetry+60_002,{status:'accepted',acceptedTotal:1});
  const diagnosis = await a.evaluate(async () => {
    const reqs=[];
    const mock = (status, body, retryAfter) => async (_url,options) => {
      reqs.push({body:JSON.parse(options.body),keepalive:options.keepalive,redirect:options.redirect});
      return new Response(JSON.stringify(body),{status,headers:retryAfter?{'Retry-After':retryAfter}:{}});
    };
    const row={producer:uuid(),slug:'liquid_reversi',day:'2026-12-07',total:22};
    const tx=mock=>m.sendCumulativePlay({fetch:mock,endpoint:'/never-network',publishableKey:'mock'},row);
    return {
      results:await Promise.all([tx(mock(200,{status:'accepted',accepted_total:18})),tx(mock(200,{status:'disabled'})),
        tx(mock(429,{},'123')),tx(mock(400,{status:'invalid',reason:'invalid_input'})),
        tx(mock(200,{status:'invalid',reason:'invalid_input'}))]),reqs
    };
  });
  assert.deepEqual(diagnosis.results,[
    {status:'accepted',acceptedTotal:18,retryAfterSeconds:0},{status:'retry',retryAfterSeconds:300},
    {status:'retry',retryAfterSeconds:123},{status:'retry',retryAfterSeconds:0},{status:'invalid',reason:'invalid_input'}
  ]);
  assert.ok(diagnosis.reqs.every(r=>r.keepalive&&r.redirect==='error'&&r.body.p_total===22));
  const deadline = await a.evaluate(async at => {
    const nativeTimeout=AbortSignal.timeout, nativeTimer=window.setTimeout;
    AbortSignal.timeout=undefined;
    const budgets=[];
    window.setTimeout=(callback,ms,...args)=>{
      if(ms===8000){budgets.push(ms); ms=150;}
      return nativeTimer(callback,ms,...args);
    };
    try {
      const send=endpoint=>m.sendCumulativePlay({fetch:(url,options)=>{
        if (!options.signal) throw new Error('missing fallback signal');
        return window.fetch(url,options);
      },endpoint,publishableKey:'mock'},{producer:uuid(),slug:'fixture',day:'2026-12-07',total:1});
      const errors=await Promise.all(['/stall-headers','/stall-body'].map(path=>send(path)
        .then(()=> 'unexpected success',error=>error.name+':'+(error.name==='AbortError'?'deadline':error.message))));
      const store=m.createIndexedPlayOutbox({indexedDB,uuid,dbName:'timeout-replay'});
      await store.append('fixture','timeout-preserved-id',at);
      const sender=m.createPlayBatchSender({store,uuid,now:()=>at+60_000,random:()=>0.5,
        send:row=>m.sendCumulativePlay({fetch:window.fetch.bind(window),endpoint:'/deadline-retry',publishableKey:'mock'},row)});
      await sender.flush();
      return {errors,budgets};
    } finally {
      AbortSignal.timeout=nativeTimeout;window.setTimeout=nativeTimer;
    }
  },now);
  assert.deepEqual(deadline,{errors:['AbortError:deadline','AbortError:deadline'],budgets:[8000,8000,8000]});
  assert.equal(replayed.length,1,'first request arrived; only its response was lost');
  await a.close(); a=await page(); await setup(a);
  const replayTiming = await a.evaluate(async at=>{
    const uuid=()=>crypto.randomUUID();
    const store=m.createIndexedPlayOutbox({indexedDB,uuid,dbName:'timeout-replay'});
    let simulatedNow=at+119_999, sends=0;
    const sender=m.createPlayBatchSender({store,uuid,now:()=>simulatedNow,
      send:row=>{
        sends++;
        return m.sendCumulativePlay({fetch:window.fetch.bind(window),endpoint:'/deadline-retry',publishableKey:'mock'},row);
      }});
    await sender.flush(true);
    const before=sends;
    simulatedNow++;
    await sender.flush();
    const atDeadline=sends;
    simulatedNow+=60_000;
    await sender.flush(true);
    return [before,atDeadline,sends];
  },now);
  assert.deepEqual(replayTiming,[0,1,1],'reopened page respects backoff and stops after acknowledgement');
  assert.equal(replayed.length,2,'backoff allowed one retry, then accepted total stopped further posts');
  assert.deepEqual(replayed[1],replayed[0],'fresh page reuses the original producer, cumulative total and JST day');
  console.log(`${browserName}: fallback deadline cancelled stalled HTTP response headers and body; reopen replayed the same wire record after backoff.`);
  console.log(`${browserName}: duplicate tabs, cumulative snapshots, JST boundaries, network backoff, reload, lease race, valid long-offline backlog and mock RPC all pass; no external traffic.`);
} finally {await context.close();await browser.close();await new Promise(resolve=>server.close(resolve));}

// Run the server-confirmation regression with the same isolated browser environment.
await import('./test-play-start-confirmation-browser.mjs');
