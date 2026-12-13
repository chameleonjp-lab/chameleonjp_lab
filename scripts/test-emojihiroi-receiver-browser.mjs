// Node 24: node scripts/test-emojihiroi-receiver-browser.mjs <local-emojihiroi> chromium|webkit before|after
// before #19 main 9769b8432244d42732c50c3a837bc0abeb38e3b1, after: result guard / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Real countdown, sender, result/score queue and SQL. Programmatic 64 correct cells; no user speed claim. Release OFF.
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
assert.ok(variant==='before'||variant==='after','specify before (#19) or after (result guard)');
const baseline=variant==='before';
const pins={
  "game/index.html": baseline?'3be9f56eb17643a55f556b3d99c53bf0683f6209975e23785b2d4086f02eb84e':"89183e04db61f831abe12b50489c41461dc0e3af243da024583a35a80e28c9b9",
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
assert.ok(process.argv[2], 'supply the local Emoji root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}




const origin='https://emoji.invalid',home=origin+'/emojihiroi/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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

const slug='emojihiroi',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
  await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','asc')",[slug]);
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
  let staged=true;
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:game});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({emojihiroi:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.emojiReady=()=>startupJournalChecked;window.emojiBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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
  const first=edge-10000,batchDue=first+60000;
  const shadow='chameleonjp-lab:play-start-retained:v2:',queued='emojihiroi:score-pending:v1:';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    window.elapsedMs=1000;
    Object.defineProperty(performance,'now',{value:()=>elapsedMs});

    localStorage.setItem('emojihiroi:sound','off'); window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('emojihiroi:play-start-handoff:v1:'))marks.push(k.split(':').pop());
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
  async function start(p,name){
    await p.fill('#player-name',name);
    const n=await p.evaluate(()=>marks.length);
    await p.click('#start-button');
    assert.deepEqual(await p.evaluate(()=>[isCountingDown,isPlaying,marks.length]),[true,false,n]);
    await poll(()=>p.evaluate(()=>isPlaying),'countdown');
    return p.evaluate(n=>{
      if(board.length!==64||targetOrder.length!==8||marks.length!==n+1)throw Error('unexpected start');
      if(activePlay&&activePlay.id!==marks[n])throw Error('start/score identity mismatch');
      return marks[n];
    },n);
  }
  async function clear(p){
    await p.evaluate(()=>{
      elapsedMs+=2500;
      for(let i=0;i<64;i++){
        const target=document.querySelector('#target-emoji').textContent;
        const next=[...document.querySelectorAll('#board .cell')].find(b=>b.textContent===target);
        if(!next||!isPlaying)throw Error('premature termination: '+i);
        next.dispatchEvent(new Event(window.PointerEvent?'pointerup':'touchend',{bubbles:true,cancelable:true}));
      }
      if(isPlaying||targetIndex!==8||board.some(b=>!b.cleared)||lastResult.scoreForRanking!==250)
        throw Error('all eight sets must clear');
    });
    await poll(()=>p.evaluate(()=>rankingDisplayState==='loaded'),'ranking read');
  }
  const tick=t=>page.evaluate(async t=>{window.at=t;await flushOld();await flushBatch()},t);
  await open(first);
  await page.click('#start-button');
  assert.deepEqual(await page.evaluate(()=>{
    window.dispatchEvent(new Event('pagehide'));
    return [isCountingDown,isPlaying,marks.length];
  }),[false,false,0]);
  const guestTab=await ctx.newPage();
  guestTab.on('pageerror',e=>errors.push(String(e)));
  await guestTab.goto(home+'?t='+first);
  const id=await start(page,'Rider');
  const waitTotal=n=>poll(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'batch count '+n);
  await waitTotal(1);
  await clear(page);
  await poll(()=>page.evaluate(()=>lastResult.submissionState==='failed'),'lost score ACK');
  const payload={p_submission_id:id,p_display_name:'Rider',p_game_slug:slug,p_score:250,p_client_version:'emojihiroi-common-20261031'};
  assert.deepEqual(of(score).map(x=>x.body),[payload]);
  const guest=await start(guestTab,'');
  await waitTotal(2);
  assert.notEqual(id,guest);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[id,guest].sort());
  await clear(guestTab);
  const snapshot=await guestTab.evaluate(()=>localStorage.getItem(RESULT_KEY));
  assert.equal(JSON.parse(snapshot).submissionState,'guest');
  await poll(()=>page.evaluate(s=>localStorage.getItem(RESULT_KEY)===s,snapshot),'guest pointer');
  assert.equal(await total(),0);
  await tick(batchDue-1);
  assert.equal(of(batch).length,0);
  await tick(batchDue);
  await poll(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.attempts===1),'lost start ACK');
  await guestTab.close();
  assert.equal(guestTab.isClosed(),true);
  await page.click('#submission-retry');
  await poll(()=>page.evaluate(()=>lastResult.submissionState==='submitted'&&rankingDisplayState==='loaded'),'submitted');
  assert.deepEqual(of(score).map(x=>x.body),[payload,payload]);
  assert.deepEqual(of(score).map(x=>x.reply[0].was_duplicate),[false,true]);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).state,queued+id),'submitted');
  const afterAck=await page.evaluate(()=>localStorage.getItem(RESULT_KEY));
  if(baseline){
    const overwritten=JSON.parse(afterAck);
    assert.deepEqual([overwritten.play?.id,overwritten.submissionState,overwritten.playerName,overwritten.scoreForRanking],
      [id,'submitted','Rider',250],'must reproduce #19 stale pointer');
  }else assert.equal(afterAck,snapshot,'late ACK replaced guest result');
  const [b]=await page.evaluate(()=>readAll('buckets'));
  const due=b.due;
  assert.ok(due>=batchDue+90000&&due<batchDue+95000);
  assert.deepEqual([b.day,b.ack,b.total],[yesterday,0,2]);
  const packet={p_producer_id:b.producer,p_game_slug:slug,p_play_day:yesterday,p_total:2};
  assert.deepEqual(of(batch)[0].body,packet);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,batchDue]]);
  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.emojiReady?.()&&window.emojiBatch()&&rankingDisplayState==='loaded'),'restored');
  assert.deepEqual(await page.evaluate(()=>[lastResult.submissionState,lastResult.play?.id??null]),
    baseline?['submitted',id]:['guest',null]);
  await tick(due-1);
  assert.equal(of(batch).length,1);
  await tick(due);
  await poll(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.ack===2),'accepted prefix');
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,due]]);
  assert.deepEqual(of(batch).map(x=>x.body),[packet,packet]);
  assert.equal(await total(),2);
  await page.click('#retry-button');
  const retired=await start(page,'Retired');
  assert.equal(new Set([id,guest,retired]).size,3);
  await page.click('#retire-button');
  await poll(()=>page.evaluate(()=>lastResult?.submissionState==='retired'&&rankingDisplayState==='loaded'),'retire');
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow+retired),'V1 stored');
  const oldDue=due+60000,old={p_play_id:retired,p_game_slug:slug};
  await tick(oldDue-1);
  assert.equal(of(legacy).length,0);
  await tick(oldDue);
  await poll(()=>page.evaluate(t=>old().due>=t,oldDue+90000),'V1 cooldown');
  const oldRetry=await page.evaluate(()=>old().due);
  assert.ok(oldRetry<oldDue+99000);
  await tick(oldRetry-1);
  assert.equal(of(legacy).length,1);
  await tick(oldRetry);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow+retired),'V1 accepted');
  assert.deepEqual(of(legacy).map(x=>x.body),[old,old]);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),legacy),[[legacy,oldDue],[legacy,oldRetry]]);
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
  console.log(engine+': Emoji isolated: V1 retired 1, staged guest + named, scores 1, JST 2+1');
}finally{await browser?.close();await db.close()}
