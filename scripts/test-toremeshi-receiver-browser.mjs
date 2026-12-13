// Node 24: node scripts/test-toremeshi-receiver-browser.mjs <local-toremeshi> chromium|webkit
// Toremeshi main 9f6b66bbee02970e394bff889f06fdfb1116ffcc / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Local UI: 15-question quizzes, approach gate and manual retries (not the optional 3D scene or live SDK). Release flag OFF. Local disposable DB only.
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
  "game/index.html": "194afb84316952044c346afd4e2f43d1a2dbda4afe439c8d0d27dc6d23b73fa2",
  "game/three-client.css": "2f1be1880c3ff4bea5317a77c6253dfa13ce60e946d1e7cd41b40098a70de1bc",
  "game/data/questions_v2_100.csv": "661c8d54baf54a611a2619b4321097d18fd6e76dda3e3525d5b481a0238c736a",
  "game/data/foods_v1.csv": "25851365f4d372d19d167a9b18ae06edd211c196b060cb5325b9f87ce20adb24",
  "game/data/protein_models_v1.csv": "8dcee06dd88ea90b5cfcb77adccd7aeae5519607ab67775583aa7bbfd3360c2c",
  "game/data/protein_choice_extras_v1.csv": "f37b33d29fe5edffdfde8f16c8f147d5216574073e92577ec3f3b5ebdbfe3863",
  "game/data/problem_type_rules_v1.json": "78f32c52e89c431b2785c0b3903a604ceb3efcf48574fcfd2f8766542869eb84",
  "game/data/choice_generation_rules_v1.json": "16e9e8a3fe6bb38d0ec00ac2ed64c0834a27ff75c0120306f6675eb881ac7a5f",
  "game/play-receipts.mjs": "807f11b2e2c03ff9dd669a9858054c3c8562e43349752158bf19885257d407a5",
  "game/play-start-handoff.mjs": "95d0ccdf7bae27918e897e3396d6bab0f37afe222272abca0bb9de6ebe7952ce",
  "game/sound.mjs": "bef41b8cab1ed011b4eba67b46c3b977842438efc41a982920b722151b6634ad",
  "game/i18n.mjs": "19bc7dde0db435d78fd370816f6eba91e5a24395cc494995b87b67e16425de12",
  "game/locales.mjs": "02a4d25739a857ff11241792ccc75a5c952d54efaa5db73f390a9cb4b1fdc1a7",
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
assert.ok(process.argv[2], 'supply the local Toremeshi root');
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



