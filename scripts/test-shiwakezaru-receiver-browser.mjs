// Node 24: node scripts/test-shiwakezaru-receiver-browser.mjs <local-shiwakezaru> chromium|webkit before|after
// Shiwakezaru #16 79e9aa8eff0ca181da6cc63e925bee62199c63a9 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Synthetic classification outcomes, real game handlers, controlled read responses, disposable SQL writes; release flag OFF.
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
  "game/index.html": baseline?'ec89c9c4f33f520746c1061f1afc8c2e78757fab354a2e1d9d45a1de571622f3':'92854b0a064bf6390889c4cffd88ae188e4a96909477066e910bcb51a36b8e7c',
  "game/common-ui.js": "83b4d6ea0a257e670d920a4689952b2509db6bc748afa7ba113742a3f192c2fc",
  "game/normal-score-ack8.js": "157871e38fcc2e75184f3c44d09624aa06355afc7feebad4aa8a5cdfa04a2a16",
  "game/play-start-handoff.js": "2350d48bc7acac7766c0c1af3ed9bccb33ae9032055ab1a895c6509bb7b71782",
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
assert.ok(process.argv[2], 'supply the local Shiwakezaru root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://sort.invalid',home=origin+'/shiwakezaru/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
// Keep the explicit configuration check; rewrite only its approved host and dummy key in the isolated page.
const config=raw.slice(raw.indexOf('function isSupabaseConfigured()'),raw.indexOf('async function submitScore()'));
assert.match(config,/SUPABASE_PUBLISHABLE_KEY\.startsWith/);
const game=raw.replace(config,'function isSupabaseConfigured(){return SUPABASE_URL==="https://sort.invalid"&&SUPABASE_PUBLISHABLE_KEY==="isolated-fake-credential-never-forward";}\n')
  .replace('      init();','      window.inspectSort=()=>({state,currentPlay,submission,finalResult,rankingStatusKey,stopGameLoop,spawnAvailableItems,active:()=>activeItems,processItem,maybeSpeedUp,submitScore,retireGame});init();').replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='shiwakezaru',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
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

  const payload={p_display_name:'Sort',p_game_slug:slug,p_score:-1485,p_client_version:'shiwakezaru-v2.10.0-common'};
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=false;
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:staged?game.replace('{ batchEnabled: false }','{ batchEnabled: true }'):game});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({shiwakezaru:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.sortReady=()=>startupJournalChecked;window.sortBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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

    localStorage.setItem('shiwakezaru_audio','{"enabled":false,"volume":0}'); window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('shiwakezaru:play-start-handoff:v1:')&&!marks.includes(k.split(':').pop()))marks.push(k.split(':').pop());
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

  async function start(name,{replay=false,hide=false}={}){
    if(!replay)await page.fill('#homeNameInput',name);
    const n=await page.evaluate(()=>marks.length);
    if(hide)await page.evaluate(()=>{
      // Synthetic visibility; elapsed time is real. Hide on the final mark only.
      const target=document.querySelector('#countdownNumber');
      const watch=new MutationObserver(()=>{
        if(['1','2','3'].includes(target.textContent))return;
        watch.disconnect();
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
        window.hiddenMark=target.textContent;
        setTimeout(()=>window.pastFinalMark=true,950);
      });
      watch.observe(target,{childList:true});
    });
    await page.click(replay?'#retryButton':'#startButton');
    assert.deepEqual(await page.evaluate(()=>[inspectSort().state.status,marks.length]),['countdown',n]);
    if(hide){
      await poll(()=>page.evaluate(()=>window.pastFinalMark),'hidden beyond GO');
      assert.deepEqual(await page.evaluate(()=>[document.hidden,inspectSort().state.status,marks.length]),
        [true,baseline?'game':'countdown',baseline?1:0]);
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:false});
        for(let i=0;i<2;i++)document.dispatchEvent(new Event('visibilitychange'));
      });
    }
    await poll(()=>page.evaluate(()=>inspectSort().state.status==='game'),'playable');
    return page.evaluate(([n,name])=>{
      const p=inspectSort();
      p.stopGameLoop();
      if(marks.length!==n+1||!marks[n]||p.currentPlay.playId!==marks[n]||p.currentPlay.name!==name||
         p.state.startedAt!==at||p.state.processed!==0)throw Error('wrong playable boundary');
      return marks[n];
    },[n,name]);
  }
  const settled=status=>poll(()=>page.evaluate(s=>inspectSort().submission.status===s&&
    inspectSort().rankingStatusKey==='rankingEmpty',status),'rank '+status);
  async function finish(correct,wrong,expected,status){
    const result=await page.evaluate(([correct,wrong])=>{
      const p=inspectSort();
      for(let i=0;i<99;i++){
        p.maybeSpeedUp();p.spawnAvailableItems();
        const item=p.active()[0],outcome=i<correct?'correct':i<correct+wrong?'wrong-box':'miss';
        p.processItem(item,outcome,null);p.processItem(item,outcome,null);
      }
      return [p.state.status,p.state.processed,inspectSort().finalResult.finalScore];
    },[correct,wrong]);
    assert.deepEqual(result,['result',99,expected]);
    await settled(status);
    await page.evaluate(()=>inspectSort().submitScore());
  }
  await open(first);
  const retired=await start('Retired',{hide:true});
  await page.click('#retireButton');
  await settled('skipped');
  await page.click('#finishButton');
  await page.waitForFunction(k=>window.sortReady?.()&&localStorage.getItem(k)!==null,shadow+retired);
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
  await page.waitForFunction(()=>window.sortReady?.());
  const waitTotal=n=>poll(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'batch count '+n);

  const neg=await start('Sort');await waitTotal(1);
  await finish(0,0,-1485,'uncertain');
  await page.click('#refreshRankingButton');await settled('uncertain');
  assert.deepEqual(of(score).map(x=>x.body),[payload]);
  const zero=await start('Sort',{replay:true});await waitTotal(2);
  await finish(50,47,0,'sent');
  await page.click('#finishButton');
  const guest=await start('');await waitTotal(3);
  await finish(99,0,990,'skipped');
  assert.deepEqual(of(score).map(x=>x.body),[payload,{...payload,p_score:0}]);
  assert.equal(new Set([retired,neg,zero,guest]).size,4);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[neg,zero,guest].sort());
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
  await page.waitForFunction(()=>window.sortReady?.()&&window.sortBatch());
  assert.equal(await page.evaluate(()=>inspectSort().state.status),'home');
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
  assert.deepEqual(await rows('select score from public.score_runs order by score'),[{score:-1485},{score:0}]);
  assert.deepEqual(await rows('select display_name,first_score,best_score,play_count from public.game_scores'),[{display_name:'Sort',first_score:-1485,best_score:0,play_count:2}]);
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
  console.log(engine+': Shiwake: legacy retire + 3 cumulative starts, signed -1485 and zero, anonymous 990, JST 3+1');
}finally{await browser?.close();await db.close()}
