// node scripts/test-hanabin-receiver-browser.mjs <local Hanabin root> chromium|webkit before|after
// Game f31bd6ed653b8f0f35fc23e5463d4c8646376513 vs 2ba783c310da6e159f59200a16ca6f24eb9ec4a4.
// Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c. No external HTTP, real users or credentials.
// GameController + GameSession (3,600 noop ticks) + real client and handoff.
// Only a retry-button DOM, no canvas, no actual background suspension. No V2.
// Common V1 sink substitutes for play-start.js/IDB; simulated clock only at handoff.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium,webkit} from 'playwright';
import {PGlite} from '@electric-sql/pglite';
const [dir,engine,variant]=process.argv.slice(2);
assert.ok(dir && ['chromium','webkit'].includes(engine) && ['before','after'].includes(variant));
const after=variant==='after';
const modules=new Map(), hash=createHash('sha256');
for(const f of `
src/audio/sound.js
src/config/ranking.js
src/config/release.js
src/config/rules.js
src/core/chain-eligibility.js
src/core/chain.js
src/core/engine.js
src/core/index.js
src/core/input-frame.js
src/core/play-curve.js
src/core/replay.js
src/core/rng.js
src/core/scoring.js
src/core/simulation.js
src/core/state.js
src/core/strategies.js
src/core/wave-generator.js
src/game/controller.js
src/game/presentation-events.js
src/game/session.js
src/game/start-backup.mjs
src/game/start-capture.js
src/game/start-handoff.mjs
src/i18n/extra-messages.js
src/i18n/index.js
src/i18n/locales/de.js
src/i18n/locales/en.js
src/i18n/locales/es.js
src/i18n/locales/fr.js
src/i18n/locales/id.js
src/i18n/locales/it.js
src/i18n/locales/ko.js
src/i18n/locales/pt-BR.js
src/i18n/locales/ru.js
src/i18n/locales/th.js
src/i18n/locales/tr.js
src/i18n/locales/vi.js
src/i18n/locales/zh-Hans.js
src/i18n/locales/zh-Hant.js
src/i18n/source-keys.js
src/input/pointer-controller.js
src/presentation/experience.js
src/ranking/client.js
src/render/canvas-renderer.js
src/render/competitive-layer.js
src/render/decorative-layer.js
src/render/firework-effects.js
src/render/particle-pool.js
src/render/quality-controller.js
src/storage/local-ranking.js
src/storage/local-storage.js
src/ui/forecast-feedback.js
src/ui/hud.js
src/ui/result-image.js
src/ui/result.js
src/ui/rules-guide.js
src/ui/screens.js
src/ui/tutorial.js
`.trim().split('\n')) {
 const data=await readFile(resolve(dir,f));
 hash.update(f+'\0').update(data).update('\0');
 modules.set('/'+f,data);
}
assert.equal(hash.digest('hex'),after?'2589266f55f949bd88bcfb5ead119882b66856bf84256482c221c247a453e195':'39f1a20412d2d4e818baa1e0e5b8a629cb92b40e57a9bccfaab52d49f0b95bf5');
const pins={
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "docs/chameleonjp-lab/sql/20260828015126_ranking_submission_contract_v1.sql": "47dd0a56623ff4c9a0168daa1385d166e9e6e8ea46ddcb00018c5813a099881b",
  "docs/chameleonjp-lab/sql/20260829065129_ranking_start_idempotency_v1.sql": "f3027af3dd6cb59bc7dcaa425c199724125b19befd49b7a945997946b8332f2c",
  "docs/chameleonjp-lab/sql/20260928083531_register_start_only_as_retire_v1.sql": "be2b5a6338d4991461985396cd98d3541cf5a7f08c55d55b7679aa1d183d040e",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e"
};
const read=async p=>{
 const data=await readFile(new URL('../'+p,import.meta.url));
 assert.equal(createHash('sha256').update(data).digest('hex'),pins[p],p);
 return data.toString('utf8');
};
const db=await PGlite.create();
let browser;
const sql=n=>read('docs/chameleonjp-lab/sql/'+n+'.sql');
const rows=async(q,p)=>(await db.query(q,p)).rows;
const val=async(q,p)=>Object.values((await rows(q,p))[0])[0];
const anon=async fn=>{await db.exec('set role anon');try{return await fn()}finally{await db.exec('reset role')}};
try {
 await db.exec(await read('scripts/fixtures/lab-batch-foundation.sql'));
 await db.exec(await read('scripts/fixtures/mojisu-start-batch.sql'));
 const named=await sql('20260828015126_ranking_submission_contract_v1');
 await db.exec(named.slice(0,named.indexOf('create or replace function public.start_game_play_v1(')));
 await db.exec(await sql('20260829065129_ranking_start_idempotency_v1'));
 await db.exec(await sql('20260928083531_register_start_only_as_retire_v1'));
 await db.exec(named.split('\n').filter(x=>/^(revoke all|grant execute) on function public\.(finish_game_play_v1|submit_score_idempotent_v1)\(/.test(x)).join('\n'));
 await db.exec(await sql('lab-counted-starts-v1'));
 await db.exec("insert into public.games(game_slug,is_active,display_order,game_url,submission_mode,top_ranking_type,score_order,score_min,score_max,score_scale,score_decimals) values ('hanabin',true,57,'https://example.invalid/hanabin/','shared','best','desc',0,100000000,1,0)");
 assert.equal(await val("select private.enable_lab_counted_starts_v1('hanabin')"),true);
 const calls=[],starts=[],faults=[];
 const rpc=async(fn,p)=>{
  try {
   const defs={
    start_game_play_v1:'start_id display_name game_slug client_version',
    finish_game_play_v1:'play_id display_name game_slug result_type reached_wave score client_version ranking_score',
    submit_score_idempotent_v1:'play_id submission_id display_name game_slug score client_version'
   };
   if(fn==='get_best_score_ranking')return []; // leaderboard display not under test
   assert.ok(Object.hasOwn(defs,fn));
   const args=defs[fn].split(' ').map(k=>'p_'+k);
   assert.deepEqual(Object.keys(p).sort(),[...args].sort());
   assert.equal(p.p_game_slug,'hanabin');
   const score=fn==='submit_score_idempotent_v1';
   const q=(score?'select * from ':'select ')+'public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')';
   const data=await anon(()=>(score?rows:val)(q,args.map(k=>p[k])));
   calls.push({fn,p,data});
   assert.equal((score?data[0]:data).accepted,true);
   return data;
  } catch(e) { faults.push(e.message);throw e; }
 };
 const count=async p=>{
  try {
   assert.equal(p.legacyOwned,true);
   for(let i=0;i<2;i++)assert.equal(await anon(()=>val("select public.lab_record_play_start_v1($1,'hanabin')",[p.id])),true);
   starts.push(p);
   assert.equal(await val("select total_play_count::int from public.get_game_play_stats('hanabin')"),starts.length);
   return true;
  }catch(e){faults.push(e.message);throw e}
 };
 browser=await ({chromium,webkit})[engine].launch();
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const origin='https://hanabin.invalid';
 await ctx.routeWebSocket('**/*',ws=>{faults.push('socket');ws.close()});
 await ctx.route('**/*',route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin===origin&&r.method()==='GET'&&!u.search){
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><button>retry</button><output></output>'});
   if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
   if(modules.has(u.pathname))return route.fulfill({contentType:'text/javascript',body:modules.get(u.pathname)});
  }
  faults.push('unexpected '+u.pathname);return route.abort();
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>faults.push(e.message));
 await page.exposeFunction('recordStartFixture',count);
 await page.exposeFunction('rankingFixture',rpc);
 await page.goto(origin+'/');
 await page.evaluate(async after=>{
  const verify=(ok,label)=>{if(!ok)throw Error(label)};
  const {GameController}=await import('/src/game/controller.js');
  const {GameSession}=await import('/src/game/session.js');
  const {createRankingClient}=await import('/src/ranking/client.js');
  const {makeStartHandoff}=await import('/src/game/start-handoff.mjs');
  const retry=document.querySelector('button'),message=document.querySelector('output');
  let quota=false,retirementRequests=0,now=Date.parse('2026-12-10T14:59:59Z');
  const storage={
   get length(){return localStorage.length},key:i=>localStorage.key(i),getItem:k=>localStorage.getItem(k),
   setItem(k,v){
    if(quota&&k.startsWith('hanabin:ranking-pending:v1:entry:'))throw new DOMException('quota','QuotaExceededError');
    localStorage.setItem(k,v);
   },
   removeItem:k=>localStorage.removeItem(k),
  };
  let transfers=0;
  const receiver=Object.assign(()=>{throw Error('wrong handoff')},{batchOnlyProtocol:1,durable:async(slug,p)=>{
   verify(slug==='hanabin'&&p.startedAt===now,'wrong original slot');
   const ok=await globalThis.recordStartFixture(p);transfers++;return ok;
  }});
  const shared=makeStartHandoff({enabled:true,slug:'hanabin',storage,host:{location:{origin:'https://chameleonjp.com'}},
   newId:()=>crypto.randomUUID(),now:()=>now,load:async()=>({recordPlayStart:receiver})});
  function latch(){
   let signal;
   const wait=new Promise(resolve=>{signal=resolve});
   return {wait,signal};
  }
  const gates=[0,1].map(()=>({committed:latch(),release:latch()}));
  let submits=0;
  const fetchImpl=async(url,opts)=>{
   const fn=new URL(url).pathname.split('/').pop();
   const payload=JSON.parse(opts.body);
   if(payload.p_result_type==='retire')retirementRequests++;
   const data=await globalThis.rankingFixture(fn,payload);
   if(fn==='submit_score_idempotent_v1'){
    const i=submits++;
    if(gates[i]){
     gates[i].committed.signal();
     await gates[i].release.wait;
     if(i===1)return new Response('{}',{status:503});
    }
   }
   return new Response(JSON.stringify(data),{status:200});
  };
  const client=createRankingClient({storage,fetchImpl});
  const c=Object.assign(Object.create(GameController.prototype),{
   nextSeed:1,session:new GameSession(),rankingClient:client,profile:{name:'Fixture'},
   sharedStartCapture:{enabled:true,recordStart:()=>shared.recordStart()},
   rankingRetryButton:retry,resultRankingStatus:message,
   renderer:{resetFrameObservation(){},observeAnimationFrame(){}},presentationEvents:{reset(){}},
   pointer:{clear(){},interrupt(){}},render(){},ensureLoop(){},populateResult(){this.updateRankingUi()},
  });
  retry.addEventListener('click',()=>{void c.retryRanking()});
  let visible=true;
  Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visible?'visible':'hidden'});
  const play=async(i,retire=false)=>{
   c.start();
   c.frame(c.countdownStartedMs+2999);
   verify(c.phase==='countdown'&&!c.inputAllowed(),'countdown');
   visible=false;c.frame(c.countdownStartedMs+3001);
   verify(c.phase==='countdown'&&!c.inputAllowed()&&transfers===i,'hidden GO');
   visible=true;c.handleVisibilityChange();c.handleVisibilityChange();
   c.frame(c.countdownStartedMs+3001);verify(c.inputAllowed(),'visible GO');
   await c.rankingPlay.startPromise;await shared.resume();
   verify(transfers===i+1,'start count');
   now+=65000;
   if(retire){verify(c.pauseGame()&&c.retireGame(),'retirement')}
   else{c.session.finishNow();verify(c.session.replayCheck.ok&&c.session.state.actionCount===3600,'replay')}
   c.currentResultKey='result-'+i;
   const task=c.beginRankingSync(c.session.state,c.currentResultKey);
   return {task,id:c.rankingPlay.submission?.submissionId};
  };
  const pending=()=>client.listPendingSubmissions().map(p=>p.submissionId);
  const first=await play(0);
  await Promise.race([gates[0].committed.wait,first.task.then(()=>{throw Error('missing first commit')})]);
  const next=await play(1);
  await Promise.race([gates[1].committed.wait,next.task.then(()=>{throw Error('missing second commit')})]);
  verify(pending().length===2&&first.id!==next.id,'overlap');
  gates[0].release.signal();
  await first.task;
  verify(c.rankingSyncPromise===next.task&&c.rankingStatus==='submitting'&&retry.hidden,'stale reply');
  verify(pending().length===1&&pending()[0]===next.id,'wrong receipt removed');
  gates[1].release.signal();
  await next.task;
  verify(c.rankingStatus==='retryable_failed'&&!retry.hidden&&retry.disabled===!after,'retry availability');
  retry.click();
  if(after){
   const active=c.rankingSyncPromise;
   verify(active&&active===c.retryRanking(),'double retry');
   verify(await active==='submitted'&&retry.hidden,'successful retry');
  }else{
   verify(!c.rankingSyncPromise&&pending().length===1,'disabled control unexpectedly retried');
   await c.resumePendingRankingSubmission(); // existing recovery without a button
  }
  verify(!pending().length&&submits===3,'result replay');
  quota=true;
  const retired=await play(2,true);
  await retired.task;
  const warning=message.textContent;
  verify(warning&&c.rankingStorageFailed&&pending()[0]===retired.id&&retirementRequests===0,'quota');
  c.profile.name='';
  const guest=await play(3);
  await guest.task;
  verify((message.textContent!==warning)===after&&c.rankingStatus==='submitted','warning owner');
  verify(pending().length===1&&pending()[0]===retired.id,'lost pending retirement');
  quota=false;
  verify(await c.resumePendingRankingSubmission()&&!pending().length&&retirementRequests===1,'storage repair');
  shared.dispose();
 },after);
 assert.deepEqual(faults,[]);
 assert.equal(new Set(starts.map(p=>p.id)).size,4);
 assert.deepEqual(starts.map(p=>new Date(p.startedAt+9*3600_000).getUTCDate()),[10,11,11,11]);
 const submissions=calls.filter(x=>x.fn==='submit_score_idempotent_v1');
 assert.equal(submissions.length,3);
 assert.notEqual(submissions[0].p.p_submission_id,submissions[1].p.p_submission_id);
 assert.notEqual(submissions[0].p.p_play_id,submissions[1].p.p_play_id);
 assert.deepEqual(submissions[1].p,submissions[2].p);
 assert.deepEqual(submissions.map(x=>x.data[0].was_duplicate),[false,false,true]);
 const namedStarts=calls.filter(x=>x.fn==='start_game_play_v1');
 assert.equal(namedStarts.length,3);
 assert.equal(new Set(namedStarts.map(x=>x.p.p_start_id)).size,3);
 assert.deepEqual(namedStarts.map(x=>x.p.p_display_name),['Fixture','Fixture','Fixture']);
 assert.deepEqual(submissions.slice(0,2).map(x=>x.p.p_play_id),namedStarts.slice(0,2).map(x=>x.data.play_id));
 assert.equal(calls.filter(x=>x.fn==='finish_game_play_v1').length,after?3:4);
 assert.equal(calls.at(-1).p.p_result_type,'retire');
 assert.equal(await val('select count(*)::int from public.score_runs'),2);
 assert.equal(await val('select count(*)::int from private.game_play_sessions'),3);
 assert.equal(await val("select play_count from public.game_scores where game_slug='hanabin'"),2);
 assert.equal(await val("select total_play_count::int from public.get_game_play_stats('hanabin')"),4);
 console.log(engine,variant,'4 starts (JST source 1+3); 3 named, 2 scores, one accepted duplicate, no pending');
}finally{await browser?.close();await db.close()}
