// node scripts/test-suiteki-receiver-browser.mjs <suitekicatch> chromium|webkit before|after
// Main 257ea201c918ac5a32e5f810d0bf19bd8cd365cd, Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: 354f971239102be6bb70b5e00260c1d4ace518e6.
// Runtime HTML. Manual countdown ticks + RAF, simulated visibility and game-clock timeout.
// Unconfigured shipped ranking checked first. Later only: SDK test double + isolated SQL.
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
  "game/audio.js": "d553768b8f48d6cef70e45b65511083268e8a055cc3fa4c71a9ee3bc1f91a282",
  "game/i18n.js": "dc8c4da05da1e68e2c8b6a8e44c4565ea9524a1f7923307435ceb84b51a597ec",
  "game/languages.js": "a57ef0fb7e0672a20db890ff3df8e3a1de0388e67712c7b3964dc37ce29b5484",
  "game/normal-score-ack8.js": "8e3195b4d8e9980adb121bf04d3886807da2d1aee5dc733fc8a37a0465041111",
  "game/index.html":after?'29c8644d01cd6a956fbf4a43bded5434102d855f3f5fe7ade3bb4f794bd568e8':'990a30895ae3a66b1372cf3081f87661cd5cd489c55e469639d61819bae46e14',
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
assert.ok(process.argv[2], 'supply the local Suiteki root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://puzzle.invalid',home=origin+'/suitekicatch/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
  .replaceAll('https://twitter.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-puzzle-only');
assert.doesNotMatch(game,/cdn\.jsdelivr|supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

assert.ok(game.includes('const SUPABASE_PUBLISHABLE_KEY = "ここにPublishable keyを入れる";'));
assert.ok(game.includes('createPlayStartHandoff(window, { batchEnabled:false })'));
const slug='suiteki_catch',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_game_slug p_play_day p_total'],
  [score,'p_display_name p_game_slug p_score p_client_version']]);
