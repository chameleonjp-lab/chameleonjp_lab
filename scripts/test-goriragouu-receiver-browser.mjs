// Node 24: node scripts/test-goriragouu-receiver-browser.mjs <local-goriragouu> chromium|webkit
// Goriragouu main d4e1fdb8bb0917d82d1981685c92bb30cfdcb5c2 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Direct adapter calls in lieu of starting a game. Release flag OFF. Local disposable DB only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
const pins={
  "game/src/game.js": "5a9a2e8794eb2ea9e2266db31408eddb42ea29a3d249703db1805a841c2ff28a",
  "game/src/score-queue.js": "f9227dd70f9558de5bfd53d1ea35072c27fff97e11de2ededbff5d64a903be3f",
  "game/src/play-start-handoff.js": "0aab87a3bf7865e96b78d462e7c337298ef38958cd3458381a3ea5cfaf7067b2",
  "game/src/play-start-backup.js": "bfd0862b64657fb4c29cf4dd36af501ffdba5ab449157aec7da11f7da434fc36",
  "game/src/play-start-recovery.js": "56d054f94d125146b8880934dd7fbcc814dbeca3698e8f426405c612e3ed6233",
  "play-start.js": "09e071c3a4531414871286fc531e19e44263128d77d72ac1582c86e7a90f0eba",
  "play-start-backup.mjs": "68da1e20c8876856b939cdb010b097002be8e647f634bd0e343516c4392f3ef5",
  "play-start-batch.mjs": "fb9cfe96b46fdad6306b242e5701f0a28442cde437065783c5e64b5edf76d4aa",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "scripts/fixtures/common-score-receipt.sql": "f0cfcde61998026bb5e304d8414b34b5165ac52f9189eed7db3663b4bbcf891c",
  "docs/chameleonjp-lab/sql/common-score-receipt-v1.sql": "c315fbeb7f10ade05737cdd69f0b9d90dd59c2bf8552f0992365e02d1cbcb949",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095"
};
assert.ok(process.argv[2], 'supply the local Goriragouu root');
async function waitForCommitted(check, reason) {
  // Evaluate and await a fresh IndexedDB read on each poll; a pending promise
  // is not evidence of a persisted transaction.
  // The shared journal pump wakes every 5 seconds. Allow two ticks plus
  // browser scheduling overhead, without advancing the in-game fake clock.
  const deadline=Date.now()+12500;
  do { if(await check())return; await sleep(25); } while(Date.now()<deadline);
  throw Error('Durable browser state did not settle: '+reason);
}
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}


const origin='https://gorilla.invalid',home=origin+'/goriragouu/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
const modules=new Map();
const off='const BATCH_MODES = Object.freeze({});';
assert.equal(files['play-start.js'].split(off).length,2);
for(const [path,source] of Object.entries(files)){
  if(!/\.m?js$/.test(path)||path==='game/src/game.js')continue;
  const js=source.replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
    .replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
  assert.doesNotMatch(js,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
  modules.set(path.startsWith('game/')?home+path.slice(5):shared+path,js);
}
// Use the real gate, replay and submission methods without WebGL, UI or SDK transport.
const game=files['game/src/game.js'];
const method=name=>game.match(new RegExp('^  (?:async )?'+name+'\\([^]*?\\n  }','m'))[0];
const uiStub=`const noop=()=>{},el={classList:{add:noop,remove:noop}},ui=new Proxy({},{get:()=>el});
  const setText=noop,t=noop,SeededRandom=class {};
  class Session {
    setLabNavigationLocked(){} setRankingStatus(){} prepareResultRanking(){} loadResultRanking(){}
    resetGameState(){this.gameElapsed=0;this.bananaCount=0;} showScreen(){} showToast(){}
    ${method('startNewGame')}
    ${method('updateCountdown')}
    ${method('submitGameScore')}
  }
  class Ranking {
    async request(name,payload){
      const r=await fetch('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(payload)});
      if(!r.ok)throw Error('offline');return r.json();
    }
    ${method('submit')}
  }
  ${game.match(/^const CLIENT_VERSION = .+;$/m)[0]}
  window.createSession=(startHandoff,scoreQueue,displayName)=>Object.assign(new Session(),{
    startHandoff,scoreQueue,displayName,sound:{countdown:noop},bananaField:{},scoreSubmissionRunId:0
  });
  window.ranking=new Ranking();`;
modules.set(home+'session.js',uiStub);
const slug='goriragouu',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_game_slug p_play_day p_total'],
  [score,'p_submission_id p_display_name p_game_slug p_score p_client_version']]);
