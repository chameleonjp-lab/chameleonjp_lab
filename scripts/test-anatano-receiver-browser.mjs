// Node 24: node scripts/test-anatano-receiver-browser.mjs <anatano> chromium|webkit before|after
// Anatano #19 76a666b6d567778cbec4fcfc727d049de9e70a9e / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: 0ec5163a408ef5f1f5c9b147f8835189728a4e02
// Two visible windows simulated so focus changes don't request a closing flush.
// In-memory start transport only; countdown ticks and tap timestamps scripted. No live service.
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
  "game/index.html":after?'739958e1abb18ea7f54596f1ce20631fbc8e4c0fd25fea9e99e33eb3b21dc27b':'505436de4aa5218cc925e61fb0d4cad9a4a08ffb288387657535f4b9eb5b98cb',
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
assert.ok(process.argv[2], 'supply the local Anatano root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://puzzle.invalid',home=origin+'/anatano_1byou/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const game=raw
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-puzzle-only');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='anatano_1byou',slugs=[slug];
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
  assert.deepEqual(await counts(),[0]);
  const payload={p_game_slug:slug,p_display_name:'A',p_client_version:'anatano_1byou_common_20261031'};
  const priorTotal=2;
  const marker='function runCountdown(number) {';
  assert.equal(game.split(marker).length,2);
  const instrumented=game.replace(marker,marker+'\n      const setTimeout=window.countClock.setTimeout;');
  let release;
  const held=new Promise(resolve=>release=resolve);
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
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({anatano_1byou:["default"]});');
            js+='\n(window.clients??=[]).push({ready:()=>startupJournalChecked&&!!batchInstance,run:async()=>{await drainLegacy(false);await batchInstance?.flush()}});';
          }
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&url===api+'get_game_play_stats'){
        assert.deepEqual(req.postDataJSON(),{p_game_slug:slug});return await r.fulfill({json:[{total_play_count:0,player_count:0}]});
      }
      if(req.method()==='POST'&&(url===api+'get_best_score_ranking'||url===api+'get_first_try_ranking')){reads.push(req.postDataJSON());return await r.fulfill({json:[]})}
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});

      if(name===score&&of(score).length===2)await held;
      if((name===score||name===batch)&&of(name).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const first=edge-15000,next=edge+2000,firstDue=first+60000;
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});

    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    window.virtualTime=100;
    Object.defineProperty(performance,'now',{configurable:true,value:()=>virtualTime});
    let now=0,seq=0;
    const tasks=new Map();
    window.countClock={performance:{now:()=>now},
      setTimeout(fn,ms){tasks.set(++seq,{fn,at:now+ms});return seq},
      clearTimeout(k){tasks.delete(k)},
      advance(ms){
        const end=now+ms;
        for(;;){
          const job=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];
          if(!job||job[1].at>end)break;
          tasks.delete(job[0]);now=job[1].at;job[1].fn();
        }
        now=end;
      }};


    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(window.blockDisplay&&k==='anatano_1byou_result_v2'&&v)throw new DOMException('display quota','QuotaExceededError');
      if(/^anatano_1byou:play-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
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

  const ids=[],key='anatano_1byou_result_v2';
  const buckets=()=>page.evaluate(()=>readAll('buckets'));
  async function begin(p,name,time,replay=false){
    const [current,mark]=await p.evaluate(({name,time,replay})=>{
      window.at=time;
      const count=marks.length;
      elements.playerNameInput.value=name;
      (replay?elements.retryBtn:elements.startBtn).click();
      countClock.advance(3649);
      if(game.phase!=='countdown'||marks.length!==count||!elements.tapBtn.disabled)throw Error('early measurement');
      countClock.advance(1);
      if(game.phase!=='playing'||marks.length!==count+1||elements.tapBtn.disabled)throw Error('measurement unavailable');
      return [game.play?.id??null,marks[count]];
    },{name,time,replay});
    assert.equal(current,name?mark.id:null);
    assert.deepEqual(mark,{id:mark.id,key:slug+':play-start-handoff:v1:'+mark.id,startedAt:time,legacyAttempted:false});
    ids.push(mark.id);
    if(staged)await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===ids.length,'staged '+ids.length);
    return mark.id;
  }
  async function finish(p){
    const result=await p.evaluate(()=>{
      for(const target of game.targets){
        window.virtualTime=game.startedAt+target*1000+110;
        elements.tapBtn.click();
      }
      return [game.phase,game.taps.length,game.finalScore];
    });
    assert.deepEqual(result,['ending',3,0.33]);
    await poll(()=>p.evaluate(()=>game.phase==='result'),'displayed');
  }
  await open(first);
  const guest=await ctx.newPage();
  guest.on('pageerror',e=>errors.push(String(e)));
  await guest.goto(home+'?t='+first);
  await page.bringToFront();const id=await begin(page,'A',first);
  await guest.bringToFront();await begin(guest,'',first);
  await page.bringToFront();
  await page.evaluate(()=>{window.blockDisplay=true});
  await finish(page);
  await poll(()=>page.evaluate(()=>game.submissionStatus==='failed'),'lost ACK');
  const request={...payload,p_submission_id:id,p_score:33};
  assert.deepEqual(of(score).map(s=>s.body),[request]);
  const owner=key+':recovery',slot=owner+':'+id;
  const display=()=>page.evaluate(([key,owner,slot])=>[localStorage.getItem(key),localStorage.getItem(owner),localStorage.getItem(slot)],[key,owner,slot]);
  assert.deepEqual(await display(),['',after?id:null,null]);
  await page.evaluate(()=>{window.blockDisplay=false;elements.retrySendBtn.click()});
  await poll(()=>of(score).length===2,'held duplicate');
  if(after){
    const [normal,active,copy]=await display();
    assert.equal(normal,'');assert.equal(active,id);assert.equal(JSON.parse(copy).play.id,id);
  }
  await guest.bringToFront();await finish(guest);
  const snapshot=await guest.evaluate(k=>localStorage.getItem(k),key);
  assert.equal(JSON.parse(snapshot).submissionStatus,'guest');
  release();
  await poll(()=>page.evaluate(()=>game.submissionStatus==='submitted'),'owner accepted');
  await poll(()=>guest.evaluate(({key,after})=>JSON.parse(localStorage.getItem(key)).submissionStatus===(after?'guest':'submitted'),{key,after}),'shared result');
  const finalSlot=await guest.evaluate(k=>localStorage.getItem(k),key);
  assert.equal(finalSlot===snapshot,after);
  if(after)assert.deepEqual(await display(),[snapshot,'',null]);
  assert.deepEqual(of(score).map(e=>e.body),[request,request]);
  assert.deepEqual(of(score).map(e=>e.reply[0].was_duplicate),[false,true]);
  await begin(guest,'',next,true);
  await guest.evaluate(()=>elements.retireBtn.click());
  assert.equal(await guest.evaluate(()=>game.resultType),'retire');
  assert.equal(new Set(ids).size,3);

  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
  assert.equal(of(batch).length,0);
  const saved=await buckets();
  const prior=saved.find(r=>r.day===yesterday),later=saved.find(r=>r.day===today);
  assert.equal(saved.length,2);
  assert.deepEqual([prior.total,prior.mode,prior.due],[priorTotal,'default',firstDue]);
  assert.deepEqual([later.total,later.producer,later.due],[1,prior.producer,next+60000]);
  const packet=r=>({p_producer_id:r.producer,p_game_slug:r.slug,p_play_day:r.day,p_total:r.total});
  await tick(firstDue-1);assert.deepEqual(await attempts(batch),[]);
  await tick(firstDue);
  const lookup=async key=>(await buckets()).find(r=>r.key===key);
  await poll(async()=>(await lookup(prior.key)).attempts===1,'lost ACK');
  const failed=await lookup(prior.key),due=failed.due;
  assert.equal(failed.ack,0);assert.ok(due>=firstDue+90000&&due<firstDue+95000);
  assert.deepEqual(await attempts(batch),[firstDue]);
  assert.deepEqual(await counts(),[priorTotal]);
  await guest.close();
  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.clients?.some(c=>c.ready())),'pending client after OFF');
  await tick(due-1);assert.deepEqual(await attempts(batch),[]);
  await tick(due);
  // At the shared cooldown deadline today's original due sorts before the delayed retry.
  await poll(async()=>(await lookup(later.key)).ack===1,'today accepted');
  assert.equal((await lookup(failed.key)).ack,0);
  assert.deepEqual(await counts(),[priorTotal+1]);
  await tick(due+59999);assert.deepEqual(await attempts(batch),[due]);
  await tick(due+60000);
  await poll(async()=>(await lookup(failed.key)).ack===priorTotal,'confirmed replay');
  assert.deepEqual(await attempts(batch),[due,due+60000]);
  assert.deepEqual(of(batch).map(e=>e.body),[packet(prior),packet(later),packet(prior)]);
  const v1=await begin(page,'A',due+60000,true);
  await page.evaluate(()=>elements.retireBtn.click());
  assert.equal(await page.evaluate(()=>game.resultType),'retire');
  assert.equal(new Set(ids).size,priorTotal+2);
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
  await ctx.close();assert.deepEqual(errors,[]);

  assert.deepEqual(await counts(yesterday),[priorTotal]);
  assert.deepEqual(await counts(today),[2]);
  assert.deepEqual(await counts(),[priorTotal+2]);
  assert.deepEqual(await rows('select play_id,game_slug from private.lab_counted_starts_v1'),[{play_id:v1,game_slug:slug}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[{submission_id:request.p_submission_id}]);
  assert.deepEqual(await rows('select game_slug,display_name,first_score,best_score,play_count from public.game_scores'),
    [{game_slug:slug,display_name:'A',first_score:request.p_score,best_score:request.p_score,play_count:1}]);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),1);
  console.log('Anatano',after?'guest retained':'old guest overwritten','2+2 starts; one named result.');
}finally{await browser?.close();await db.close()}
