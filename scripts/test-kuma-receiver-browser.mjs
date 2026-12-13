// Node 24: node scripts/test-kuma-receiver-browser.mjs <local-kuma_no_fpsagashi> chromium|webkit
// Kuma claude/beautiful-allen-ub85cz 26c4510cd597464df48402b0e740ee784079dcfc / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Local UI: synthetic stair positioning, actual floor change and result history. Release flag OFF. Local disposable DB only.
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
  "game/index.html": "c97594696a762baac49560042cb19be48e1883d50314cbadfc889d5e75ebfc7e",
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
assert.ok(process.argv[2], 'supply the local Kuma root');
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



const origin='https://kuma-fp.invalid',home=origin+'/kuma_no_fpsagashi/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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

const slug='kuma_no_fpsagashi',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({kuma_no_fpsagashi:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.kumaReady=()=>startupJournalChecked;window.kumaBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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
  const shadow='chameleonjp-lab:play-start-retained:v2:',queued='kuma_no_fpsagashi:result-receipt:v1:';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('kuma_no_fpsagashi:play-start-handoff:v1:'))marks.push(k.split(':').pop());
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
  const play=async(name,descend=false)=>{
    await page.fill('#nameInput',name);
    const id=await page.evaluate(descend=>{
      const n=marks.length;
      document.getElementById('btnStart').click();
      document.getElementById('btnStart').click();
      if(G.screen!=='game'||G.run.floor!==1||G.run.over)throw Error('B1 not playable');
      const id=G.run.receipt.id;
      if(marks.length!==n+1||marks[n]!==id)throw Error('start identity');
      if(descend){
        // Only positioning is synthetic. Use the actual stair action, map creation, deepest and scoring.
        G.run.player.x=G.run.stairs.x;G.run.player.y=G.run.stairs.y;
        Game.playerAction({type:'descend'},true);
        if(G.run.floor!==2||G.run.deepest!==2||G.run.receipt.id!==id||marks.length!==n+1)throw Error('floor transition');
      }
      return id;
    },descend);
    await page.click('#btnRetire');
    await page.click('#btnConfirmOk');
    await page.waitForFunction(()=>G.screen==='result');
    assert.equal(await page.evaluate(()=>G.run.receipt.score),descend?2:1);
    return id;
  };
  await open(first);
  await page.click('#btnRule');
  await page.evaluate(()=>document.getElementById('btnStart').click());
  assert.deepEqual(await page.evaluate(()=>[G.screen,marks]),['home',[]]);
  await page.click('#btnRuleClose');
  const id=await play('Kuma',true);
  await page.waitForFunction(k=>window.kumaReady?.()&&localStorage.getItem(k)!==null,shadow+id);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).time,shadow+id),first);
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.status==='failed',queued+id);
  assert.equal(await total(),0);
  const payload={p_submission_id:id,p_display_name:'Kuma',p_game_slug:slug,p_score:2,p_client_version:'v1'};
  assert.deepEqual(of(score).map(x=>x.body),[payload]);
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
  await open(second);
  await page.waitForFunction(()=>window.kumaReady?.()&&G.screen==='home');
  assert.equal(of(score).length,1);
  assert.equal(await page.evaluate(()=>old().due),oldRetry);
  const waitTotal=n=>waitForCommitted(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'original-day bucket total '+n);
  const guest=await play('');
  await waitTotal(1);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[guest]);
  const pointer=()=>page.evaluate(k=>localStorage.getItem(k),queued.slice(0,-1));
  const current=await pointer();
  assert.equal(JSON.parse(current).id,guest);
  await page.click('#btnAgain');
  await page.waitForFunction(()=>G.screen==='home');
  const history=await page.evaluate(id=>PlayReceipt.savedResults().findIndex(p=>p.id===id),id);
  assert.ok(history>=0);
  await page.locator('#savedResults button').nth(history).click();
  assert.equal(await page.locator('#resultScore').textContent(),'B2F');
  assert.equal(of(score).length,1);
  await page.click('#btnRetrySubmit');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.status==='sent',queued+id);
  assert.equal(await pointer(),current,'retry must not replace newer guest pointer');
  assert.deepEqual(of(score).map(x=>x.body),[payload,payload]);
  assert.deepEqual(of(score).map(x=>x.reply[0].was_duplicate),[false,true]);
  await page.click('#btnHome');
  const replay=await play('',true);
  await waitTotal(2);
  assert.equal(new Set([id,guest,replay]).size,3);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[guest,replay].sort());
  await tick(batchDue-1);
  assert.equal(of(batch).length,0);
  await tick(batchDue);
  await waitForCommitted(()=>page.evaluate(async()=>(await readAll('buckets'))[0]?.attempts===1),'saved retry state');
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
  await open(due-1);
  await page.waitForFunction(()=>window.kumaReady?.()&&window.kumaBatch());
  assert.deepEqual(await page.evaluate(()=>PlayReceipt.savedResults().map(p=>[p.id,p.status]).sort()),
    [[id,'sent'],[guest,'anonymous'],[replay,'anonymous']].sort());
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
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[{submission_id:id}]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:payload.p_score}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'Kuma',best_score:payload.p_score,play_count:1}]);
  await assert.rejects(receive(score,{...payload,p_score:payload.p_score+1}),e=>e.code==='PT409');
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),3);
  assert.equal(await policy(false),true);
  console.log(engine+': Kuma isolated: old UUID 1, staged guest 2, scores 1, JST 2+1');
}finally{await browser?.close();await db.close()}