const db=await PGlite.create();
const rows=async(q,v)=>(await db.query(q,v)).rows;
const scalar=async(q,v)=>Object.values((await rows(q,v))[0])[0];
async function receive(name,body){
 const keys=calls.get(name).split(' ');
 assert.deepEqual(Object.keys(body).sort(),[...keys].sort());
 const args=keys.map((k,i)=>k+' => $'+(i+1)).join(',');
 return db.transaction(async tx=>{
  await tx.exec('set local role anon');
  const {rows}=await tx.query('select * from public.'+name+'('+args+')',keys.map(k=>body[k]));
  return name===score?rows:Object.values(rows[0])[0];
 });
}
let browser;
try{
  const sql=name=>files['docs/chameleonjp-lab/sql/'+name];
  // Reuse only the empty shared-ranking schema, not any Mojisu receiver.
  for(const f of ['lab-batch-foundation','mojisu-start-batch'])await db.exec(files['scripts/fixtures/'+f+'.sql'].replace('drop table private.game_play_sessions;',''));
  const fixture=files['scripts/fixtures/common-score-receipt.sql'];
  const pos=fixture.indexOf('CREATE OR REPLACE FUNCTION public.submit_score_unverified');
  assert.ok(pos>0);
  await db.exec(fixture.slice(pos));
  for(const p of ['common-score-receipt-v1.sql','lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
    '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])await db.exec(sql(p));
  const [{today,yesterday}]=await rows("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) a");
  const edge=Date.parse(today+'T00:00:00+09:00');
  await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','desc')",[slug]);
  await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
  const policy=on=>scalar('select private.set_lab_play_batch_v1($1,$2)',[slug,on]);
  assert.equal(await policy(true),true);
  await db.query('update private.lab_play_batch_modes_v1 set first_play_day=$1::date',[yesterday]);
  const total=()=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const range=day=>scalar(`select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2`,[day,slug]);
  assert.equal(await total(),0);
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=true;
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(url===home)return await r.fulfill({contentType:'text/html',body:'<!doctype html><title>isolated</title>'});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({goriragouu:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.ready=()=>!!batchInstance&&startupJournalChecked;';
          }
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});
      if(of(name).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const page=await ctx.newPage();
  const boot=async(p,t,previous=false)=>p.evaluate(async({t,previous})=>{
    window.at=t;Date.now=()=>window.at;Math.random=()=>0;
    window.fired=[];window.warnings=[];
    for(const type of ['goriragouu-count-warning','lab-play-count-warning'])window.addEventListener(type,e=>warnings.push(e.detail.code));
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
    await import(location.origin+'/goriragouu/src/score-queue.js');
    await import(location.origin+'/goriragouu/session.js');
    const {createPlayStartHandoff}=await import(location.origin+'/goriragouu/src/play-start-handoff.js');
    // Simulate only the previous module interface. Its UUID actually reaches the V1 receiver.
    const load=async()=>({PLAY_START_LEGACY_UUID:1,recordPlayStart:async(slug,{id})=>{
      const r=await fetch('/rest/v1/rpc/lab_record_play_start_v1',{method:'POST',
        body:JSON.stringify({p_game_slug:slug,p_play_id:id})});
      if(!r.ok)throw Error('legacy ACK lost');
    }});
    window.handoff=createPlayStartHandoff(window,previous?{load}:{});
    window.scores=CommonScoreQueue.createScoreQueue({gameSlug:'goriragouu',storage:localStorage,send:x=>ranking.submit(x)});
    window.s=createSession(handoff,scores,'');
    window.readAll=(store,keys=false)=>new Promise((ok,fail)=>{
      const r=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
      r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>fail(r.error);
      r.onsuccess=()=>{
        const db=r.result,o=db.transaction(store).objectStore(store),q=keys?o.getAllKeys():o.getAll();
        q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);db.close();
      };
    });
  },{t,previous});
  const check=p=>p.on('pageerror',e=>errors.push(String(e)));
  check(page);
  const pre='goriragouu:play-start-handoff:v1:',shadow='chameleonjp-lab:play-start-retained:v2:';
  await page.goto(home);await boot(page,edge-15000,true);
  await page.evaluate(()=>{s.startNewGame();s.updateCountdown(2);s.updateCountdown(0.9)});
  assert.equal(await page.evaluate(()=>s.mode),'countdown');
  assert.deepEqual(log,[]);
  const lost=page.waitForResponse(api+legacy);
  await page.evaluate(async()=>{s.updateCountdown(0.2);await handoff.flush()});
  assert.equal((await lost).status(),503);
  const old=of(legacy)[0].body;
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),pre+old.p_play_id),
    {startedAt:edge-15000,legacyAttempted:true});
  const offline=()=>page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{value:false})});
  await offline();await page.reload();await boot(page,edge-6000);
  await page.waitForFunction(k=>localStorage.getItem(k)!==null,shadow+old.p_play_id);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),pre+old.p_play_id),null);
  assert.equal(await total(),1);
  const named=await page.evaluate(async()=>{
    s.displayName='Gori';s.startNewGame();s.updateCountdown(3);
    const id=s.scorePlay.id;
    s.mode='countdown';s.countdownRemaining=1.5;s.updateCountdown(1.5);
    window.at+=5000;s.gameElapsed=5;s.lastCleared=false;
    await s.submitGameScore(500,s.scoreSubmissionRunId);
    await s.submitGameScore(500,s.scoreSubmissionRunId);
    s.displayName='';s.startNewGame();s.updateCountdown(3);
    await s.submitGameScore(0,s.scoreSubmissionRunId);
    await handoff.flush();return id;
  });
  try {
    await waitForCommitted(()=>page.evaluate(async()=>window.ready?.()&&localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'
    &&!Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))
    &&(await readAll('buckets'))[0]?.total===2),'two starts have been committed');
  } catch(e) {
    const diag=await page.evaluate(async()=>({
      clock:at, online:navigator.onLine, ready:window.ready?.(), warnings,
      gameMode:s.mode, pending:s.pendingPlayStart,
      journalKinds:Object.keys(localStorage).filter(k=>/play-start/.test(k)).map(k=>k.replace(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/ig,'<uuid>')),
      buckets:(await readAll('buckets')).map(({day,total,attempts})=>({day,total,attempts})),
      starts:(await readAll('starts',true)).length, calls:fired
    }));
    throw Error(e.message+': '+JSON.stringify(diag));
  }
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('goriragouu:play-start-handoff:v1:'))),false);
  const getIdentitySnapshot=async p=>p.evaluate(()=>new Promise((ok,fail)=>{
    const request=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
    request.onupgradeneeded=()=>request.transaction.abort();request.onerror=()=>fail(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction(['starts','buckets'],'readonly'),starts=tx.objectStore('starts');
      const keys=starts.getAllKeys(), count=starts.count(), buckets=tx.objectStore('buckets').getAll();
      tx.oncomplete=()=>{db.close();ok({keys:keys.result,count:count.result,buckets:buckets.result});};
      tx.onabort=()=>{db.close();fail(tx.error);};
    };
  }));
  const snapshot=await getIdentitySnapshot(page),ids=snapshot.keys;
  assert.equal(snapshot.count,2,JSON.stringify({
    keys:ids.length,namedPresent:ids.includes(named),legacyIncluded:ids.includes(old.p_play_id),
    buckets:snapshot.buckets.map(({slug,mode,day,total})=>({slug,mode,day,total}))
  }));
  assert.equal(ids.length,2);assert.ok(ids.includes(named)&&!ids.includes(old.p_play_id));
  const payload=of(score)[0].body;
  assert.deepEqual(payload,{p_submission_id:named,p_game_slug:slug,p_display_name:'Gori',p_score:500,p_client_version:'goriragouu_v20260729_01'});
  assert.deepEqual(await page.evaluate(()=>scores.list().map(x=>x.id)),[named]);
  assert.equal(await total(),1,'a named score must not become a second start');
  const first=edge+54000;
  await page.evaluate(async t=>{window.at=t;await flushBatch()},first-1);
  assert.deepEqual(log.map(x=>x.name),[legacy,score]);
  const resend=page.waitForResponse(api+legacy);
  await page.evaluate(async t=>{window.at=t;window.dispatchEvent(new Event('online'));await flushBatch()},first);
  await resend;
  await waitForCommitted(()=>page.evaluate(async k=>!localStorage.getItem(k)&&(await readAll('buckets'))[0]?.attempts===1,shadow+old.p_play_id),'V1 ack and V2 retry state');
  const [b]=await page.evaluate(()=>readAll('buckets'));
  const due=first+90000;
  assert.deepEqual([b.day,b.ack,b.total,b.due],[yesterday,0,2,due]);
  const packet=of(batch)[0].body;
  assert.deepEqual(packet,{p_producer_id:b.producer,p_game_slug:slug,p_play_day:yesterday,p_total:2});
  assert.deepEqual(of(legacy).map(x=>x.body),[old,old]);
  assert.equal(await total(),3);
  // Turn candidate enrollment back off. Both tabs must rediscover the shared pending bucket.
  staged=false;await offline();await page.reload();
  const tab=await ctx.newPage();check(tab);await tab.goto(home);
  const tabs=[page,tab];
  await Promise.all(tabs.map(async p=>{
    await boot(p,due-1);await p.waitForFunction(()=>window.ready?.());
    await p.evaluate(()=>flushBatch());
    assert.deepEqual(await p.evaluate(()=>fired),[]);
  }));
  await page.evaluate(()=>scores.drain());
  assert.deepEqual(await page.evaluate(()=>scores.list()),[]);
  assert.deepEqual(of(score).map(e=>e.reply[0].was_duplicate),[false,true]);
  assert.deepEqual(of(score)[1].body,payload);
  await Promise.all(tabs.map(p=>p.evaluate(async t=>{window.at=t;await flushBatch()},due)));
  await waitForCommitted(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.ack===2),'latest cumulative acknowledgement');
  const events=(await Promise.all(tabs.map(p=>p.evaluate(()=>fired)))).flat();
  assert.deepEqual(events.filter(([name])=>name===batch),[[batch,due]]);
  assert.deepEqual(of(batch).map(e=>e.body),[packet,packet]);
  assert.equal(log.length,6);
  await ctx.close();assert.deepEqual(errors,[]);
  assert.equal(await total(),3);
  assert.equal(await range(today),1); // V1 has only server receipt time.
  assert.equal(await range(yesterday),2);
  assert.deepEqual(await rows('select play_id from private.lab_counted_starts_v1'),[{play_id:old.p_play_id}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[{submission_id:payload.p_submission_id}]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:500}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'Gori',best_score:500,play_count:1}]);
  await assert.rejects(receive(score,{...payload,p_score:501}),e=>e.code==='PT409');
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),3);
  assert.equal(await policy(false),true);
  console.log(engine+': Gorilla isolated: old UUID 1, staged named+guest 2, scores 1, JST 2+1');
}finally{await browser?.close();await db.close()}
