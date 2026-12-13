// Node 24: node scripts/test-songen-receiver-browser.mjs <songen> chromium|webkit before|after
// Songen #26 958391bd9694f7eb71981d1c99b517fca674eeb9 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: #27 b0b847b634d12d9b263fa8a6293a06bd9d52e3a3
// Countdown timer manually advanced, fixed loss time; UI retire and replay.
// In-memory staging only; no live traffic. The leaderboard read is a stub.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
assert.ok(['before','after'].includes(process.argv[4]));
const after=process.argv[4]==='after';
const pins={
  "game/js/messages.js":"b120f27de26216ea95d8c548b0530b4c8681ee863fedaca5a2ede84e470f934b",
  "game/js/i18n.js":"315c2596ab9d19292fbe467a54dd1fc8c16b52e81db2db6a700def4adea0332a",
  "game/js/audio.js":"ea1fdb536d5b82ba5d34ca3ef6ad6562f9b88d9076cb71822b31ef323fa2996a",
  "game/js/participation.js":"a0f3191068b0ac1da3afacf134e27d7e1d324eb9e99585c8d497ec03763a2dca",
  "game/index.html":after?'95433e183adb72a8c398bb898ea51ca54bad9072f2af374be33328e05f54e4c4':'ef68a823708093e1f4c91237446a29ebc7e78f3cd86a6a3de5f3e8023e7ebe06',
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
assert.ok(process.argv[2], 'supply the local Songen root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://puzzle.invalid',home=origin+'/songen_wo_kakeyouka/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
const modules=new Map();
const off='const BATCH_MODES = Object.freeze({});';
assert.equal(files['play-start.js'].split(off).length,2);
for(const [path,source] of Object.entries(files)){
  if(!/\.m?js$/.test(path))continue;
  const js=source.replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
    .replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
  assert.doesNotMatch(js,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
  modules.set(path.startsWith('game/')?home+path.slice(5):shared+path,js);
}
const raw=files['game/index.html'];
// Substitute only the endpoint check and placeholders, never a production host.
const hostCheck="/^https:\\/\\/[^\\s/]+\\.supabase\\.co\\/?$/.test(SUPABASE_URL)";
assert.equal(raw.split(hostCheck).length,2);
const game=raw.replace(hostCheck,'(SUPABASE_URL === "'+origin+'")')
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-puzzle-only');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='songen_wo_kakeyouka',slugs=[slug];
const legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
  for(const slug of slugs){
    await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','desc')",[slug]);
    await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
    assert.equal(await scalar('select private.set_lab_play_batch_v1($1,true)',[slug]),true);
  }
  await db.query('update private.lab_play_batch_modes_v1 set first_play_day=$1::date',[yesterday]);
  const counts=async(day)=>Promise.all(slugs.map(slug=>day?
    scalar(`select coalesce((select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2),0)`,[day,slug]):
    scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug])));
  assert.deepEqual(await counts(),[0]);
  const payload={p_game_slug:slug,p_display_name:'A',p_client_version:'songen_test_online_roadmap_1_5_v20260615'};
  const priorTotal=after?1:2, laterTotal=3-priorTotal;
  const marker='function beginCountdown() {';
  assert.equal(game.split(marker).length,2);
  // Keep the actual nested rAF actor setup; expose only the 720 ms countdown ticks.
  const instrumented=game.replace(marker,marker+`
    const setInterval=(fn,ms)=>{
      if(ms!==720)throw Error('countdown changed');
      window.manualTick=fn;
      return -1;
    };
    const clearInterval=()=>{};
  `);
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=true;
  const reads=[];
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:instrumented});
        if(file===home+'assets/social-card.png')return await r.fulfill({contentType:'image/png',
          body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR7kAAAAASUVORK5CYII=','base64')});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({songen_wo_kakeyouka:["default"]});');
            js+='\n(window.clients??=[]).push({ready:()=>startupJournalChecked&&!!batchInstance,run:async()=>{await drainLegacy(false);await batchInstance?.flush()}});';
          }
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&url===api+'get_best_score_ranking'){reads.push(req.postDataJSON());return await r.fulfill({json:[]})}
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});


      if((name===score||name===batch)&&of(name).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const first=edge-15000,next=edge+2000,firstDue=first+60000;
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^songen_wo_kakeyouka:play-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
        marks.push({key:k,id:k.split(':').pop(),...JSON.parse(v)});
      return save.call(this,k,v);
    };
    window.fired=[];
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
    window.readAll=(store,keys=false)=>new Promise((ok,fail)=>{
      const r=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
      let cancelledCreation=false;
      r.onupgradeneeded=()=>{cancelledCreation=true;r.transaction.abort()};
      r.onerror=()=>cancelledCreation&&r.error?.name==='AbortError'?ok([]):fail(r.error);
      r.onsuccess=()=>{
        const db=r.result,o=db.transaction(store).objectStore(store),q=keys?o.getAllKeys():o.getAll();
        q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);db.close();
      };
    });
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  const open=t=>page.goto(home+'?t='+t);
  async function poll(check,label){
    const until=Date.now()+12500;
    while(Date.now()<until){
      let timer;
      try{
        const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('hung '+label)),Math.max(1,until-Date.now()))});
        if(await Promise.race([check(),stop]))return;
      }finally{clearTimeout(timer)}
      await new Promise(r=>setTimeout(r,20));
    }
    throw Error('timeout waiting for '+label+'; '+errors.join(','));
  }
  const tick=t=>page.evaluate(async t=>{window.at=t;await Promise.all(clients.map(c=>c.run()))},t);
  const attempts=name=>page.evaluate(n=>fired.filter(([k])=>k===n).map(([,t])=>t),name);

  const ids=[],buckets=()=>page.evaluate(()=>readAll('buckets'));
  async function begin(name,time,retry=false,hide=false){
    const before=await page.evaluate(({name,time,retry})=>{
      window.at=time;
      const count=marks.length;
      if(retry)document.getElementById('retryBtn').click();
      else{
        document.getElementById('playerNameInput').value=name;
        document.getElementById('homeCpuBtn').click();
        document.getElementById('setupStartBtn').click();
      }
      if(marks.length!==count)throw Error('premature count');
      return count;
    },{name,time,retry});
    await poll(()=>page.evaluate(()=>state.countdown),'actual actors ready');
    const [id,mark]=await page.evaluate(({before,hide,next,after})=>{
      for(let i=0;i<3;i++)manualTick();
      if(state.running||marks.length!==before)throw Error('premature start');
      if(hide){
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        manualTick();
        if(state.running!==!after||marks.length!==before+(after?0:1))throw Error('hidden boundary');
        window.at=next;
        delete document.hidden;
      }
      manualTick();manualTick();
      if(!state.running||state.replayMode||state.battleMode!=='cpu'||marks.length!==before+1)throw Error('not playable');
      if(activePlay.eligible)finishBattle('loss',5);
      return [activePlay.id,marks[before]];
    },{before,hide,next,after});
    assert.deepEqual(mark,{id,key:slug+':play-start-handoff:v1:'+id,startedAt:hide&&after?next:time,legacyAttempted:false});
    ids.push(id);
    if(staged)await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===ids.length,'staged '+ids.length);
    return id;
  }
  async function finish(id,named=false){
    const result=await page.evaluate(named=>{
      if(!named)document.getElementById('retireBtn').click();
      return [lastResult.receipt.id,lastResult.receipt.eligible,lastResult.outcome];
    },named);
    assert.deepEqual(result,[id,named,named?'loss':'retire']);
    await page.click('#outcomeResultBtn',{timeout:8000});
    await poll(()=>page.evaluate(()=>document.getElementById('resultScreen').classList.contains('active')),'result');
  }
  await open(first);
  assert.equal(await page.locator('#homeLocal2pBtn,#homeOnlineBtn').count(),0);
  const id=await begin('A',first);
  await finish(id,true);
  await poll(()=>page.evaluate(id=>SongenParticipation.read(localStorage)[id]?.status==='failed',id),'lost score ACK');
  const request={...payload,p_submission_id:id,p_score:-50};
  assert.deepEqual(of(score).map(e=>e.body),[request]);
  await page.click('#resultLabBtn');
  await finish(await begin('',edge-500,false,true));
  await finish(await begin('',next+1000,true));
  assert.equal(new Set(ids).size,3);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
  assert.equal(of(batch).length,0);
  const saved=await buckets();
  const prior=saved.find(r=>r.day===yesterday),later=saved.find(r=>r.day===today);
  assert.equal(saved.length,2);
  assert.deepEqual([prior.total,prior.mode,prior.due],[priorTotal,'default',firstDue]);
  assert.deepEqual([later.total,later.producer,later.due],[laterTotal,prior.producer,next+(after?0:1000)+60000]);
  const packet=r=>({p_producer_id:r.producer,p_game_slug:r.slug,p_play_day:r.day,p_total:r.total});
  await tick(firstDue-1);assert.deepEqual(await attempts(batch),[]);
  await tick(firstDue);
  const lookup=async key=>(await buckets()).find(r=>r.key===key);
  await poll(async()=>(await lookup(prior.key)).attempts===1,'lost ACK');
  const failed=await lookup(prior.key),due=failed.due;
  assert.equal(failed.ack,0);assert.ok(due>=firstDue+90000&&due<firstDue+95000);
  assert.deepEqual(await attempts(batch),[firstDue]);
  assert.deepEqual(await counts(),[priorTotal]);

  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.clients?.some(c=>c.ready())),'pending client after OFF');
  await tick(due-1);assert.deepEqual(await attempts(batch),[]);
  await tick(due);
  // At the shared cooldown deadline today's original due sorts before the delayed retry.
  await poll(async()=>(await lookup(later.key)).ack===laterTotal,'today accepted');
  assert.equal((await lookup(failed.key)).ack,0);
  assert.deepEqual(await counts(),[3]);
  await tick(due+59999);assert.deepEqual(await attempts(batch),[due]);
  await tick(due+60000);
  await poll(async()=>(await lookup(failed.key)).ack===priorTotal,'confirmed replay');
  assert.deepEqual(await attempts(batch),[due,due+60000]);
  assert.deepEqual(of(batch).map(e=>e.body),[packet(prior),packet(later),packet(prior)]);
  const v1=await begin('',due+60000);
  await finish(v1);
  await page.evaluate(()=>{
    const b=document.getElementById('submissionRetryBtn');
    if(b.hidden)throw Error('pending record not offered');
    b.click();b.click();
  });
  await poll(()=>page.evaluate(id=>SongenParticipation.read(localStorage)[id]?.status==='sent',id),'named retry');
  assert.deepEqual(of(score).map(e=>e.reply[0].was_duplicate),[false,true]);
  assert.equal(new Set(ids).size,4);
  assert.ok(reads.length>0);for(const read of reads)assert.deepEqual(read,{p_game_slug:slug,p_limit:30});
  const shadow='chameleonjp-lab:play-start-retained:v2:'+v1;
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow),'V1 pending');
  await tick(due+119999);assert.deepEqual(await attempts(legacy),[]);
  await tick(due+120000);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow),'V1 accepted');
  assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:v1,p_game_slug:slug}]);
  assert.deepEqual(await attempts(legacy),[due+120000]);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice(0,-1).sort());
  assert.deepEqual(of(score).map(e=>e.body),[request,request]);
  assert.equal(of(batch).length,3);
  // Debug replay of a named CPU result: before #27 it could create a real score without a start.
  const n=await page.evaluate(()=>{
    window.__songenDebug.replayInputLog([],{...lastSettings,playerName:'A'});
    return marks.length;
  });
  await poll(()=>page.evaluate(()=>state.countdown),'debug actors ready');
  const replayId=await page.evaluate(()=>{
    for(let i=0;i<4;i++)manualTick();
    if(!state.replayMode||!state.running)throw Error('not a replay');
    finishBattle('loss',5);
    return activePlay.id;
  });
  assert.ok(replayId&&!ids.includes(replayId));
  await page.click('#outcomeResultBtn',{timeout:8000});
  if(!after)await poll(()=>page.evaluate(id=>SongenParticipation.read(localStorage)[id]?.status==='sent',replayId),'old replay score');
  assert.equal(await page.evaluate(()=>marks.length),n);
  assert.deepEqual(await page.evaluate(()=>Object.keys(SongenParticipation.read(localStorage)).sort()),(after?[id]:[id,replayId]).sort());
  assert.deepEqual(of(score).map(e=>e.body),after?[request,request]:[request,request,{...request,p_submission_id:replayId}]);
  assert.equal(of(legacy).length,1);assert.equal(of(batch).length,3);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.deepEqual(await counts(yesterday),[priorTotal]);
  assert.deepEqual(await counts(today),[laterTotal+1]);
  assert.deepEqual(await counts(),[4]);
  assert.deepEqual(await rows('select play_id,game_slug from private.lab_counted_starts_v1'),[{play_id:v1,game_slug:slug}]);
  const submitted=after?[request.p_submission_id]:[request.p_submission_id,replayId];
  assert.deepEqual((await rows('select submission_id from private.common_score_receipts_v1')).map(r=>r.submission_id).sort(),submitted.sort());
  assert.deepEqual(await rows('select game_slug,display_name,first_score,best_score,play_count from public.game_scores'),
    [{game_slug:slug,display_name:'A',first_score:request.p_score,best_score:request.p_score,play_count:submitted.length}]);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),submitted.length);
  console.log('Songen',after?'hidden GO excluded':'early hidden start reproduced',priorTotal,laterTotal+1,'JST counts; named submissions',submitted.length);
}finally{await browser?.close();await db.close()}