const origin='https://toremeshi.invalid',home=origin+'/toremeshi/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const original=files['game/index.html'].replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
assert.doesNotMatch(original,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const delay='function sleep(ms){return new Promise(r=>setTimeout(r,ms))}';
assert.equal(original.split(delay).length,2);
// Only the quiz's transition delays are accelerated/paused. No score, receipt or queue timer is replaced.
const game=original.replaceAll('https://cdn.jsdelivr.net',origin)
  .replace(delay,'function sleep(ms){return new Promise(r=>{if(ms===950&&window.hold){window.releaseApproach=r;return} setTimeout(r,5)})}');
modules.set(home+'three-client.js','export {};'); // no optional trainer graphics
modules.set(origin+'/npm/@supabase/supabase-js/+esm',`export const createClient=base=>({
  async rpc(name,body){
    const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
    if(!r.ok)throw Error('lost ACK');
    return {data:await r.json(),error:null};
  }
});`);
const slug='toremeshi',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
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
        if(file.startsWith(home)){
          const key='game/'+file.slice(home.length);
          if(Object.hasOwn(files,key)&&/\.(css|json|csv)$/.test(key))return await r.fulfill({
            contentType:key.endsWith('.css')?'text/css':key.endsWith('.csv')?'text/csv':'application/json',body:files[key]});
        }
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({toremeshi:["default"]});');
            js+='\nwindow.flushBatch=()=>batchInstance?.flush();window.mealReady=()=>startupJournalChecked;window.mealBatch=()=>!!batchInstance;window.old=()=>({...legacyCooldown});window.flushOld=()=>drainLegacy(false);';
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
  const shadow='chameleonjp-lab:play-start-retained:v2:',queued='toremeshi:receipts:v1:';
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    Math.random=()=>0;
    window.questions=[];
    document.addEventListener('toremeshi:question',e=>questions.push(e.detail.questionId));
    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('toremeshi:play-start-handoff:v1:'))marks.push(k.split(':').pop());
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
  const menu='#panel > button.primary',choice='.choice:not([disabled])';
  const begin=async()=>{
    await page.evaluate(()=>{window.hold=true;window.releaseApproach=null});
    const count=await page.evaluate(()=>marks.length);
    await page.click(menu);
    await page.click('.intro-start');
    await page.waitForFunction(()=>typeof window.releaseApproach==='function');
    assert.ok(await page.locator('.choice:disabled').count()>0);
    assert.equal(await page.evaluate(()=>marks.length),count,'no start during approach');
    await page.evaluate(()=>{window.hold=false;window.releaseApproach()});
    await page.locator(choice).first().waitFor();
    const ids=await page.evaluate(n=>marks.slice(n),count);
    assert.equal(new Set(ids).size,1);
    return ids[0];
  };
  const finish=async(id,n)=>{
    for(let i=0;i<15;i++){
      await page.locator(choice).last().click();
      await page.click('.next-action');
    }
    await page.locator('.result-grid').waitFor();
    assert.equal(await page.evaluate(()=>questions.length),n);
    assert.equal(await page.evaluate(()=>new Set(questions.slice(-15)).size),15);
    return page.evaluate(k=>JSON.parse(localStorage.getItem(k)),queued+id);
  };
  await open(first);
  await page.fill('.name-input','Meal');
  await page.click(menu);
  await page.click('.intro-back');
  assert.deepEqual(await page.evaluate(()=>marks),[]);
  const id=await begin();
  const run=await finish(id,15);
  assert.equal(run.id,id);
  assert.equal(run.result.correct,15); // fixed Fisher-Yates draw moves the correct choice to the last position
  assert.ok(run.result.score>15000&&run.result.score<=22500);
  assert.equal(run.result.correct+run.result.near_miss+run.result.wrong,15);
  assert.deepEqual(await page.evaluate(()=>[...new Set(marks)]),[id]);
  await page.waitForFunction(k=>window.mealReady?.()&&localStorage.getItem(k)!==null,shadow+id);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).time,shadow+id),first);
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.status==='failed',queued+id);
  assert.equal(await total(),0);
  const payload={p_submission_id:id,p_display_name:'Meal',p_game_slug:slug,p_score:run.result.score,p_client_version:'toremeshi_v20260621_02'};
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
  await page.fill('.name-input','');
  await page.click('#panel .card .row button.secondary');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.status==='sent',queued+id);
  await page.waitForFunction(()=>window.mealReady?.());
  assert.deepEqual(of(score).map(x=>x.body),[payload,payload]);
  assert.deepEqual(of(score).map(x=>x.reply[0].was_duplicate),[false,true]);
  assert.equal(await page.evaluate(()=>old().due),oldRetry);

  const waitTotal=n=>waitForCommitted(()=>page.evaluate(async n=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')==='1'&&
    !Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-batch-ingress:v2:'))&&
    (await readAll('buckets'))[0]?.total===n,n),'original-day bucket total '+n);
  const a=await begin();
  assert.equal((await finish(a,15)).status,'anonymous');
  await waitTotal(1);
  await page.click('.result-actions button.primary');
  const bId=await begin();
  assert.equal((await finish(bId,30)).status,'anonymous');
  await waitTotal(2);
  assert.equal(new Set([a,bId,id]).size,3);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),[a,bId].sort());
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
  await page.waitForFunction(()=>window.mealReady?.()&&window.mealBatch());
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
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'Meal',best_score:payload.p_score,play_count:1}]);
  await assert.rejects(receive(score,{...payload,p_score:payload.p_score+1}),e=>e.code==='PT409');
  await receive(batch,{...packet,p_total:1});
  assert.equal(await total(),3);
  assert.equal(await policy(false),true);
  console.log(engine+': Toremeshi isolated: old UUID 1, staged guests 2, scores 1, JST 2+1');
}finally{await browser?.close();await db.close()}
