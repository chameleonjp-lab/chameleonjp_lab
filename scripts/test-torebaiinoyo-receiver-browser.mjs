// Node 24: node scripts/test-torebaiinoyo-receiver-browser.mjs <local-torebaiinoyo> chromium|webkit before|after
// Torebaiinoyo #19 5370eb2b6e1154b4c15d2ffe5e924dea1743e3ce / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Controlled game timers, synthetic timeout/line taps, real game handlers, controlled read responses, disposable SQL writes; release flag OFF.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
const variant=process.argv[4];assert.ok(['before','after'].includes(variant));
const baseline=variant==='before';
const pins={
  "game/index.html": baseline?'c17914d12ce427fca5e2ad96520ef70bc1fa1412bde456b13660f015a9535dea':'006c34176689528b8fe464c87bdda73dc2491cfde2296451d5c3dafb2f2a7423',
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
assert.ok(process.argv[2], 'supply the local Torebaiinoyo root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://stick.invalid',home=origin+'/torebaiinoyo/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const game=raw.replace('      init();','      window.stick=()=>({state,els,sendScoreOnce,getStageMetricsForStick});init();')
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://twitter.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
const slug='toreba_iinoyo',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_game_slug p_play_day p_total'],
  [score,'p_display_name p_game_slug p_score p_client_version']]);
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

  const payload={p_display_name:'Stick',p_game_slug:slug,p_score:0,p_client_version:'toreba_iinoyo_v6_20260611_precision_8sticks_speed_ranking_reviewed'};
  // Control just the game's play timers and frame delivery, not fetch, IndexedDB or the start handoff.
  const timerBlock=game.slice(game.indexOf('function clamp('),game.indexOf('function readStored('));
  const motionBlock=game.slice(game.indexOf('function beginStickFall('),game.indexOf('function getEvaluation('));
  const controlled=part=>part.replaceAll('window.setTimeout(', 'testClock.schedule(')
    .replaceAll('clearTimeout(', 'testClock.cancel(').replaceAll('requestAnimationFrame(', 'testClock.frame(')
    .replaceAll('cancelAnimationFrame(', 'testClock.cancel(').replaceAll('performance.now()', 'testClock.now');
  const instrumented=game.replace(timerBlock,controlled(timerBlock)).replace(motionBlock,controlled(motionBlock));
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=false;
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:instrumented});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({toreba_iinoyo:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.stickReady=()=>startupJournalChecked;window.stickBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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
  const first=edge-90000,second=edge-10000;
  const oldDue=first+60000,batchDue=second+60000;
  const shadow='chameleonjp-lab:play-start-retained:v2:';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.marks=[];
    let id=0;
    const queue=new Map();
    window.testClock={
      now:1,
      schedule(fn,delay){queue.set(++id,{fn,delay});return id},
      frame(fn){queue.set(++id,{fn});return id},
      cancel(key){queue.delete(key)},
      peek(){
        if(queue.size!==1)throw Error('expected one callback; found '+queue.size);
        return [...queue.values()][0];
      },
      size:()=>queue.size,
      next(dt){
        const {fn,delay}=testClock.peek();
        if((delay===undefined)!==(dt!==undefined))throw Error('wrong callback type');
        queue.clear();testClock.now+=dt??delay;fn(testClock.now);
      }
    };
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('toreba_iinoyo:play-start-handoff:v1:')&&!marks.includes(k.split(':').pop()))marks.push(k.split(':').pop());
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

  const settled=cls=>poll(()=>page.evaluate(cls=>{
    const {els}=stick();
    return els.rankingList.getAttribute('aria-busy')==='false'&&els.rankingRetryButton.hidden&&
      (cls?els.submitStatus.classList.contains(cls):!els.submitStatus.matches('.good,.bad'));
  },cls),'result '+cls);
  async function start(name,action='start'){
    if(action!=='replay')await page.fill('#playerNameInput',name);
    const n=await page.evaluate(()=>marks.length);
    await page.click(action==='replay'?'#restartButton':'#startButton');
    return page.evaluate(([name,n,action,baseline])=>{
      const {state,els}=stick();
      if(state.phase!=='countdown'||state.play.name!==name)throw Error('wrong play');
      for(let i=0;i<5;i++)testClock.next();
      if(state.phase!=='between'||marks.length!==n)throw Error('count before first drop');
      els.tapArea.dispatchEvent(new Event('pointerdown'));
      if(state.judgedCount!==0)throw Error('early input');
      if(action==='abort'){
        els.retireButton.click();
        if(testClock.size()||marks.length!==n||state.lastResultMode!=='retire')throw Error('early retirement');
        return null;
      }
      if(action==='pause'){
        const hide=hidden=>{
          Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
          document.dispatchEvent(new Event('visibilitychange'));
        };
        const timer=testClock.peek();
        testClock.now+=100;hide(true);testClock.now+=3000;
        if(baseline)testClock.next();else timer.fn(); // stale callback after cancellation
        if(marks.length!==n+Number(baseline)||state.phase!==(baseline?'falling':'between'))throw Error('unexpected hidden start');
        hide(false);hide(false);
        if(!baseline&&testClock.peek().delay!==timer.delay-100)throw Error('lost remaining time');
      }
      if(action!=='pause'||!baseline)testClock.next();
      if(state.phase!=='falling'||state.activeRound!==1||!marks[n]||marks.length!==n+1||
         !state.stickConfigs[state.activeIndex].element.classList.contains('active'))throw Error('invalid first drop');
      return marks[n];
    },[name,n,action,baseline]);
  }
  async function complete(hits,cls){
    const observed=await page.evaluate(async hits=>{
      const {state,els,getStageMetricsForStick,sendScoreOnce}=stick(),n=marks.length;
      for(let i=0;i<8;i++){
        if(state.phase!=='falling'||state.activeRound!==i+1)throw Error('wrong stick');
        const {lineCenterY,targetOffset}=getStageMetricsForStick(state.activeIndex);
        const elapsed=(lineCenterY-targetOffset)/state.speedPxPerMs;
        if(!(elapsed>0))throw Error('invalid geometry');
        testClock.next(i<hits?elapsed:10000);
        for(let j=0;j<2;j++)els.tapArea.dispatchEvent(new Event('pointerdown'));
        if(state.judgedCount!==i+1||state.phase!=='judged'||marks.length!==n)throw Error('duplicate input or start');
        testClock.next();if(i<7)testClock.next();
      }
      await sendScoreOnce();
      return [state.lastResultMode,state.totalScore,state.results.filter(r=>r.timedOut).length,state.submitStarted];
    },hits);
    assert.deepEqual(observed,['clear',hits*100,8-hits,!!cls]);
    await settled(cls);
    await page.evaluate(()=>stick().sendScoreOnce());
  }
  await open(first);
  await start('Stick','abort');await settled('');
  await page.click('#finishButton');
  const retired=await start('Stick','pause');
  await page.click('#retireButton');await settled('');
  await page.click('#finishButton');
  await page.waitForFunction(k=>window.stickReady?.()&&localStorage.getItem(k)!==null,shadow+retired);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).time,shadow+retired),first);
  assert.equal(of(score).length,0);assert.equal(await total(),0);
  const tick=t=>page.evaluate(async t=>{window.at=t;await flushOld();await flushBatch()},t);
  await tick(oldDue-1);
  assert.equal(of(legacy).length,0);
  await tick(oldDue);
  await page.waitForFunction(t=>old().due>=t,oldDue+90000);
  const oldRetry=await page.evaluate(()=>old().due);
  assert.ok(oldRetry<oldDue+99000);
  assert.deepEqual(of(legacy).map(x=>x.body),[{p_play_id:retired,p_game_slug:slug}]);
  assert.equal(await total(),1);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),legacy),[[legacy,oldDue]]);
  staged=true;
  await open(second);
  await page.waitForFunction(()=>window.stickReady?.());
  const waitTotal=n=>poll(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'batch count '+n);


  const zero=await start('Stick');await waitTotal(1);
  await complete(0,'bad');
  assert.deepEqual(of(score).map(x=>x.body),[payload]);
  const full=await start('Stick','replay');await waitTotal(2);
  await complete(8,'good');
  await page.click('#finishButton');
  const guest=await start('');await waitTotal(3);
  await complete(4,'');
  assert.deepEqual(of(score).map(x=>x.body),[payload,{...payload,p_score:800}]);
  assert.equal(new Set([retired,zero,full,guest]).size,4);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[zero,full,guest].sort());
  assert.equal(await total(),1);
  await tick(batchDue-1);
  assert.equal(of(batch).length,0);
  await tick(batchDue);
  await poll(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.attempts===1),'lost start ACK');
  const [b]=await page.evaluate(()=>readAll('buckets'));
  const due=b.due;
  assert.ok(due>=batchDue+90000&&due<batchDue+95000);
  assert.deepEqual([b.day,b.ack,b.total,b.due],[yesterday,0,3,due]);
  const packet={p_producer_id:b.producer,p_game_slug:slug,p_play_day:yesterday,p_total:3};
  assert.deepEqual(of(batch)[0].body,packet);
  await tick(oldRetry-1);
  assert.equal(of(legacy).length,1);
  await tick(oldRetry);
  await page.waitForFunction(k=>localStorage.getItem(k)===null,shadow+retired);
  const old=of(legacy)[0].body;
  assert.deepEqual(of(legacy).map(x=>x.body),[old,old]);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),legacy),[[legacy,oldRetry]]);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,batchDue]]);
  staged=false;
  await open(due-1);
  await page.waitForFunction(()=>window.stickReady?.()&&window.stickBatch());
  assert.equal(await page.evaluate(()=>stick().state.phase),'home');
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[zero,full,guest].sort());
  const [restored]=await page.evaluate(()=>readAll('buckets'));
  assert.deepEqual([restored.producer,restored.day,restored.due,restored.total,restored.ack],[b.producer,yesterday,due,3,0]);
  await tick(due-1);
  assert.equal(of(batch).length,1);
  await tick(due);
  await poll(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.ack===3),'accepted prefix');
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,due]]);
  assert.deepEqual(of(batch).map(x=>x.body),[packet,packet]);
  assert.equal(log.length,6);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.equal(await total(),4);
  assert.equal(await range(today),1); // V1 has only server receipt time.
  assert.equal(await range(yesterday),3);
  assert.deepEqual(await rows('select play_id from private.lab_counted_starts_v1'),[{play_id:old.p_play_id}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select score from public.score_runs order by score'),[{score:0},{score:800}]);
  assert.deepEqual(await rows('select display_name,first_score,best_score,play_count from public.game_scores'),[{display_name:'Stick',first_score:0,best_score:800,play_count:2}]);
  // Negative control: the same wire payload has no idempotency key. Undo the deliberate second score.
  await db.exec('begin');
  try{
    await db.query('select * from public.submit_score($1,$2,$3,$4)',[payload.p_display_name,slug,payload.p_score,payload.p_client_version]);
    assert.equal(await scalar('select count(*)::int from public.score_runs'),3);
    assert.equal(await total(),4);
  }finally{await db.exec('rollback')}
  assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),4);
  assert.equal(await policy(false),true);
  console.log(engine+': Toreba: legacy retire + 3 cumulative starts, named 0 and 800, anonymous 400, JST 3+1');
}finally{await browser?.close();await db.close()}
