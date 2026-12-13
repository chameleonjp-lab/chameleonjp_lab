// node scripts/test-iroate-receiver-browser.mjs <iroate> chromium|webkit before|after
// iroate #24 b6773f22e1439b904a48a372beec71a478f7941d / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: a9a6e872905b072a48032f6b57649b446e94f542.
// Pinned body + CSS without external references/scripts. Real screen transition,
// first question, DOM answer listeners, scoring and receipt queues. Synthetic
// clicks, visibility, timer and SDK; no localization, sound, result art, best
// storage or leaderboard reads. This is not a full UI or live rollout test.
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
  'game/index.html':'b1c0ae0b7ee126a051b5d4a419c1c28ac74dd371af239050cf90d3dd6efaf9e8',
  'game/styles.css':'09441b4398d4f6c546f4382ee5483103e1d48197799e580cb60a6fa67fd16ad9',
  'game/js/game.js':after?'706ba931ee0e6483be294fa9ea9f157bf78542c7ff7812451ec4f2abeac4517b':'3cdc8b07907fb5d9b72c7ba92cf11423761c6b437ff9294e9178f83a630f3c27',
  'game/js/engine.js':'f4de381263c011e94216ceffee349802be96df52890277ccb6aa5d612714ba04',
  'game/js/guest-plays.js':'c709d9a81aa8a8661e4c004cfc6109a2d853964394e248dee1369857a2bd40fb',
  'game/js/score-queue.js':'3cc030e00268305b0f0f1f5453d9d6c9f7e7dba9d3cd6907899f5fa7b77e7f4c',
  'game/js/lab-start-capture.js':'c6c6c8de633b61385aacfb4f34cf6a0b7572a28bc89eeb2b923147b580946347',
  'game/supabase/migrations/20261031023641_iroate_guest_play_count.sql':'bb2ccf8fd529e683d3338e1669d4c9a73b7f4bf95eb144cc0bde4fe752846d53',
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
assert.ok(process.argv[2], 'supply the local Iroate root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://puzzle.invalid',home=origin+'/iroate/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
const modules=new Map();
const off='const BATCH_MODES = Object.freeze({});';
assert.equal(files['play-start.js'].split(off).length,2);
for(const [path,source] of Object.entries(files)){
  if(path==='game/js/game.js'||!/\.m?js$/.test(path))continue;
  const js=source.replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
    .replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
  assert.doesNotMatch(js,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
  modules.set(path.startsWith('game/')?home+path.slice(5):shared+path,js);
}

const game=files['game/js/game.js'];
function cut(a,b){
  const i=game.indexOf(a),j=game.indexOf(b,i+1);
  assert.ok(i>=0&&j>i,a);return game.slice(i,j);
}
const script=[
  ...['engine','score-queue','guest-plays','lab-start-capture'].map(s=>modules.get(home+'js/'+s+'.js').replace(/^export /gm,'')),
  `const noop=()=>{},soundEffects={play:noop,handleVisibility:noop},getLanguage=()=> 'ja';
  const languageSelect=document.getElementById('language-select'),clearResultImage=noop;
  const resetRankingUi=noop,renderRankingSummary=noop,translate=s=>s,
    hideToast=noop,setResultActionsDisabled=noop,renderResult=noop,updateBestTimeDisplay=noop,loadRankings=noop,
    updateShareLinks=noop,colorName=id=>id,getBestTime=()=>null,saveBestTime=()=>true,savePlayerName=noop,
    buildRankingErrorText=()=>'';
  const setTranslatedText=(el,s)=>el.textContent=s;
  const getSupabaseClient=()=>({rpc:(name,body)=>({abortSignal:()=>wire(name,body)})});
  let nextTick,ms=0;
  const fakeWindow={addEventListener:globalThis.addEventListener.bind(globalThis),
    setTimeout(fn,n){if(n!==1000)throw Error('countdown cadence');nextTick=fn;return 1;}};
  const performance={now:()=>ms},requestAnimationFrame=()=>1,cancelAnimationFrame=noop;`,
  cut('let currentScreen','const BEST_TIME_STORAGE_KEY'),
  cut('const GAME_SLUG','const PUBLIC_URL'),cut('const scoreQueue =','const screens'),
  cut('const screens','function getSavedPlayerName'),
  cut('function renderColorButtons','function getElapsedSeconds'),
  cut('function beginStartFlow','function getSupabaseClient'),
  cut('function onScoreQueueChange','function renderRankingSummary'),
  cut('function getElapsedSeconds','function buildShareText').replaceAll('window.setTimeout(tick','fakeWindow.setTimeout(tick'),
  cut("document.addEventListener('visibilitychange'", "document.addEventListener('click'"),
  cut('startButton.addEventListener("click", beginStartFlow);','rulesButton.addEventListener('),
  cut('retryButton.addEventListener("click", beginStartFlow);','resultTitleButton.addEventListener('),
  cut('retireButton.addEventListener("click", retireGame);','copyResultButton.addEventListener('),
  `function firstQuestion(){
    if(!screens.game.classList.contains("screen-active")||questionCount.textContent!=='1 / 20'||
      !displayWord.textContent||!displayWord.style.color||!displayWord.getClientRects().length||
      colorGrid.children.length!==COLORS.length||!isGameActive)throw Error('first question unavailable');
  }
  globalThis.probe={
    begin(name,hide){
      playerNameInput.value=name;
      const control=currentScreen==='title'?startButton:retryButton;
      control.click();control.click();nextTick();nextTick();
      if(currentScreen!=='countdown'||countdownNumber.textContent!=='1')throw Error('too early');
      if(hide)Object.defineProperty(document,'hidden',{configurable:true,value:true});
      nextTick();
      if(currentScreen==='game')firstQuestion();
      else if(displayWord.getClientRects().length)throw Error('question shown before start');
      return currentScreen;
    },
    resume(){
      Object.defineProperty(document,'hidden',{configurable:true,value:false});
      for(let i=0;i<2;i++)document.dispatchEvent(new Event('visibilitychange'));
      firstQuestion();return [currentScreen,guestStartId];
    },
    finish(){
      const kinds={meaning:0,color:0};
      for(const q of currentQuestions){
        const answer=Array.from(colorGrid.children).find(b=>b.dataset.color===q.correctColorId);
        if(!answer?.getClientRects().length||answer.disabled)throw Error('answer unavailable');
        ms+=100;kinds[q.type]++;answer.click();
      }
      return [kinds,latestResultScore,scorePlay.id];
    },
    retire(){retireButton.click();return [resultState.retired,scorePlay?.id??null];},
    retry:()=>guestPlays.retry(),drain:()=>scoreQueue.drain(),status:()=>rankingStatus.textContent,
    captured:()=>Array.from({length:localStorage.length},(_,i)=>localStorage.key(i))
      .filter(k=>k.startsWith('chameleonjp-lab:play-start:v1:')).map(k=>JSON.parse(localStorage.getItem(k)))
  };`
].join('\n');
assert.doesNotMatch(script,/supabase\.co|sb_publishable|github\.io|chameleonjp\.com/);

const slug='iroate',slugs=[slug];
const guest='start_iroate_guest_play_v1';
const legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score_once_shared_v1';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[guest,'p_start_id p_game_slug p_client_version'],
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
  // Replace the empty date-only fixture with the original guest table + RPC.
  // No historical stats rewrite; the actual Lab reader is loaded below.
  const migration=files['game/supabase/migrations/20261031023641_iroate_guest_play_count.sql'];
  const a=migration.indexOf('create table private.iroate_guest_plays_v1'),b=migration.indexOf('-- Keep the existing named-player');
  assert.ok(a>0&&b>a);
  await db.exec('drop table private.iroate_guest_plays_v1; alter table private.game_play_sessions add start_id uuid;');
  await db.exec(migration.slice(a,b));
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
  }
  const counts=async(day)=>Promise.all(slugs.map(slug=>day?
    scalar(`select coalesce((select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2),0)`,[day,slug]):
    scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug])));
  assert.deepEqual(await counts(),[0]);

  const requests=[],of=n=>requests.filter(q=>q.name===n);
  const transport=async(name,body)=>{
    assert.ok(calls.has(name));
    const data=await receive(name,body);
    requests.push({name,body,data});
    return name!==legacy&&of(name).length===1?{error:{message:'lost after commit'}}:{data};
  };
  const start=edge-1000,active=edge+2000,first=after?active:start;
  const guestKey='iroate.guest-start.v1.',scoreKey='iroate:score-pending:v1:';

  browser=await ({chromium,webkit})[engine].launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const errors=[];
  let release;
  const gate=new Promise(done=>{release=done});
  // Observe startup only; retain the sender's actual eligibility check and lock.
  const entry=shared+'play-start.js';
  modules.set(entry,modules.get(entry)+'\nwindow.v1Ready=()=>startupJournalChecked&&!legacyBusy;');
  const html=files['game/index.html'];
  const body=html.slice(html.indexOf('<body>'),html.indexOf('<script')).replace(/href="[^"]*"/g,'');
  const shell='<!doctype html><meta charset="utf-8"><style>'+files['game/styles.css']+'</style>'+body+'</body>';
  assert.doesNotMatch(shell,/<script|https?:|ws[s]?:|@import|url\(/i);
  await ctx.routeWebSocket('**/*',socket=>{errors.push('blocked WebSocket');return socket.close();});
  await ctx.route('**/*',async route=>{
    const r=route.request(),url=r.url();
    try {
      if(r.method()==='GET'&&url===home)return await route.fulfill({contentType:'text/html',body:shell});
      if(r.method()==='GET'&&url.startsWith(shared)&&modules.has(url)){
        if(url===shared+'play-start.js')await gate; // delayed common module; guest + score may commit first
        return await route.fulfill({contentType:'application/javascript',body:modules.get(url)});
      }
      if(r.method()==='POST'&&url===api+legacy){
        const {data}=await transport(legacy,r.postDataJSON());
        return await route.fulfill({json:data});
      }
      throw Error('unexpected request '+url);
    }catch(e){errors.push(String(e));await route.abort().catch(()=>{});}
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.exposeFunction('wire',transport);
  await page.addInitScript(url=>{
    const native=window.fetch.bind(window);
    window.v1Times=[];
    window.fetch=(...args)=>{
      if((args[0]?.url??String(args[0]))===url)window.v1Times.push(Date.now());
      return native(...args);
    };
  },api+legacy);
  await page.goto(home);
  const act=fn=>page.evaluate(fn);
  const time=t=>page.evaluate(t=>{window.at=t;Date.now=()=>window.at},t);
  const read=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
  const poll=async(test,label)=>{
    const deadline=Date.now()+12500;
    while(!await test()){
      assert.deepEqual(errors,[]);
      if(Date.now()>deadline)throw Error(label);
      await new Promise(r=>setTimeout(r,25));
    }
  };
  await time(start);
  await page.evaluate(src=>new Function(src)(),script);

  assert.equal(await act(()=>probe.begin('',true)),after?'countdown':'game');
  assert.equal((await act(()=>probe.captured())).length,after?0:1);
  await time(active);
  const [screen,id]=await act(()=>probe.resume());assert.equal(screen,'game');
  await act(()=>probe.retry());
  const held=await read(guestKey+id);
  assert.equal(held.startId,id);assert.equal(of(guest).length,1);
  assert.equal(of(guest)[0].data.duplicate,false);
  assert.deepEqual(await act(()=>probe.retire()),[true,null]);
  assert.equal(of(score).length,0);
  await time(active+1000);
  assert.equal(await act(()=>probe.begin('A')),'game');
  const [kinds,value,uuid]=await act(()=>probe.finish());
  assert.deepEqual(kinds,{meaning:10,color:10});assert.equal(value,200);
  await poll(async()=>(await read(scoreKey+uuid))?.state==='pending'&&of(score).length===1,'lost score response');
  assert.equal((await read(scoreKey+uuid)).state,'pending');
  assert.equal(of(score).length,1);
  await time(active+4000);
  assert.equal(await act(()=>probe.begin('B')),'game');
  const [retired,other]=await act(()=>probe.retire());assert.ok(retired&&other!==uuid);
  const message=await act(()=>probe.status());
  await act(()=>probe.drain());
  assert.equal(await act(()=>probe.status()),message);
  assert.equal((await read(scoreKey+uuid)).state,'submitted');
  assert.deepEqual(of(score).map(q=>q.data[0].was_duplicate),[false,true]);
  assert.deepEqual(of(score)[0].body,of(score)[1].body);
  assert.equal(of(score)[0].body.p_display_name,'A');
  const captures=(await act(()=>probe.captured())).sort((a,b)=>a.time-b.time);
  assert.equal(captures[0].id,id);
  assert.deepEqual(captures.map(c=>[c.slug,c.time]),[first,active+1000,active+4000].map(t=>[slug,t]));
  assert.equal(new Set([...captures.map(c=>c.id),uuid,other]).size,5);
  assert.ok(held.retryAt>=first+15000);
  await time(held.retryAt-1);await act(()=>probe.retry());assert.equal(of(guest).length,1);
  await time(held.retryAt);await act(()=>probe.retry());
  assert.equal(await read(guestKey+id),null);
  assert.deepEqual(of(guest).map(q=>[q.data.start_id,q.data.duplicate]),[[id,false],[id,true]]);
  assert.equal(of(guest)[0].data.play_id,of(guest)[1].data.play_id);
  assert.deepEqual(await counts(),[0]); // isolated counted-start reader: neither a score nor guest RPC increments it

  release();
  const key='chameleonjp-lab:play-start-legacy-retry:v2';
  // The three game receipts exist before the module arrives. At handoff,
  // wakeCapturedStart reserves its *first* minute while startup checks IDB.
  // A frozen Date.now() must move past this initial deadline, not just retries.
  await poll(async()=>await act(()=>window.v1Ready?.())&&!!await read(key),'initial V1 handoff');
  const initial=await read(key);
  assert.deepEqual(initial,{due:held.retryAt+60000,attempts:0,initial:true});
  const dueTimes=[];
  for(const [i,c] of captures.entries()){
    const k='chameleonjp-lab:play-start:v1:'+c.id;
    const {due}=await read(key);
    assert.equal(due,initial.due+60000*i);
    await time(due-1);await act(()=>window.dispatchEvent(new Event('online')));
    assert.deepEqual(await act(()=>window.v1Times),dueTimes);
    assert.equal(of(legacy).length,i);
    assert.equal((await read(k)).id,c.id);
    await time(due);await act(()=>window.dispatchEvent(new Event('online')));
    await poll(async()=>of(legacy).length===i+1&&!await read(k),'missing V1 ACK '+i);
    await poll(()=>act(()=>window.v1Ready()),'settle V1 '+i);
    dueTimes.push(due);
    assert.deepEqual(await act(()=>window.v1Times),dueTimes);
    assert.deepEqual(of(legacy)[i].body,{p_game_slug:slug,p_play_id:c.id});
    assert.equal(of(legacy)[i].data,true);
  }
  assert.deepEqual(errors,[]);
  assert.equal(of(guest).length,2);assert.equal(of(score).length,2);

  assert.deepEqual(await counts(),[3]);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),1);
  assert.equal(await scalar('select count(*)::int from private.iroate_guest_plays_v1'),1);
  assert.deepEqual(await counts(yesterday),[0]);assert.deepEqual(await counts(today),[3]);
  console.log({engine,after,receipts:3,guest:1,score:1,version:'V1 receipt day only; no historical migration'});
}finally{await browser?.close();await db.close()}
