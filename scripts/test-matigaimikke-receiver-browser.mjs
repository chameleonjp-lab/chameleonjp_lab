// Node 24: node scripts/test-matigaimikke-receiver-browser.mjs <local-matigaimikke> chromium|webkit
// Matigaimikke #16 e4bd1937d624eb2d035a182809e42cc5043b6198 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Controlled clocks, real game handlers, controlled read responses, disposable SQL writes; release flag OFF.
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
  "game/site/index.html": "47d8b3fa40504e88dce9a8f24bc00de2188a2c5eed21ea308ad5abde6ae3769c",
  "game/site/common.js": "23f6a16476a54ce3655b9935e010a2efea621c8de93850f5340dec67dcf74aeb",
  "game/site/audio.js": "56d96dfa3669892d2e4392abd8ba413ea0c32eb38809c88b8663020dd3d83a0d",
  "game/site/locales.js": "31efcc403c181f9e8f059c371deca9f50c0ccbc8368a1c7dd185300a2b44361d",
  "game/site/normal-score-ack8.js": "157871e38fcc2e75184f3c44d09624aa06355afc7feebad4aa8a5cdfa04a2a16",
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
assert.ok(process.argv[2], 'supply the local Matigaimikke root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://mikke.invalid',home=origin+'/matigaimikke/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
const modules=new Map();
const off='const BATCH_MODES = Object.freeze({});';
assert.equal(files['play-start.js'].split(off).length,2);
for(const [path,source] of Object.entries(files)){
  if(!/\.m?js$/.test(path))continue;
  const js=source.replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
    .replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
  assert.doesNotMatch(js,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
  modules.set(path.startsWith('game/')?home+path.slice(10):shared+path,js);
}
const game=files['game/site/index.html'].replace('window.MM = {','window.resultProbe=()=>lastResult;window.MM = {').replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slugs=['easy','hard','super_hard'].map(s=>'machigai_mikke_'+s);
const [easy,hard,superHard]=slugs;
const legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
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
  for(const slug of slugs){
    await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','asc')",[slug]);
    await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
    assert.equal(await scalar('select private.set_lab_play_batch_v1($1,true)',[slug]),true);
  }
  await db.query('update private.lab_play_batch_modes_v1 set first_play_day=$1::date',[yesterday]);
  const counts=async(day)=>Promise.all(slugs.map(slug=>day?
    scalar(`select coalesce((select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2),0)`,[day,slug]):
    scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug])));
  assert.deepEqual(await counts(),[0,0,0]);
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=true;
  const reads=[];
  let releaseHard;
  const holdHard=new Promise(resolve=>{releaseHard=resolve});
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:game});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({machigai_mikke_easy:["default"],machigai_mikke_hard:["default"],machigai_mikke_super_hard:["default"]});');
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
      if(name===score&&body.p_game_slug===hard)await holdHard;
      if(body.p_game_slug===easy&&of(name).filter(e=>e.body.p_game_slug===easy).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const first=edge-15000,next=edge+2000,firstDue=first+60000;
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.elapsed=1000;Object.defineProperty(performance,'now',{value:()=>elapsed}); window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('matigaimikke:play-start-handoff:v1:')&&!marks.some(m=>m.key===k))
        marks.push({key:k,slug:k.split(':').at(-2),id:k.split(':').pop(),time:JSON.parse(v).startedAt});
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
  const tick=t=>page.evaluate(async t=>{window.at=t;await Promise.all(clients.map(c=>c.run()))},t);
  const attempts=name=>page.evaluate(n=>fired.filter(([k])=>k===n).map(([,t])=>t),name);
  const ids=[];
  async function play(key,slug,name,outcome,time,replay=false){
    const n=await page.evaluate(()=>marks.length);
    if(!replay)await page.fill('#playerNameInput',name);
    await page.click(replay?'#resultScreen button[data-i18n="retry"]':'#homeScreen button[data-i18n="'+key+'"]');
    assert.deepEqual(await page.evaluate(()=>[document.querySelector('#countdownScreen').classList.contains('active'),marks.length]),[true,n]);
    await page.waitForSelector('#gameScreen.active');
    const mark=await page.evaluate(()=>marks.at(-1));
    assert.deepEqual([mark.slug,mark.time],[slug,time]);
    ids.push(mark.id);
    if(outcome==='retireNoSend')await page.click('#retireButton');
    else await page.evaluate(()=>{
      elapsed+=2500;
      const correct=[...document.querySelectorAll('.answer-cell')].filter(b=>document.getElementById('sample-'+b.dataset.source).textContent!==b.textContent);
      if(correct.length!==9)throw Error('nine distinct answers expected');
      for(const b of correct){b.click();b.click()}
    });
    await poll(()=>page.evaluate(outcome=>document.querySelector('#resultScreen').classList.contains('active')&&
      document.querySelector('#rankingStatus').textContent===MMText.text('ja',outcome)&&
      !document.querySelector('#reloadRankingButton').hidden,outcome),'result '+outcome);
    assert.equal(await page.evaluate(()=>marks.length),n+1);
    await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,mark.key),'handoff');
    return mark.id;
  }
  const back=()=>page.click('#resultScreen button[data-i18n="home"]');
  await open(first);
  await play('easy',easy,'Mikke','sendUncertain',first);
  const payload={p_display_name:'Mikke',p_game_slug:easy,p_score:250,p_client_version:'machigai-mikke-v1.0.0-refactor-stable-v3'};
  assert.deepEqual(of(score).map(e=>e.body),[payload]);
  const nr=reads.length;
  await page.click('#reloadRankingButton');
  await poll(()=>reads.length>nr&&!of(score).slice(1).length,'read only retry');
  assert.deepEqual(reads.at(-1),{p_game_slug:easy,p_limit:30});
  await play('easy',easy,'Mikke','retireNoSend',first,true);
  await back();
  await play('hard',hard,'Mikke','sendPending',first);
  await poll(()=>of(score).length===2,'hard committed');
  await page.evaluate(()=>{window.pendingHard=resultProbe().run});
  await back();
  await play('superHard',superHard,'','sendAnonymous',first);
  const readCount=reads.length;
  releaseHard();
  await poll(()=>page.evaluate(()=>pendingHard.submission==='confirmed'),'late hard ACK');
  assert.deepEqual(await page.evaluate(()=>[resultProbe().modeKey,resultProbe().run.submission,
    document.querySelector('#rankingStatus').textContent===MMText.text('ja','sendAnonymous'),
    fired.filter(([n])=>n==='get_best_score_ranking').length]),['superHard','idle',true,readCount]);
  await back();
  await tick(next);
  await play('easy',easy,'','retireNoSend',next);
  assert.deepEqual(of(score).map(e=>e.body),[payload,{...payload,p_game_slug:hard}]);
  assert.deepEqual(await counts(),[0,0,0]);
  const buckets=()=>page.evaluate(()=>readAll('buckets'));
  await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===5,'all staged buckets');
  assert.equal(new Set(ids).size,5);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
  const saved=await buckets();
  const prior=slugs.map(s=>saved.find(r=>r.slug===s&&r.day===yesterday));
  const later=saved.find(r=>r.slug===easy&&r.day===today);
  assert.equal(saved.length,4);
  assert.deepEqual(prior.map(r=>[r.total,r.mode,r.due]),[2,1,1].map(n=>[n,'default',firstDue]));
  assert.equal(new Set(prior.map(r=>r.producer)).size,3);
  assert.deepEqual([later.total,later.producer,later.due],[1,prior[0].producer,next+60000]);
  const packet=r=>({p_producer_id:r.producer,p_game_slug:r.slug,p_play_day:r.day,p_total:r.total});
  await tick(firstDue-1);assert.deepEqual(await attempts(batch),[]);
  await tick(firstDue);
  await poll(async()=>(await buckets()).filter(r=>r.day===yesterday&&(r.attempts===1||r.ack===1)).length===3,'separate receipts');
  const lookup=async(key)=>(await buckets()).find(r=>r.key===key);
  const failed=await lookup(prior[0].key),due=failed.due;
  assert.deepEqual([failed.ack,failed.attempts],[0,1]);assert.ok(due>=firstDue+90000&&due<firstDue+95000);
  for(const r of prior){
    assert.deepEqual(of(batch).filter(e=>e.body.p_game_slug===r.slug).map(e=>e.body),[packet(r)]);
    if(r.slug!==easy)assert.equal((await lookup(r.key)).ack,1);
  }
  assert.deepEqual(await attempts(batch),[firstDue,firstDue,firstDue]);
  assert.deepEqual(await counts(),[2,1,1]);
  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.clients?.some(c=>c.ready())),'easy owner after OFF');
  await tick(due-1);assert.deepEqual(await attempts(batch),[]);
  // At the retry floor both days are eligible. The due index gives the new
  // day's earlier deadline priority, but the same-mode pacing meter allows
  // only one batch. Yesterday's unconfirmed receipt must remain until then.
  assert.ok(later.due<due);
  await tick(due);
  await poll(async()=>(await lookup(later.key)).ack===1,'today accepted after retry floor');
  assert.deepEqual([(await lookup(failed.key)).ack,(await lookup(failed.key)).attempts],[0,1]);
  assert.deepEqual(await counts(yesterday),[2,1,1]);
  assert.deepEqual(await counts(today),[1,0,0]);
  await tick(due+59999);assert.deepEqual(await attempts(batch),[due]);
  await tick(due+60000);
  await poll(async()=>(await lookup(failed.key)).ack===2,'yesterday re-acknowledged after pacing');
  assert.deepEqual(await attempts(batch),[due,due+60000]);
  assert.deepEqual(of(batch).filter(e=>e.body.p_game_slug===easy).map(e=>e.body),[packet(failed),packet(later),packet(failed)]);
  assert.deepEqual(await counts(yesterday),[2,1,1]);
  assert.deepEqual(await counts(today),[1,0,0]);
  const v1=await play('superHard',superHard,'Mikke','sendReceived',due+60000);
  assert.equal(new Set(ids).size,6);
  const shadow='chameleonjp-lab:play-start-retained:v2:'+v1;
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow),'V1 pending');
  await tick(due+119999);assert.deepEqual(await attempts(legacy),[]);
  await tick(due+120000);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow),'V1 accepted');
  assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:v1,p_game_slug:superHard}]);
  assert.deepEqual(await attempts(legacy),[due+120000]);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice(0,5).sort());
  assert.deepEqual(of(score).map(e=>e.body),slugs.map(p_game_slug=>({...payload,p_game_slug})));
  assert.equal(of(batch).length,5);
  await ctx.close();assert.deepEqual(errors,[]);
  assert.deepEqual(await counts(yesterday),[2,1,1]);
  assert.deepEqual(await counts(today),[1,0,1]);
  assert.deepEqual(await counts(),[3,1,2]);
  assert.deepEqual(await rows('select play_id,game_slug from private.lab_counted_starts_v1'),[{play_id:v1,game_slug:superHard}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select game_slug,display_name,play_count from public.game_scores order by game_slug'),
    slugs.map(game_slug=>({game_slug,display_name:'Mikke',play_count:1})));
  assert.equal(await scalar('select count(*)::int from public.score_runs'),3);
  await db.exec('begin');
  try{
    // Negative control only. The legacy RPC cannot safely replay the lost score ACK.
    await db.query('select * from public.submit_score($1,$2,$3,$4)',['Mikke',easy,payload.p_score,payload.p_client_version]);
    assert.equal(await scalar('select count(*)::int from public.score_runs'),4);
    assert.deepEqual(await counts(),[3,1,2]);
  }finally{await db.exec('rollback')}
  assert.equal(await scalar('select count(*)::int from public.score_runs'),3);
  console.log(engine+': isolated Mikke starts yesterday 2/1/1, today 1/0/1, three namesake scores; V1 super-hard + V2, no score retry');
}finally{await browser?.close();await db.close()}
