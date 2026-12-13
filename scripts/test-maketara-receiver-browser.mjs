// Node 24: node scripts/test-maketara-receiver-browser.mjs <maketara_omaenoseidakara> chromium|webkit before|after
// Maketara #19 8c8a2d2488a6c31937d13ff3ee14c015cf7f4a60 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: #20 fbebf1f6e7500f5e033f0139062c225f1c0f2722.
// Start with staged handoff + common flag in memory only. Reopen both OFF.
// Virtual game clock and hidden events; actual stop handlers and repeated onBalk() calls instead of waiting 15 turns per pitch. No release switch.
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
  "game/index.html":after?'293b1f843f930ab29f17d8b0163d45947f002f6eb0f2143602f8e042488a2092':'669380c1ab1cff345849bf05bbfdae713258efa647f403f92b90beb528773cc3',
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
assert.ok(process.argv[2], 'supply the local Maketara root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://ball.invalid',home=origin+'/maketara_omaenoseidakara/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const durable='const MAKETARA_DURABLE_START_HANDOFF=false;';
assert.equal(raw.split(durable).length,2);
const game=raw
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-ball-only');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='maketara_omae_no_sei_dakara',slugs=[slug];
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
    await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','desc')",[slug]);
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
  const payload={p_game_slug:slug,p_display_name:'Ace',p_client_version:'v1.0.0-full-20260610-v18'};
  const named=[-9999,-9999].map(p_score=>({...payload,p_score}));
  const priorTotal=after?3:2;
  function makeClock(){
    let now=0,id=0;
    const timers=new Map();
    return {now:()=>now,later(fn,ms){timers.set(++id,{fn,due:now+ms});return id},cancel:i=>timers.delete(i),
      advance(ms){
        const stop=now+ms;
        while(timers.size){
          const [key,task]=[...timers].sort((a,b)=>a[1].due-b[1].due)[0];
          if(task.due>stop)break;
          timers.delete(key);now=task.due;task.fn();
        }
        now=stop;
      }};
  }
  // Intercept only pitch-stage and countdown timers; preserve actual start storage and result handlers.
  const block=game.slice(game.indexOf(after?'function afterStop(':'function onStop('),game.indexOf(durable));
  assert.ok(block.includes('function runCountdown'));
  const instrumented=game.replace(block,()=>block.replaceAll('setTimeout(','turnClock.later(')
    .replaceAll('clearTimeout(','turnClock.cancel(').replaceAll('performance.now()','turnClock.now()'))
    .replace('function boot(){',`window.fixture={onBalk,state:()=>state,result:()=>lastResult,phase:()=>resultRankingView.phase,
      spinning:()=>spinning,duplicate:()=>submitScoreOnce(lastResult,false),settleStartup:()=>maketaraHandoff.pump()};
    function boot(){`);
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
        if(file===home)return await r.fulfill({contentType:'text/html',body:staged?instrumented.replace(durable,durable.replace("false","true")):instrumented});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({maketara_omae_no_sei_dakara:["default"]});');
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

      // Existing HTTP-only false success is an observed limitation, not proof of a valid ranking ACK.
      if(name===score&&of(score).length===2)return await r.fulfill({json:[{accepted:false}]});
      if(name===batch&&of(batch).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const first=edge-15000,next=edge+2000,firstDue=first+60000;
  await ctx.addInitScript('window.turnClock=('+makeClock.toString()+')();');
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.marks=[];
    window.startDiagnostics=[];
    for(const event of ['maketara-start-warning','chameleon-start-warning']) window.addEventListener(event,e=>startDiagnostics.push(e.detail?.code));
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^maketara-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
        marks.push({key:k,hidden:document.hidden,...JSON.parse(v)});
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
    throw Error('timeout waiting for '+label+'; '+errors.join(',')+'; '+JSON.stringify(await page.evaluate(()=>({visible:document.visibilityState,hidden:document.hidden,clients:window.clients?.length??0,diagnostics:window.startDiagnostics,queue:Object.keys(localStorage).filter(k=>k.includes('start')).map(k=>k.split(':').slice(0,-1).join(':'))}))));
  }
  const tick=t=>page.evaluate(async t=>{window.at=t;await Promise.all(clients.map(c=>c.run()))},t);
  const attempts=name=>page.evaluate(n=>fired.filter(([k])=>k===n).map(([,t])=>t),name);
  const buckets=()=>page.evaluate(()=>readAll('buckets'));
  const ids=[];
  async function play(kind,time){
    const result=await page.evaluate(({kind,time,after})=>{
      window.at=time;
      const click=id=>document.getElementById(id).click(),advance=turnClock.advance;
      const check=(cond,label)=>{if(!cond)throw Error(label)};
      const hide=hidden=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
        document.dispatchEvent(new Event('visibilitychange'));
      };
      const n=marks.length;
      if(kind==='first'||kind==='guest'||kind==='retire'){
        if(kind==='guest')click('resultHomeBtn');
        click('editNameBtn');document.getElementById('nameInput').value=kind==='guest'?'':'Ace';click('saveNameBtn');
        click('startBtn');
        if(!document.getElementById('storyScreen').classList.contains('hidden'))click('storySkipBtn');
      }else click('replayBtn');
      check(!document.getElementById('lineupScreen').classList.contains('hidden')&&marks.length===n,'lineup');
      click('matchStartBtn');click('matchStartBtn');
      if(kind==='first'){
        advance(3070);
        check(fixture.state().mode==='countdown'&&marks.length===n,'not before the opening pitch');
        hide(true);advance(8000);
        check(marks.length===(after?0:1),'hidden gate');
        hide(false);hide(false);advance(200);
        hide(true);hide(false);
      }else advance(3270);
      const missed=!after&&kind==='race';
      check(fixture.state().mode===(missed?'spinSpeed':'spinType')&&fixture.spinning(),'opening wheel '+kind);
      check(marks.length===n+(missed?0:1),'unexpected start count');
      if(kind==='first'||kind==='retire'){
        click('retireBtn');click('retireNo');
        check(fixture.spinning()&&marks.length===n+1,'resume');
        if(kind==='first'){
          document.getElementById('wheelWrap').dispatchEvent(new Event('pointerdown',{cancelable:true}));
          check(fixture.state().mode==='lock','pending speed transition');
        }
        click('retireBtn');click('retireYes');
      }else{
        for(let j=0;j<14;j++){fixture.onBalk();click('continueBtn')}
      }
      const r=fixture.result();
      return {mark:missed?null:marks[n],summary:[r.result,r.score,r.balks,r.displayName],count:marks.length};
    },{kind,time,after});
    const retired=kind==='first'||kind==='retire';
    assert.deepEqual(result.summary,[retired?'retire':'loss',retired?null:-9999,retired?0:14,kind==='guest'?'':'Ace']);
    if(result.mark){
      const m=result.mark;ids.push(m.id);
      assert.deepEqual(m,{key:'maketara-start-handoff:v1:'+m.id,hidden:!after&&kind==='first',id:m.id,startedAt:time,...(staged?{}:{legacyOwned:true})});
    }
    assert.equal(result.count,staged?ids.length:1);
    if(staged)await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===ids.length,'staged '+ids.length);
    await poll(()=>page.evaluate(()=>fixture.phase()==='empty'),'ranking '+kind);
    if(!retired&&kind!=='guest')assert.match(await page.locator('#rankingStatus').textContent(),/ランキング登録しました/);
    await page.evaluate(()=>fixture.duplicate());
    return result.mark?.id;
  }
  await open(first);
  // Let the empty startup backup scan settle before freezing game time and
  // issuing an entire start/retire in one task. Captured starts still drain normally.
  await page.evaluate(()=>fixture.settleStartup());
  await play('first',first);
  await play('race',first);
  await play('named',first);
  await play('guest',next);
  assert.deepEqual(of(score).map(e=>e.body),named);
  assert.deepEqual(of(score).map(e=>e.reply[0].accepted),[true,true]);
  assert.equal(new Set(ids).size,priorTotal+1);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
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
  const v1=await play('retire',due+60000);
  assert.equal(new Set(ids).size,priorTotal+2);
  assert.deepEqual(reads,Array(5).fill({p_game_slug:slug,p_limit:30}));
  const shadow='chameleonjp-lab:play-start-retained:v2:'+v1;
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow),'V1 pending');
  await tick(due+119999);assert.deepEqual(await attempts(legacy),[]);
  await tick(due+120000);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow),'V1 accepted');
  assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:v1,p_game_slug:slug}]);
  assert.deepEqual(await attempts(legacy),[due+120000]);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice(0,-1).sort());
  assert.deepEqual(of(score).map(e=>e.body),named);
  assert.equal(of(batch).length,3);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.deepEqual(await counts(yesterday),[priorTotal]);
  assert.deepEqual(await counts(today),[2]);
  assert.deepEqual(await counts(),[priorTotal+2]);
  assert.deepEqual(await rows('select play_id,game_slug from private.lab_counted_starts_v1'),[{play_id:v1,game_slug:slug}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select game_slug,display_name,first_score,best_score,play_count from public.game_scores'),
    [{game_slug:slug,display_name:'Ace',first_score:-9999,best_score:-9999,play_count:2}]);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
  console.log('Maketara',after?'visible-only, replay recorded':'old hidden positive control + uncounted replay',priorTotal+'+2, two named losses -9999');
}finally{await browser?.close();await db.close()}
