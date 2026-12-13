// Node 24: node scripts/test-johba-receiver-browser.mjs <local-johba> chromium|webkit
// Johba #22 claude/eager-wozniak-1oe5zz 80e291818ecb468ecdd4584a0f9fb9336ff8250e / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Gate and simulator adapter, not the 3D UI. Synthetic clock and same race seed, real game senders, disposable SQL, release OFF.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
const pins={
  "game/index.html": "6866cb991e37c7184c5c5c09f58c1eb06ae10d533ed2409e422a517703af0fac",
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
assert.ok(process.argv[2], 'supply the local Johba root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://johba.invalid',home=origin+'/johba/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
const modules=new Map();
const off='const BATCH_MODES = Object.freeze({});';
assert.equal(files['play-start.js'].split(off).length,2);
for(const [path,source] of Object.entries(files)){
  if(!/\.m?js$/.test(path))continue;
  const js=source.replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
    .replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
  assert.doesNotMatch(js,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
  modules.set(path.startsWith('game/')?home+path.slice(5):shared+path,js);
}
// Extract only pinned code. Do not fetch the CDN, construct WebGL or serve the full game.
const lines=files['game/index.html'].split('\n');
const take=(a,b)=>lines.slice(a-1,b).join('\n');
const gameCore=[
  take(1030,1799),take(3974,3983),take(4900,4919),take(4956,5055),take(5084,5094),
  `const t=k=>k, audioCtx={state:'running'}, playGate=()=>{}, showGateFeedback=()=>{}, showFirstHintIfNeeded=()=>{}, showScreen=()=>{}, showSubmissionStatus=()=>{}, loadRanking=async()=>{};
let raceState, racePhase, pending, playerIdx=0, _gateHideTimer, timers=[];
const atDelay=ms=>{const f=timers.find(x=>x.ms===ms&&!x.cancelled);if(!f)throw Error('missing gate delay '+ms); f.cancelled=true; f.cb()};
const gateClock=(()=>{
 const setTimeout=(cb,ms)=>{const task={cb,ms};timers.push(task);return task},clearTimeout=x=>{if(x)x.cancelled=true};
 `,take(4078,4161),take(4708,4726),
 `return {fireGateSignal,handleGateTap};})();
function openGateScreen(){
  gateSignalFired=gateTapHandled=gateEarlyTap=false;timers=[];
  const {cond,field}=pending;
  lastRaceSetup={cond,field,playerIdx};
  raceState=createRaceState(field,cond,makeRng(42),playerIdx);
  racePhase='gate';
}
function resetAll(){activeRankingPlay=null;racePhase='idle';raceState=null}
function enter(name,distance){
  document.getElementById('playerName').value=name;
  beginRankingPlay();
  const rng=makeRng(17),cond=createRaceConditions(rng,{distance});pending={cond,field:generateField(rng,cond)};
  openGateScreen();
}
function signal(early){
 if(early){gateClock.handleGateTap();gateClock.handleGateTap()}
 gateClock.fireGateSignal();
 if(!early)atDelay(1200);
 if(!raceState.started||racePhase!=='gate')throw Error('premature start');
 return activeRankingPlay.id;
}
function cross(){
 atDelay(600);
 if(racePhase!=='running')throw Error('gate failed');
}
async function finish(){
 const state=raceState;
 for(let i=0;i<24000&&state.finishedCount<state.field.length;i++)stepRace(state,1/60,{accel:false,hold:false,laneDir:0,whip:false});
 if(state.finishedCount!==12)throw Error('field did not finish');
 `,take(5157,5167),
 `if(!playerResult)throw Error('rider missing');
 await submitAndLoadRanking(score);
 return {rank,score,status:activeRankingPlay.status,id:activeRankingPlay.id};
}
`,take(5363,5377),
 `globalThis.race={enter,signal,cross,finish,listRankingPlays,sendRankingPlay,get play(){return activeRankingPlay}};`
].join('\n').replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
const handoff=take(4190,4706).replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin);
const game='<meta charset="utf-8"><input id="playerName"><button id="btnRetrySame">replay</button><div id="savedResultList"></div>'+
 ['gateStatus','gateTapHint','gateSignal','hud','controls','btnSoundRace'].map(k=>'<div id="'+k+'"></div>').join('')+
 '<script type="module">'+[handoff,gameCore,take(5099,5121)].join('\n')+'</script>';
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io|jsdelivr/);
const slug='johba',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=false;
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:game});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({johba:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.johbaReady=()=>startupJournalChecked;window.johbaBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
          }
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&url===api+'get_best_score_ranking')return await r.fulfill({json:[]});
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});
      if(of(name).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const v1Time=edge-90000,v2Time=edge-10000;
  const oldDue=v1Time+60000,batchDue=v2Time+60000;
  const shadow='chameleonjp-lab:play-start-retained:v2:',queued='johba_score_receipt_v1:';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('johba:play-start-handoff:v1:'))marks.push(k.split(':').pop());
      return save.call(this,k,v);
    };
    window.fired=[];
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
    window.readAll=(store,keys=false)=>new Promise((ok,fail)=>{
      const r=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
      r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>fail(r.error);
      r.onsuccess=()=>{
        const db=r.result,o=db.transaction(store).objectStore(store),q=keys?o.getAllKeys():o.getAll();
        q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);db.close();
      };
    });
  });
  const createPage=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));return p};
  let page=await createPage();
  const poll=async(fn,value)=>{
    const until=performance.now()+12500;
    do { if(await page.evaluate(fn,value))return; await new Promise(r=>setTimeout(r,75)); } while(performance.now()<until);
    assert.fail('timed out waiting for settled IndexedDB state');
  };
  const open=t=>page.goto(home+'?t='+t);
  const signal=async(name,distance,early,replay=false)=>page.evaluate(([name,distance,early,replay])=>{
    const n=marks.length;
    if(replay)document.getElementById('btnRetrySame').click();else race.enter(name,distance);
    const id=race.signal(early);
    if(!id||marks.length!==n)throw Error('signal is not yet playable');
    race.cross();
    if(marks.length!==n+1||marks[n]!==id)throw Error('running transition lost identity');
    return id;
  },[name,distance,early,replay]);
  await open(v1Time);
  const id=await signal('',2400,false);
  assert.equal(await page.evaluate(async()=>(await race.finish()).status),'anonymous');
  await page.waitForFunction(k=>window.johbaReady?.()&&localStorage.getItem(k)!==null,shadow+id);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).time,shadow+id),v1Time);
  assert.equal(of(score).length,0);assert.equal(await total(),0);
  const tick=t=>page.evaluate(async t=>{window.at=t;await flushOld();await flushBatch()},t);
  await tick(oldDue-1);
  assert.equal(of(legacy).length,0);
  await tick(oldDue);
  await page.waitForFunction(t=>old().due>=t,oldDue+90000);
  const oldRetry=await page.evaluate(()=>old().due);
  assert.ok(oldRetry<oldDue+99000);
  assert.deepEqual(of(legacy).map(x=>x.body),[{p_play_id:id,p_game_slug:slug}]);
  assert.equal(await total(),1);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),legacy),[[legacy,oldDue]]);
  staged=true;
  await open(v2Time);
  await page.waitForFunction(()=>window.johbaReady?.());
  assert.equal(of(score).length,0);
  assert.equal(await page.evaluate(()=>old().due),oldRetry);
  const waitTotal=n=>poll(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n);
  const first=await signal('Rider',1200,true);
  await waitTotal(1);
  const result=await page.evaluate(()=>race.finish()),points=result.score;
  assert.deepEqual(result,{rank:6,score:100,status:'failed',id:first});
  const second=await signal(null,null,true,true);
  await waitTotal(2);
  const repeat=await page.evaluate(()=>race.finish());
  assert.deepEqual(repeat,{rank:result.rank,score:points,status:'sent',id:second});
  assert.equal(new Set([id,first,second]).size,3);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[first,second].sort());
  assert.equal(await total(),1,'scores are not starts');
  await tick(batchDue-1);
  assert.equal(of(batch).length,0);
  await tick(batchDue);
  await poll(async()=>(await readAll('buckets'))[0]?.attempts===1);
  const [b]=await page.evaluate(()=>readAll('buckets'));
  const due=b.due;
  assert.ok(due>=batchDue+90000&&due<batchDue+95000);
  assert.deepEqual([b.day,b.ack,b.total,b.due],[yesterday,0,2,due]);
  const packet={p_producer_id:b.producer,p_game_slug:slug,p_play_day:yesterday,p_total:2};
  assert.deepEqual(of(batch)[0].body,packet);
  await tick(oldRetry-1);
  assert.equal(of(legacy).length,1);
  await tick(oldRetry);
  await page.waitForFunction(k=>localStorage.getItem(k)===null,shadow+id);
  const old=of(legacy)[0].body;
  assert.deepEqual(of(legacy).map(x=>x.body),[old,old]);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),legacy),[[legacy,oldRetry]]);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,batchDue]]);
  staged=false;
  await page.close();
  page=await createPage();
  await open(due-1);
  await page.waitForFunction(()=>window.johbaReady?.()&&window.johbaBatch());
  const saved=()=>page.evaluate(()=>race.listRankingPlays().map(p=>[p.id,p.status]).sort());
  assert.deepEqual(await saved(),[[id,'anonymous'],[first,'failed'],[second,'sent']].sort());
  assert.equal(of(score).length,2);
  await page.locator('#savedResultList button').click();
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.status==='sent',queued+first);
  assert.deepEqual(await saved(),[[id,'anonymous'],[first,'sent'],[second,'sent']].sort());
  await tick(due-1);
  assert.equal(of(batch).length,1);
  await tick(due);
  await poll(async()=>(await readAll('buckets'))[0]?.ack===2);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,due]]);
  assert.deepEqual(of(batch).map(x=>x.body),[packet,packet]);
  assert.equal(log.length,7);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.equal(await total(),3);
  assert.equal(await range(today),1); // V1 only has the server receipt date.
  assert.equal(await range(yesterday),2);
  assert.deepEqual(await rows('select play_id from private.lab_counted_starts_v1'),[{play_id:old.p_play_id}]);
  const expected=id=>({p_submission_id:id,p_display_name:'Rider',p_game_slug:slug,p_score:points,p_client_version:'v1'});
  const scores=log.filter(x=>x.body.p_submission_id);
  assert.deepEqual(scores.map(x=>x.body),[expected(first),expected(second),expected(first)]);
  assert.deepEqual(scores.map(x=>[x.reply[0].was_duplicate,x.reply[0].result_play_count]),[[false,1],[false,2],[true,1]]);
  assert.deepEqual((await rows('select submission_id from private.common_score_receipts_v1')).map(x=>x.submission_id).sort(),[first,second].sort());
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:points},{score:points}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'Rider',best_score:points,play_count:2}]);
  await assert.rejects(receive(score,{...expected(first),p_score:points+1}),e=>e.code==='PT409');
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),3);
  assert.equal(await policy(false),true);
  console.log(engine+': Johba isolated: V1 guest 1, V2 equal races 2, scores 2, JST 2+1');
}finally{await browser?.close();await db.close()}
