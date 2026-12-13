// Node 24: node scripts/test-yume-receiver-browser.mjs <yume> chromium|webkit before|after
// Yume #16 71599a27ebca7bdee58e7072ce0dd2082bc21389 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: pinned candidate index.html SHA256 c8cbca40d93395da3c107b8c86c2b974b3a08bf011a92036f2ad0ea88e72554a; six runtime JS files identical to #16.
// Real game handlers with scripted timers and visibility, no object spawns, no share image. Supabase JS replaced with an RPC shim.
// Batch enabled only for a disposable DB and intercepted Lab module. No live service.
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
  "game/i18n-dictionary.js":"83655eb0f6d597c961826343ff7124bf4a7c6f92946ee3a44e952c50c3ca1403",
  "game/i18n-runtime.js":"2408a39380fa9b71137b142ec18e1098b0f4b824795f31c5011937c903cfe750",
  "game/common-state.js":"f4375fad95641c0fd266e9d1675d2765dfdd287a9f2702f990d1b58e95325b83",
  "game/share.js":"3bf47d0063c42f38c95744f26cd4d95b0144722f9f46816253052b1718f67559",
  "game/audio.js":"780afc48c9c094a125296f0a6ff25e87573bf508fb31dd10f643aea2c13c603f",
  "game/normal-score-ack8.js":"91440818a421820dbbe0886af713aa4becfd19e886a2b1e695fef824217e686a",
  "game/index.html":after?'c8cbca40d93395da3c107b8c86c2b974b3a08bf011a92036f2ad0ea88e72554a':'8655a3d92c60ae931f247fd01bc43509d72b8dadc87a993c8c2323844583c5a7',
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
assert.ok(process.argv[2], 'supply the local Yume root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://puzzle.invalid',home=origin+'/yume_wo_mitandakedosa/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const game=raw.replace('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>','')
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-puzzle-only');
assert.doesNotMatch(game,/cdn\.jsdelivr|supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='yume_wo_mitandakedosa',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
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

  const priorTotal=after?1:2,laterTotal=3-priorTotal;
  const request={p_display_name:'A',p_game_slug:slug,p_score:6000,p_client_version:'yume-mitandakedosa-ranking-v1'};

  const instrumented=game
    .replace('const GAME_TITLE =','const {performance,setInterval,clearInterval,setTimeout,clearTimeout,requestAnimationFrame,cancelAnimationFrame}=window.countClock;const GAME_TITLE =')
    .replace('function spawnObjects(dt) {','function spawnObjects(dt) {return;')
    .replace('function refreshResultImage(result) {','function refreshResultImage(result) {return;')
    .replace('const restoreButton =','window.inspectRun=()=>({state,lastResult});const restoreButton =');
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
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({yume_wo_mitandakedosa:["default"]});');
            js+='\n(window.clients??=[]).push({ready:()=>startupJournalChecked&&!!batchInstance,run:async()=>{await drainLegacy(false);await batchInstance?.flush()}});';
          }
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&(url===api+'get_best_score_ranking'||url===api+'get_first_try_ranking')){reads.push(req.postDataJSON());return await r.fulfill({json:[]})}
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});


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
    window.supabase={createClient:()=>({rpc:async(fn,body)=>{
      const r=await fetch('/rest/v1/rpc/'+fn,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      return r.ok?{data:await r.json()}:{error:new Error('lost ACK')};
    }})};
    let now=0,seq=0;
    const tasks=new Map();
    window.countClock={performance:{now:()=>now},
      setTimeout(fn,ms){tasks.set(++seq,{fn,at:now+ms});return seq},
      setInterval(fn,ms){tasks.set(++seq,{fn,at:now+ms,interval:ms});return seq},
      clearInterval(k){tasks.delete(k)},
      requestAnimationFrame(fn){tasks.set(++seq,{fn,at:now+50});return seq},
      cancelAnimationFrame(k){tasks.delete(k)},
      clearTimeout(k){tasks.delete(k)},
      advance(ms){
        const end=now+ms;
        for(;;){
          const job=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];
          if(!job||job[1].at>end)break;
          const [key,item]=job;now=item.at;
          if(item.interval)item.at+=item.interval;
          else tasks.delete(key);
          item.fn(now);
        }
        now=end;
      }};


    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^yume_wo_mitandakedosa:play-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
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

  const ids=[];
  const buckets=()=>page.evaluate(()=>readAll('buckets'));
  async function begin(name,time,replay=false,hide=false){
    const proof=await page.evaluate(({name,time,replay,hide})=>{
      window.at=time;
      const count=marks.length;
      document.getElementById('playerNameInput').value=name;
      document.getElementById(replay?'restartButton':'startButton').click();
      countClock.advance(3499);
      if(marks.length!==count||!inspectRun().state.countingDown)throw Error('early survival start');
      // Simulate a throttled final timer firing before visibilitychange is delivered.
      if(hide)Object.defineProperty(document,'hidden',{configurable:true,value:true});
      countClock.advance(1);
      const hiddenCount=marks.length-count;
      if(hide){
        window.at=time+2010;
        Object.defineProperty(document,'hidden',{configurable:true,value:false});
        for(let i=0;i<2;i++)document.dispatchEvent(new Event('visibilitychange'));
      }
      if(!document.getElementById('gameScreen').classList.contains('active')||
        !inspectRun().state.running||marks.length!==count+1)throw Error('survival not active');
      return [hiddenCount,marks[count]];
    },{name,time,replay,hide});
    const [added,mark]=proof;
    assert.equal(added,hide&&after?0:1);
    assert.deepEqual(mark,{id:mark.id,key:slug+':play-start-handoff:v1:'+mark.id,startedAt:hide&&after?next:time,legacyAttempted:false});
    ids.push(mark.id);
    if(staged)await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===ids.length,'staged '+ids.length);
    return mark.id;
  }
  async function finish(){
    const result=await page.evaluate(()=>{
      const count=marks.length;
      countClock.advance(60100);
      if(marks.length!==count)throw Error('recount in survival');
      const r=inspectRun().lastResult;
      return [r.resultType,r.score,r.survivalSeconds];
    });
    assert.deepEqual(result,['clear',6000,60]);
  }
  await open(first);
  await begin('A',first);await finish();
  await poll(()=>page.evaluate(()=>inspectRun().lastResult.deliveryKey==='sendFailed'&&inspectRun().lastResult.rankingState==='ready'),'legacy score ACK lost');
  assert.deepEqual(of(score).map(s=>s.body),[request]);
  assert.equal(of(score)[0].reply[0].accepted,true);
  // Open the saved result under a different home name. Never replay an unkeyed score.
  assert.deepEqual(await page.evaluate(()=>{
    const key='yume_mitandakedosa_result_v1',saved=localStorage.getItem(key);
    document.getElementById('finishButton').click();
    document.getElementById('playerNameInput').value='Other';
    document.getElementById('restoreResultButton').click();
    const r=inspectRun().lastResult;
    return [r.deliveryKey,r.participation.name,r.score,localStorage.getItem(key)===saved,JSON.parse(saved).delivery,marks.length];
  }),['restored','A',6000,true,'uncertain',1]);
  await poll(()=>page.evaluate(()=>inspectRun().lastResult.rankingState==='ready'),'read only');
  await begin('',edge-10,true,true);await finish();
  assert.equal(await page.evaluate(()=>inspectRun().lastResult.deliveryKey),'anonymous');
  await poll(()=>page.evaluate(()=>inspectRun().lastResult.rankingState==='ready'),'guest read');
  assert.deepEqual(await page.evaluate(()=>{
    const record=JSON.parse(localStorage.getItem('yume_mitandakedosa_result_v1_archive_1'));
    return [record.participation.name,record.result.score,record.delivery];
  }),['A',6000,'uncertain']);
  await begin('A',next+500,true);
  await page.evaluate(()=>document.getElementById('retireButton').click());
  assert.equal(await page.evaluate(()=>inspectRun().lastResult.resultType),'retire');
  await poll(()=>page.evaluate(()=>inspectRun().lastResult.rankingState==='ready'),'retire read');
  assert.equal(new Set(ids).size,3);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
  assert.equal(of(batch).length,0);
  const saved=await buckets();
  const prior=saved.find(r=>r.day===yesterday),later=saved.find(r=>r.day===today);
  assert.equal(saved.length,2);
  assert.deepEqual([prior.total,prior.mode,prior.due],[priorTotal,'default',firstDue]);
  assert.deepEqual([later.total,later.producer,later.due],[laterTotal,prior.producer,next+60000+(after?0:500)]);
  const packet=r=>({p_producer_id:r.producer,p_game_slug:r.slug,p_play_day:r.day,p_total:r.total});
  await tick(firstDue-1);assert.deepEqual(await attempts(batch),[]);
  await tick(firstDue);
  const lookup=async key=>(await buckets()).find(r=>r.key===key);
  await poll(async()=>(await lookup(prior.key)).attempts===1,'lost ACK');
  const failed=await lookup(prior.key),due=failed.due;
  assert.equal(failed.ack,0);assert.ok(due>=firstDue+90000&&due<firstDue+95000);
  assert.deepEqual(await attempts(batch),[firstDue]);
  assert.deepEqual(await total(),priorTotal);
  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.clients?.some(c=>c.ready())),'pending client after OFF');
  await tick(due-1);assert.deepEqual(await attempts(batch),[]);
  await tick(due);
  // At the shared cooldown deadline today's original due sorts before the delayed retry.
  await poll(async()=>(await lookup(later.key)).ack===laterTotal,'today accepted');
  assert.equal((await lookup(failed.key)).ack,0);
  assert.deepEqual(await total(),3);
  await tick(due+59999);assert.deepEqual(await attempts(batch),[due]);
  await tick(due+60000);
  await poll(async()=>(await lookup(failed.key)).ack===priorTotal,'confirmed replay');
  assert.deepEqual(await attempts(batch),[due,due+60000]);
  assert.deepEqual(of(batch).map(e=>e.body),[packet(prior),packet(later),packet(prior)]);
  const v1=await begin('A',due+60000);
  await page.evaluate(()=>document.getElementById('retireButton').click());
  assert.equal(await page.evaluate(()=>inspectRun().lastResult.resultType),'retire');
  await poll(()=>page.evaluate(()=>inspectRun().lastResult.rankingState==='ready'),'legacy retire read');
  assert.equal(new Set(ids).size,4);
  assert.ok(reads.length>0);for(const read of reads)assert.deepEqual(read,{p_game_slug:slug,p_limit:30});
  const shadow='chameleonjp-lab:play-start-retained:v2:'+v1;
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow),'V1 pending');
  await tick(due+119999);assert.deepEqual(await attempts(legacy),[]);
  await tick(due+120000);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow),'V1 accepted');
  assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:v1,p_game_slug:slug}]);
  assert.deepEqual(await attempts(legacy),[due+120000]);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice(0,-1).sort());
  assert.deepEqual(of(score).map(e=>e.body),[request]);
  assert.equal(of(batch).length,3);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.equal(await total(),4);
  assert.equal(await range(today),laterTotal+1); // V1 has only server receipt time.
  assert.equal(await range(yesterday),priorTotal);
  assert.deepEqual(await rows('select play_id from private.lab_counted_starts_v1'),[{play_id:v1}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:request.p_score}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'A',best_score:request.p_score,play_count:1}]);
  // Negative control: the same wire payload has no idempotency key. Undo the deliberate second score.
  await db.exec('begin');
  try{
    await db.query('select * from public.submit_score($1,$2,$3,$4)',[request.p_display_name,slug,request.p_score,request.p_client_version]);
    assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
    assert.equal(await total(),4);
  }finally{await db.exec('rollback')}
  assert.equal(await scalar('select count(*)::int from public.score_runs'),1);
  assert.equal(await policy(false),true);
  console.log(engine,slug,priorTotal+'+'+(laterTotal+1),'starts; one named legacy score; replay rollback control.');
}finally{await browser?.close();await db.close()}
