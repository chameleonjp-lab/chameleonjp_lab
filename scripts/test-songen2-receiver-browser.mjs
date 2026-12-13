// Node 24: node scripts/test-songen2-receiver-browser.mjs <local-songen2> chromium|webkit
// Songen2 main a8ff22040f2481c5b4be6c1a2311e206359b9a39 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Local UI: actual countdown and retirement; scripted battle wins, no combat simulation claim. Release flag OFF. Local disposable DB only.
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
  "game/index.html": "e374f80d4c960f978fa2378037ac02c412577abd59d278562207a2e380a9ace3",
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
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095",
  "game/audio.js": "0d3545dc647da87c5a6cd8de6b3bb475bb10dee85f7d34826af3c9b3be7dbe6b",
  "game/common.js": "0383da6950c1033b5c68912a2c3d075ebc621959469380b85c3f5bbfcbb453c4",
  "game/i18n.js": "ac789e8d41653eb73a2f04388399beb31af242123131afe3df03696cfcce1cc8",
  "game/languages.js": "129fde668e3163652e66a873cc1a4eb7b37e2a892fa74e222f094377c1f65908"
};
assert.ok(process.argv[2], 'supply the local Songen2 root');
async function waitForCommitted(check, reason) {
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



const origin='https://songen2.invalid',home=origin+'/songen_wo_kakeyouka2/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
// Replace only the network destination and the corresponding host allowlist suffix in a private copy.
const suffix=String.raw`\.supabase\.co`;
assert.equal(files['game/index.html'].split(suffix).length,2);
const game=files['game/index.html'].replace(suffix,String.raw`\.invalid`).replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='songen_wo_kakeyouka2',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
  let staged=false;
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:game});
        if(file===home+'assets/social-card.png')return await r.fulfill({status:204}); // thumbnail not under test
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({songen_wo_kakeyouka2:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.s2Ready=()=>startupJournalChecked;window.s2Batch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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
  const oldDue=first+60000,oldRetry=oldDue+90000,batchDue=second+60000;
  const shadow='chameleonjp-lab:play-start-retained:v2:',queued='songen_wo_kakeyouka2_receipts_v2';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    Math.random=()=>0;
    window.confirm=()=>true;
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
  const go=async()=>{
    await page.click('#setupStartBtn');
    await page.waitForFunction(()=>state.countdown);
    const {id,recorded,running}=await page.evaluate(()=>({id:runState.receipt.id,recorded:runState.playStartRecorded,running:state.running}));
    assert.deepEqual([recorded,running],[false,false]);
    assert.equal(await page.evaluate(id=>Object.keys(localStorage).some(k=>k.endsWith(id)),id),false);
    await page.waitForFunction(()=>state.running&&!state.ended);
    assert.deepEqual(await page.evaluate(()=>[runState.receipt.id,runState.playStartRecorded,runState.battleNo]),[id,true,1]);
    return id;
  };
  const retire=async()=>{
    await page.click('#retireBtn');
    await page.click('#outcomeResultBtn');
    await page.locator('#resultScreen.active').waitFor();
    return page.evaluate(()=>({receipt:runState.result.receipt,finalOutcome:runState.result.finalOutcome,totalScore:runState.result.totalScore}));
  };
  const queuedState=(id,status)=>page.waitForFunction(({queued,id,status})=>
    !isFlushingScores&&JSON.parse(localStorage.getItem(queued)||'[]').some(x=>x.id===id&&x.status===status),{queued,id,status});
  await open(first);
  await page.fill('#playerNameInput','Chame');
  await page.click('#homeStartBtn');
  assert.deepEqual(log,[]);
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('play-start'))),[]);
  const id=await go();
  await page.waitForFunction(k=>window.s2Ready?.()&&localStorage.getItem(k)!==null,shadow+id);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).time,shadow+id),first);
  const result=await retire();
  assert.equal(result.receipt.id,id);
  assert.equal(result.finalOutcome,'retire');
  await queuedState(id,'pending');
  assert.equal(await total(),0,'a score arriving first must not own a second count');
  const payload={p_submission_id:id,p_display_name:'Chame',p_game_slug:slug,p_score:result.totalScore,p_client_version:'songen_wo_kakeyouka2_v1_20260626_01_pending_score_retry'};
  assert.deepEqual(of(score).map(x=>x.body),[payload]);
  const tick=t=>page.evaluate(async t=>{window.at=t;await flushOld();await flushBatch()},t);
  await tick(oldDue-1);
  assert.equal(of(legacy).length,0);
  await tick(oldDue);
  await page.waitForFunction(t=>old().due===t,oldRetry);
  assert.deepEqual(of(legacy).map(x=>x.body),[{p_play_id:id,p_game_slug:slug}]);
  assert.equal(await total(),1);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),legacy),[[legacy,oldDue]]);
  staged=true;
  await open(second);

  await queuedState(id,'sent');
  await page.waitForFunction(()=>window.s2Ready?.());
  assert.deepEqual(of(score).map(x=>x.body),[payload,payload]);
  assert.deepEqual(of(score).map(x=>x.reply[0].was_duplicate),[false,true]);
  assert.equal(await page.evaluate(()=>old().due),oldRetry);
  await page.fill('#playerNameInput','');
  await page.click('#homeStartBtn');
  const waitTotal=n=>waitForCommitted(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'original-day bucket total '+n);
  const guest=await go();
  await waitTotal(1);
  // Only the win condition is simulated. Countdown, result, reward and next battle use the released code.
  for(let battle=1;battle<=5;battle++){
    await page.waitForFunction(n=>state.running&&runState.battleNo===n,battle);
    assert.deepEqual(await page.evaluate(()=>[runState.receipt.id,runState.rewardScoreTotal]),[guest,1000*(battle-1)]);
    await page.evaluate(()=>{window.at+=1000;finishBattle('win',1)});
    await page.click('#outcomeResultBtn');
    if(battle<5)await page.click('#rewardChoices button.primary');
  }
  await page.locator('#resultScreen.active').waitFor();
  assert.deepEqual(await page.evaluate(()=>[runState.result.wins,runState.result.finalOutcome,runState.result.receipt.eligible]),[5,'complete',false]);
  await page.click('#retryBtn');
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[guest]);
  const again=await go();
  // The result button debounces for 250ms. The fake wall clock was still
  // frozen at the fifth outcome even after the replay countdown completed.
  // Advance after recording the start, preserving the original JST bucket.
  await page.evaluate(()=>{window.at+=251});
  assert.equal((await retire()).receipt.id,again);
  await waitTotal(2);
  const ids=await page.evaluate(()=>readAll('starts',true));
  assert.deepEqual(ids.sort(),[guest,again].sort());
  assert.equal(new Set([guest,again,id]).size,3);
  await tick(batchDue-1);
  assert.equal(of(batch).length,0);
  await tick(batchDue);
  await waitForCommitted(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.attempts===1),'saved retry state');
  const [b]=await page.evaluate(()=>readAll('buckets'));
  const due=batchDue+90000;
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
  await open(due-1);
  await page.waitForFunction(()=>window.s2Ready?.()&&window.s2Batch());
  await tick(due-1);
  assert.equal(of(batch).length,1);
  await tick(due);
  await waitForCommitted(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.ack===2),'acknowledged total');
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n),batch),[[batch,due]]);
  assert.deepEqual(of(batch).map(x=>x.body),[packet,packet]);
  assert.equal(log.length,6);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.equal(await total(),3);
  assert.equal(await range(today),1); // V1 has only server receipt time.
  assert.equal(await range(yesterday),2);
  assert.deepEqual(await rows('select play_id from private.lab_counted_starts_v1'),[{play_id:old.p_play_id}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[{submission_id:payload.p_submission_id}]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:payload.p_score}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'Chame',best_score:payload.p_score,play_count:1}]);
  await assert.rejects(receive(score,{...payload,p_score:1}),e=>e.code==='PT409');
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),3);
  assert.equal(await policy(false),true);
  console.log(engine+': Songen2 isolated: old UUID 1, staged guests 2, scores 1, JST 2+1');
}finally{await browser?.close();await db.close()}