const db=await PGlite.create();
const rows=async(q,v)=>(await db.query(q,v)).rows;
const scalar=async(q,v)=>Object.values((await rows(q,v))[0]??{})[0];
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
  await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order,top_ranking_type) values($1,true,'shared','desc','first')",[slug]);
  await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
  const total=()=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const range=day=>scalar(`select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2`,[day,slug]);
  assert.equal(await total(),0);

  const request={p_display_name:'A',p_game_slug:slug,p_score:4,p_client_version:'suiteki-catch-v1'};
  const prefix='suitekicatch:play-start-handoff:v1:',first=edge-65000,next=edge+1000;

  const startIndex=game.indexOf('function beginCountdown()'), endIndex=game.indexOf('function getSupabaseClient()');
  assert.ok(startIndex>=0&&endIndex>startIndex);
  const instrumented=(game.slice(0,startIndex)+game.slice(startIndex,endIndex)
    .replaceAll('window.setTimeout(', 'window.captureTick(')+game.slice(endIndex))
    .replace('requestAnimationFrame(animateDrop)','window.captureFrame(animateDrop)')
    .replace('function getSupabaseClient() {',`function getSupabaseClient() {
      if(window.disposableRanking)return window.supabase.createClient();
    `)
    .replace('        handleOnlineResult(result);','        window.settled=handleOnlineResult(result);')
    .replace('      els.nameInput.value = readSavedPlayerName();',`      window.suiteki={
        state:()=>[gameActive,els.retireBtn.disabled,latestResult?.status,latestResult?.seconds,els.supabaseStatus.dataset.i18n,onlineResultInfo],
        settle:()=>commonPlayStartHandoff.flush()
      };els.nameInput.value = readSavedPlayerName();`);
  modules.set(shared+'play-start.js',modules.get(shared+'play-start.js')+'\nwindow.readiness=()=>startupJournalChecked&&!legacyBusy;');
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);

  const reads=[];
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:instrumented});
        if(modules.has(file)){
          const js=modules.get(file);
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&(url===api+'get_best_score_ranking'||url===api+'get_first_try_ranking')){reads.push(req.postDataJSON());return await r.fulfill({json:[]})}
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});


      if((name===score||name===legacy)&&of(name).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    Object.defineProperty(performance,'now',{configurable:true,value:()=>window.at});
    window.network=false;
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>window.network});
    window.cover=false;
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.cover});
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.cover?'hidden':'visible'});
    window.flip=hidden=>{window.cover=hidden;document.dispatchEvent(new Event('visibilitychange'))};
    window.captureTick=(fn,n)=>{if(n!==1000)throw Error('tick');window.step=fn;return 0};
    window.captureFrame=()=>0;
    window.supabase={createClient:()=>({rpc:async(fn,body)=>{
      const r=await fetch('/rest/v1/rpc/'+fn,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      return r.ok?{data:await r.json()}:{error:new Error('lost ACK')};
    }})};
    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^suitekicatch:play-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
        marks.push({key:k,id:k.split(':').pop(),...JSON.parse(v)});
      return save.call(this,k,v);
    };
    window.fired=[];
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  const act=f=>page.evaluate(f);
  const read=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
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


  await page.goto(home+'?t='+first);
  const click=id=>page.evaluate(id=>document.getElementById(id).click(),id);
  const state=()=>act(()=>suiteki.state());
  const retry='chameleonjp-lab:play-start-legacy-retry:v2';
  const shadow='chameleonjp-lab:play-start-retained:v2:';
  const ids=[];
  async function start(id,t,hide=false){
    await click(id);
    await page.evaluate(time=>{window.at=time;step();step();step()},t);
    assert.deepEqual((await state()).slice(0,2),[false,true]);
    assert.equal(await act(()=>marks.length),ids.length);
    if(hide){
      await act(()=>{flip(true);step()});
      assert.deepEqual((await state()).slice(0,2),after?[false,true]:[true,false]);
      assert.equal(await act(()=>marks.length),after?0:1);
      await page.evaluate(time=>{window.at=time;flip(false);flip(false)},next);
    }else await act(()=>step());
    assert.deepEqual((await state()).slice(0,2),[true,false]);
    const receipts=await act(()=>marks);
    assert.equal(receipts.length,ids.length+1);
    const uuid=receipts.at(-1).id,startedAt=hide&&after?next:t;
    assert.deepEqual(receipts.at(-1),{id:uuid,key:prefix+uuid,startedAt,legacyAttempted:true});
    ids.push(uuid);
    if(hide){
      assert.equal((await read(prefix+uuid)).startedAt,startedAt);
      await act(()=>{window.network=true;window.dispatchEvent(new Event('online'))});
    }
    await act(async()=>{await suiteki.settle();await suiteki.settle()});
    await poll(async()=>!await read(prefix+uuid)&&(await read(shadow+uuid))?.time===startedAt&&await act(()=>window.readiness?.()),'legacy promotion');
  }
  const finish=async(ms,retire=false)=>page.evaluate(async({ms,retire})=>{
    window.at+=ms;
    if(retire)document.getElementById('retireBtn').click();
    else document.getElementById('tapLayer').dispatchEvent(new Event(window.PointerEvent?'pointerdown':'mousedown',{bubbles:true,cancelable:true}));
    await window.settled;
    return suiteki.state().slice(2,5);
  },{ms,retire});
  await act(()=>{document.getElementById('nameInput').value='A'});
  await start('startBtn',first,true);
  // Actual missing-key guard with online navigator: no score request, not an accepted score.
  assert.deepEqual(await finish(10),after?['fail',1,'submitUnconfirmed']:['clear',65,'submitUnconfirmed']);
  assert.equal(of(score).length,0);assert.equal(reads.length,0);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),0);
  const wake=t=>page.evaluate(t=>{window.at=t;window.dispatchEvent(new Event('online'))},t);
  const times=[];
  async function dispatch(i,id){
    const {due}=await read(retry);
    if(i===0)assert.equal(due,next+60000);
    else if(i===1)assert.ok(due>=times[0]+90000);
    else assert.equal(due,times[i-1]+60000);
    assert.ok(await act(()=>window.at)<due);
    await wake(due-1);
    assert.equal(of(legacy).length,i);
    assert.equal((await read(shadow+id)).id,id);
    await wake(due);times.push(due);
    await poll(async()=>of(legacy).length===i+1&&await act(()=>window.readiness()),'legacy attempt '+i);
    assert.equal(Boolean(await read(shadow+id)),i===0);
    assert.equal(of(legacy)[i].body.p_play_id,id);
    assert.equal(of(legacy)[i].reply,true);
    assert.equal(await total(),Math.max(i,1));
  }
  await dispatch(0,ids[0]);

  // Separate counterfactual. No credentials are injected; only a local SDK stand-in is supplied.
  await act(()=>{window.disposableRanking=true});
  await start('retryBtn',times[0]+4000);
  assert.deepEqual(await finish(4000,true),['retire',4,'submitUnconfirmed']);
  assert.deepEqual(of(score).map(r=>r.body),[request]);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),1);
  await click('firstRankingRetry');
  await poll(()=>reads.length===3,'retry a ranking read only');
  assert.equal(of(score).length,1);
  await start('retryBtn',times[0]+12000);
  await act(()=>{window.at+=65000});
  assert.equal((await state())[0],true,'elapsed time alone does not clear');
  assert.deepEqual(await finish(0),['clear',65,'submitSuccess']);
  const stats=(await state())[5];
  assert.deepEqual([stats.firstScore,stats.bestScore,stats.playCount],[4,65,2]);
  assert.deepEqual(of(score).map(r=>r.body),[request,{...request,p_score:65}]);
  await click('endBtn');
  await act(()=>{document.getElementById('nameInput').value=''});
  await start('startBtn',times[0]+81000);
  assert.deepEqual(await finish(1000),['fail',1,'anonymousResult']);
  assert.equal(new Set(ids).size,4);assert.equal(await total(),1);
  for(const [index,id] of ids.entries())await dispatch(index+1,id);
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n).map(([,t])=>t),legacy),times);
  assert.equal(of(score).length,2);assert.equal(of(batch).length,0);
  assert.deepEqual(errors,[]);
  assert.equal(await total(),4);
  // V1 stores the server receipt day, not the original JST day preserved on the device.
  assert.equal(await range(today),4);
  assert.equal(await range(yesterday)??0,0);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select score from public.score_runs order by id'),[{score:4},{score:65}]);
  assert.deepEqual(await rows('select display_name,first_score,best_score,play_count from public.game_scores'),[{display_name:'A',first_score:4,best_score:65,play_count:2}]);
  // Negative control: the same wire payload has no idempotency key. Undo the deliberate third score.
  await db.exec('begin');
  try{
    await db.query('select * from public.submit_score($1,$2,$3,$4)',[request.p_display_name,slug,request.p_score,request.p_client_version]);
    assert.equal(await scalar('select count(*)::int from public.score_runs'),3);
    assert.equal(await total(),4);
  }finally{await db.exec('rollback')}
  assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
  console.log(engine,slug,after,4,'starts; shipped ranking unavailable; SDK-only: two named legacy scores incl retirement; replay rollback control.');
}finally{await browser?.close();await db.close()}
