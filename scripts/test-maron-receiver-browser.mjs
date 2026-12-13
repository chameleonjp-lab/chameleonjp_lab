// Node 24: node scripts/test-maron-receiver-browser.mjs <local-maron_hikou> chromium|webkit before|after
// before: #24, observe the stale pointer. after: #25 b7faae57b23d0d6544235956cd4b3b74e914c75c, preserve the guest.
// Maron late-result fix based on #24 claude/optimistic-cori-5e5735 02e17f4b8ce7a48f3a9c4eeeb797003c78604a5b / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Real countdown, sender, result/score queue and SQL. Synthetic boss clearance, no 30-wave playthrough. Release OFF.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
const variant=process.argv[4];
assert.ok(variant==='before'||variant==='after','specify before (#24) or after (#25)');
const baseline=variant==='before';
const pins={
  "game/index.html": baseline?'040cdee8cf59d361d8d0635e676245b79c0d59c543f8836d1602fd2bf5414b9c':"a6be5007365e0105b9a773b925e07661c9e45fd962d9b17d3e2b3a3a437dc5ab",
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
assert.ok(process.argv[2], 'supply the local Maron root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://maron.invalid',home=origin+'/maron_hikou/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const game=files['game/index.html'].replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='maron_hikou',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({maron_hikou:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.maronReady=()=>startupJournalChecked;window.maronBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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
  const shadow='chameleonjp-lab:play-start-retained:v2:',queued='maron_hikou:score-pending:v1:';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    localStorage.setItem('maron_hikou:sound','off'); window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('maron_hikou:play-start-handoff:v1:'))marks.push(k.split(':').pop());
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
  async function start(p,name,audit=false){
    await p.fill('#player-name-input',name);
    const n=await p.evaluate(()=>marks.length);
    await p.click('#btn-start');
    assert.deepEqual(await p.evaluate(()=>[document.getElementById('screen-countdown').classList.contains('active'),marks.length]),[true,n]);
    await poll(()=>p.evaluate(()=>document.getElementById('screen-game').classList.contains('active')&&waveState.active),'wave one');
    // Suspend combat after actual Wave 1 entry. No simulated win by a player.
    return p.evaluate(([n,audit])=>{
      cancelAnimationFrame(animFrameId);
      if(gameState.wave!==1||gameState.auditMode!==audit||marks.length!==n+(audit?0:1))throw Error('unexpected wave start');
      if(!audit&&gameState.play&&gameState.play.id!==marks[n])throw Error('start/score identity mismatch');
      return marks[n]??null;
    },[n,audit]);
  }
  await page.goto(home+'?audit_seed=fixed&t='+first);
  assert.equal(await start(page,'Audit',true),null);
  await page.evaluate(()=>endGame(false));
  assert.equal(await page.evaluate(()=>gameState.submitStatus),'excluded');
  await poll(()=>page.evaluate(()=>rankingReadState==='empty'),'audit ranking');
  await page.click('#btn-home');
  await open(first);
  const retired=await start(page,'Retire');
  await page.click('#btn-retire');
  await page.click('#btn-retire-ok');
  assert.equal(await page.evaluate(()=>gameState.submitStatus),'excluded');
  await poll(()=>page.evaluate(()=>rankingReadState==='empty'),'retired ranking');
  await page.click('#btn-home');
  await page.waitForFunction(k=>window.maronReady?.()&&localStorage.getItem(k)!==null,shadow+retired);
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
  await page.waitForFunction(()=>window.maronReady?.());
  const guestTab=await ctx.newPage();
  guestTab.on('pageerror',e=>errors.push(String(e)));
  await guestTab.goto(home+'?t='+second);
  await guestTab.waitForFunction(()=>window.maronReady?.());
  const id=await start(page,'Rider');
  const waitTotal=n=>poll(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'batch count '+n);
  await waitTotal(1);
  await page.evaluate(()=>{
    startWave(30);waveState.queue.length=0;enemies.length=0;
    addScore(9999999);checkWaveClear();
    if(gameState.finalized||gameState.isCleared)throw Error('premature boss clear');
    waveState.bossSpawned=true;checkWaveClear();
  });
  await poll(()=>page.evaluate(()=>gameState.submitStatus==='failed'&&rankingReadState==='empty'),'lost score ACK');
  const payload={p_submission_id:id,p_display_name:'Rider',p_game_slug:slug,p_score:319999999,p_client_version:'2026-10-31-common-v1'};
  assert.deepEqual(of(score).map(x=>x.body),[payload]);
  assert.equal(await total(),1);
  const guest=await start(guestTab,'');
  await waitTotal(2);
  assert.equal(new Set([id,guest,retired]).size,3);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[id,guest].sort());
  const snapshot=await guestTab.evaluate(()=>{
    endGame(false);return localStorage.getItem(RESULT_KEY);
  });
  assert.equal(JSON.parse(snapshot).submitStatus,'guest');
  await poll(()=>page.evaluate(s=>localStorage.getItem(RESULT_KEY)===s,snapshot),'guest pointer');
  await poll(()=>guestTab.evaluate(()=>rankingReadState==='empty'),'guest ranking');
  await tick(batchDue-1);
  assert.equal(of(batch).length,0);
  await tick(batchDue);
  await poll(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.attempts===1),'lost start ACK');
  await guestTab.close();
  assert.equal(guestTab.isClosed(),true);
  await page.evaluate(async()=>{window.dispatchEvent(new Event('online'));await scoreQueue.drain()});
  assert.deepEqual(of(score).map(x=>x.body),[payload,payload]);
  assert.deepEqual(of(score).map(x=>x.reply[0].was_duplicate),[false,true]);
  assert.deepEqual(await page.evaluate(k=>[gameState.submitStatus,JSON.parse(localStorage.getItem(k)).state],queued+id),['submitted','submitted']);
  const afterAck=await page.evaluate(()=>localStorage.getItem(RESULT_KEY));
  if(baseline){
    const overwritten=JSON.parse(afterAck);
    assert.deepEqual([overwritten.play?.id,overwritten.submitStatus,overwritten.wave,overwritten.isCleared,overwritten.score],
      [id,'submitted',30,true,9999999],'negative control must reproduce the specific #24 overwrite');
  }else assert.equal(afterAck,snapshot,'late ACK replaced guest result');
  const [b]=await page.evaluate(()=>readAll('buckets'));
  const due=b.due;
  assert.ok(due>=batchDue+90000&&due<batchDue+95000);
  assert.deepEqual([b.day,b.ack,b.total,b.due],[yesterday,0,2,due]);
  const packet={p_producer_id:b.producer,p_game_slug:slug,p_play_day:yesterday,p_total:2};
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
  await page.waitForFunction(()=>window.maronReady?.()&&window.maronBatch());
  assert.deepEqual(await page.evaluate(()=>[gameState.submitStatus,gameState.play?.id??null,gameState.wave]),
    baseline?['submitted',id,30]:['guest',null,1]);
  await tick(due-1);
  assert.equal(of(batch).length,1);
  await tick(due);
  await poll(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.ack===2),'accepted prefix');
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,due]]);
  assert.deepEqual(of(batch).map(x=>x.body),[packet,packet]);
  assert.equal(log.length,6);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.equal(await total(),3);
  assert.equal(await range(today),1); // V1 has only server receipt time.
  assert.equal(await range(yesterday),2);
  assert.deepEqual(await rows('select play_id from private.lab_counted_starts_v1'),[{play_id:old.p_play_id}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[{submission_id:id}]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:payload.p_score}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'Rider',best_score:payload.p_score,play_count:1}]);
  await assert.rejects(receive(score,{...payload,p_score:payload.p_score+1}),e=>e.code==='PT409');
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),3);
  assert.equal(await policy(false),true);
  console.log(engine+' '+variant+(baseline?' (expected stale #24 result)':' (guest preserved)')+': Maron isolated: old retired 1, staged guest + named, scores 1, JST 2+1');
}finally{await browser?.close();await db.close()}
