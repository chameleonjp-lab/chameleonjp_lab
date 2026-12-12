import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname,resolve} from 'node:path';
import {createHash} from 'node:crypto';

const resultUi=process.env.RESULT_UI==='1';
const [labRoot,gameFile,assetsRoot]=process.argv.slice(2);
if(!labRoot||!gameFile) throw Error('Usage: node verify-replay.mjs LAB_ROOT GALAXY_RANKING_CLIENT_JS [PAGES_ARTIFACT_ROOT]');
assert.ok(!resultUi||assetsRoot,'result UI requires the verified packaged game');
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'];
const originalHashes={
 'ranking-client.js':'d3ce35679756b1bea25529aab3a8691f938002c99f410f9d42a21f6b0fe8b1b8',
 'play-start.js':'987ae1e467983999223a622865c4a8c4d2b36fce11c7df3a9d7641ee6eac21de',
 'play-start-backup.mjs':'33bc11e5ea939270e989b6e961da596c5caf64ec70effa67534c1b01d56b9f9f',
 'play-start-batch.mjs':'38ec6f1973b61e30cf8bd2d47c5993818f299219ed7b8977b372d192bf1a269e',
 'scripts/test-lab-play-start-batch.mjs':'876b3d19d74e2dda8829146eb2fb0c39e5f619b2a34f2c431a842115bc4c39dc',
 'docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql':'08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7',
 'docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql':'ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593',
 'docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql':'ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e',
 'docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql':'95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095',
};
const profile=process.env.REPLAY_PROFILE||'original';
assert.ok(['original','dec11-deployed','dec11-retry-candidates','dec11-resume-candidate','dec11-combined','dec12-pilot-main'].includes(profile),'unknown pinned replay profile');
const current=profile!=='original';
const order=process.env.REPLAY_ORDER||'legacy-first';
assert.ok(order==='legacy-first'||(profile==='dec12-pilot-main'&&order==='batch-first'),'unknown or unsupported replay order');
const retryCandidates=['dec11-retry-candidates','dec11-combined','dec12-pilot-main'].includes(profile);
assert.ok(profile!=='dec12-pilot-main'||!assetsRoot,'current profile pins the adapter and Lab only; packaged UI needs separate proof');
const expected={...originalHashes,
 ...(current?{'ranking-client.js':'8c464c4bfbfcf89c6f96ab736fc31e0ed20a9c37fcb5714f0cb278fe3e893732'}:{}),
 ...(profile==='dec11-resume-candidate'?{'play-start.js':'692f62a8dce946da285da71b9f67fb7948719ab709d638a67874e1cc01770ee1'}:{}),
 ...(retryCandidates?{
  'play-start.js':profile==='dec11-combined'?'3d2de05d98fecbb8876a3fcc6d9212e4fa1c404ad7682c2362307dee5ee04207':'059f82df9d42e280a839bc79b6b3f7759c35be9e64e81583a0e5c4fadc7c1939',
  'play-start-batch.mjs':'fb9cfe96b46fdad6306b242e5701f0a28442cde437065783c5e64b5edf76d4aa',
 }:{}),
 ...(profile==='dec12-pilot-main'?{
  "ranking-client.js": "e752c59dd5c8c191a2d3db1d9ee2867d3d7a105eb9f019236de2e7f6a1712c0b",
  "play-start.js": "3d2de05d98fecbb8876a3fcc6d9212e4fa1c404ad7682c2362307dee5ee04207",
  "play-start-backup.mjs": "33bc11e5ea939270e989b6e961da596c5caf64ec70effa67534c1b01d56b9f9f",
  "play-start-batch.mjs": "fb9cfe96b46fdad6306b242e5701f0a28442cde437065783c5e64b5edf76d4aa",
  "scripts/test-lab-play-start-batch.mjs": "876b3d19d74e2dda8829146eb2fb0c39e5f619b2a34f2c431a842115bc4c39dc",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095"
}:{})
};
async function pinned(name) {
 const p=name==='ranking-client.js'?resolve(gameFile):resolve(labRoot,name);
 const bytes=await readFile(p);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected[name],name+' must match the tested revision');
 return bytes.toString('utf8');
}
if(assetsRoot){
 assert.equal(resolve(gameFile),resolve(assetsRoot,'ranking-client.js'),'ranking and UI must come from the same extracted artifact');
 for(const [file,digest] of Object.entries({
  'index.html':'d71831a3fd831f180bfc4c1657de0b39e6e8486be38febb84f06e0167393b61b',
  'vendor/three.min.js':'9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2',
 })){
  assert.equal(createHash('sha256').update(await readFile(resolve(assetsRoot,file))).digest('hex'),digest,file+' must match the tested Pages artifact');
 }
}
const bench=await pinned('scripts/test-lab-play-start-batch.mjs');
const fixtureMatch=bench.match(/^const fixture = (".*");$/m);
assert.ok(fixtureMatch,'existing fixture must be found');
const fixture=JSON.parse(fixtureMatch[1]);
const local=Object.fromEntries(await Promise.all(['ranking-client.js','play-start.js','play-start-backup.mjs','play-start-batch.mjs'].map(async p=>[p,await pinned(p)])));
const sqlSources=await Promise.all(files.map(name=>pinned('docs/chameleonjp-lab/sql/'+name)));
const db=new PGlite();
const q=(s,v=[])=>db.query(s,v).then(r=>r.rows[0]);
await db.exec(fixture);
for(const sql of sqlSources)await db.exec(sql);
await db.exec("insert into public.games values ('galaxy_shark',true); select private.enable_lab_counted_starts_v1('galaxy_shark'); select private.set_lab_play_batch_v1('galaxy_shark',true)");
const total=async()=>Number((await q("select total_play_count from public.get_game_play_stats('galaxy_shark')")).total_play_count);
assert.ok(local['ranking-client.js'].includes('const GALAXY_BATCH_CANDIDATE = false'));
assert.ok(local['play-start.js'].includes('const BATCH_MODES = Object.freeze({});'));
let t=Date.now(),drop=true;
const ownership=process.env.OWNERSHIP, attempts=[];
if(ownership)assert.ok(profile==='dec12-pilot-main'&&!assetsRoot&&!resultUi&&
 ['race','legacy-first','batch-first'].includes(ownership),'unsupported ownership fixture');
let blocked=!!ownership;
const scenario=process.env.CASE||'same-day';
assert.ok(['same-day','late-day','late-month'].includes(scenario));
const jstDay=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
const atMidnight=d=>Date.parse(d+'T00:00:00+09:00');
const serverDay=(await q("select ((now() at time zone 'Asia/Tokyo')::date)::text as d")).d;
if(scenario==='late-day')t=atMidnight(serverDay)-120000;
if(scenario==='late-month')t=atMidnight(serverDay.slice(0,7)+'-01')-120000;
if(scenario!=='same-day')await q("update private.lab_play_batch_modes_v1 set first_play_day=$1 where game_slug='galaxy_shark'",[jstDay(t)]);const logs=[],unexpected=[],errors=[],rankStart=new Map(),rankFinish=new Map(),rankScore=new Map(),rankCalls=[];let dropScore=true;
const tenant='https://chameleonjp-lab.github.io', expose=process.env.EXPOSE!=='0';
// Only the checked source above is used; redirect both real RPC constants
// to an internet-invalid host before running anything in a new browser.
for(const f of ['ranking-client.js','play-start.js']){
 const sanitized=local[f].replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//gi,'https://fixture-rpc.invalid/rest/v1/rpc/');
 assert.notEqual(sanitized,local[f],f+' must declare a recognized RPC origin');
 assert.ok(!sanitized.includes('.supabase.co'),f+' may not retain live RPC origins');
 local[f]=sanitized;
}
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:700}});
 await ctx.addInitScript(({n,deterministic})=>{
  window.fixtureTime=n;Date.now=()=>window.fixtureTime;
  if(deterministic) Math.random=()=>0.5;
 },{n:t,deterministic:retryCandidates});
 await ctx.route('**/*', async route=>{
  const request=route.request(), u=new URL(request.url());
  if(u.origin===tenant){
   const file=u.pathname.split('/').at(-1);
   if(!assetsRoot&&u.pathname==='/galaxy_shark/') return route.fulfill({contentType:'text/html',body:'<script src="ranking-client.js"></script>'});
   if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
   if('/galaxy_shark/ranking-client.js'===u.pathname)
    return route.fulfill({contentType:'text/javascript',body:request.headers().referer&&new URL(request.headers().referer).search==='?pilot'?local[file].replace('const GALAXY_BATCH_CANDIDATE = false','const GALAXY_BATCH_CANDIDATE = true'):local[file]});
   if(assetsRoot&&u.pathname.startsWith('/galaxy_shark/')){
    const root=resolve(assetsRoot);
    const abs=resolve(root,decodeURIComponent(u.pathname.slice('/galaxy_shark/'.length))||'index.html');
    if(!abs.startsWith(root+'/'))return route.abort();
    const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.json':'application/json'};
    try{return await route.fulfill({body:await readFile(abs),contentType:mime[extname(abs)]||'application/octet-stream'});}
    catch(e){if(e.code!=='ENOENT')throw e;return route.fulfill({status:404});}
   }
   if(u.pathname.startsWith('/chameleonjp_lab/')&&Object.hasOwn(local,file)){
    const body=file==='play-start.js'?local[file].replace('Object.freeze({});','Object.freeze({galaxy_shark:["default"]});'):local[file];
    return route.fulfill({contentType:'text/javascript',body});
   }
  }
  const method=u.pathname.split('/').at(-1);
  if(u.hostname==='fixture-rpc.invalid'&&['lab_record_play_start_v1','lab_record_play_start_batch_v1','start_game_play_v1','finish_game_play_v1','submit_score_idempotent_v1'].includes(method)){
   const headers={'access-control-allow-origin':tenant,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'apikey,content-type',...expose?{'access-control-expose-headers':'retry-after'}:{}};
   if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
   assert.equal(request.method(),'POST');
   const p=request.postDataJSON();
   if(method==='start_game_play_v1'){
    rankCalls.push(method);
    if(!rankStart.has(p.p_start_id)){
     const play_id='01111111-1111-4111-8111-111111111111';
     rankStart.set(p.p_start_id,{...p,play_id});
     await q("insert into private.game_play_sessions values ($1,$2,$3,now()) returning game_slug",[p.p_game_slug,p.p_display_name,play_id]);
    }
    const z=rankStart.get(p.p_start_id);
    assert.equal(z.p_display_name,p.p_display_name);
    return route.fulfill({headers,json:{accepted:true,start_id:p.p_start_id,play_id:z.play_id,game_slug:p.p_game_slug,display_name:p.p_display_name,client_version:p.p_client_version}});
   }
   if(method==='finish_game_play_v1'){
    rankCalls.push(method); const key=p.p_play_id;
    assert.equal([...rankStart.values()][0]?.play_id,key);
    if(rankFinish.has(key))assert.deepEqual(rankFinish.get(key),p);
    else rankFinish.set(key,p);
    return route.fulfill({headers,json:{accepted:true,play_id:key,game_slug:p.p_game_slug,result_type:p.p_result_type,reached_wave:p.p_reached_wave,score:p.p_score}});
   }
   if(method==='submit_score_idempotent_v1'){
    rankCalls.push(method);
    assert.equal(rankFinish.get(p.p_play_id)?.p_score,p.p_score);
    if(rankScore.has(p.p_submission_id))assert.deepEqual(rankScore.get(p.p_submission_id),p);
    else {
     rankScore.set(p.p_submission_id,p);
     await q("insert into private.named_fixture values ($1,$2,1) returning game_slug",[p.p_game_slug,p.p_display_name]);
    }
    if(dropScore){dropScore=false;return route.fulfill({headers,status:503,body:'isolated lost ranking ack'});}
    return route.fulfill({headers,json:[{accepted:true,result_submission_id:p.p_submission_id,result_play_id:p.p_play_id}]});
   }
   if(ownership&&method.startsWith('lab_record_play_start_')){
    attempts.push({method,blocked,body:p});
    if(blocked)return route.fulfill({headers,status:503,body:'isolated outage before acceptance'});
   }
   if(method==='lab_record_play_start_v1'){
    const r=await q('select public.lab_record_play_start_v1($1,$2) as v',[p.p_play_id,p.p_game_slug]);
    logs.push({mode:'legacy',p,v:r.v});return route.fulfill({headers,json:r.v});
   }
   const r=await q('select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as v',[p.p_producer_id,p.p_game_slug,p.p_play_day,p.p_total]);
   logs.push({mode:'batch',p,v:r.v,simulatedLostAck:drop});
   if(drop){drop=false;return route.fulfill({status:503,headers:{...headers,'retry-after':'90'},body:'isolated lost ack'});}
   return route.fulfill({headers,json:r.v});
  }
  if(assetsRoot&&u.hostname==='fixture-rpc.invalid'&&['/rest/v1/rpc/get_game_play_stats','/rest/v1/rpc/lab_ranking_page_v1'].includes(u.pathname)&&['POST','OPTIONS'].includes(request.method())){
    const headers={'access-control-allow-origin':tenant,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'apikey,content-type'};
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(u.pathname.endsWith('/lab_ranking_page_v1'))return route.fulfill({headers,json:[...rankScore.values()].map(z=>({rank_no:1,display_name:'fixture-name',best_score:z.p_score}))});
    return route.fulfill({headers,json:[{total_play_count:await total()}]});
  }
  unexpected.push(u.pathname);return route.abort();
 });
 const open=async query=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(tenant+'/galaxy_shark/'+query);await p.waitForFunction(()=>window.GalaxyRanking);return p;};
 const until=async (f,label)=>{for(let i=0;i<200;i++){if(await f())return;await new Promise(r=>setTimeout(r,30));}throw Error(label+': '+JSON.stringify({logs,errors,unexpected}));};
 const expire=async(p,offset)=>p.evaluate(([t,offset])=>{window.fixtureTime=t+offset;window.dispatchEvent(new Event('online'));window.dispatchEvent(new PageTransitionEvent('pageshow'));},[t,offset]);
 const startGuest=async p=>{
  if(!assetsRoot)return p.evaluate(()=>GalaxyRanking.begin(''));
  assert.equal(await p.evaluate(()=>document.querySelector('#hud').classList.contains('active')),false,'opening the title screen alone must not start the game');
  await p.locator('#play-btn').click();
  await p.locator('#hud.active').waitFor();
 };
 if(ownership){
  drop=false;
  const tabs=await Promise.all([open('?old'),open('?pilot')]);
  const same='12245678-1234-4123-8123-123456789012',other='12345678-1234-4123-8123-123456789013';
  const handoff=(tab,id,route)=>tab.evaluate(async({id,route,t})=>{
    const {recordPlayStart}=await import('/chameleonjp_lab/play-start.js');
    return recordPlayStart.durable('galaxy_shark',{id,startedAt:t,...(route==='legacy'?{legacyOwned:true}:{requireBatch:true})});
  },{id,route,t});
  const received=ownership==='race'?await Promise.all([handoff(tabs[0],same,'legacy'),handoff(tabs[1],same,'batch')]):
   await (async()=>{if(ownership==='legacy-first'){const a=await handoff(tabs[0],same,'legacy');return [a,await handoff(tabs[1],same,'batch')];}const b=await handoff(tabs[1],same,'batch');return [await handoff(tabs[0],same,'legacy'),b];})();
  assert.equal(received.filter(Boolean).length,1);
  const winner=received[0]?'legacy':'batch';
  assert.equal(await handoff(tabs[0],other,winner==='legacy'?'batch':'legacy'),true);
  await new Promise(r=>setTimeout(r,250));
  for(const tab of tabs)await expire(tab,61000);
  await until(()=>new Set(attempts.map(v=>v.method)).size===2,'both routes face an outage');
  assert.equal(await total(),0);
  await Promise.all(tabs.map(x=>x.close()));
  const reopened=await open('?off');
  blocked=false;
  for(const offset of [130000,210000,350000]){
    if(await total()===2)break;
    await expire(reopened,offset);
    await reopened.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await new Promise(r=>setTimeout(r,350));
  }
  await until(async()=>await total()===2,'only two valid starts should be counted after reopen');
  assert.deepEqual(logs.map(x=>x.mode).sort(),['batch','legacy']);
  assert.equal(logs.find(x=>x.mode==='legacy').p.p_play_id,winner==='legacy'?same:other);
  assert.equal(logs.find(x=>x.mode==='batch').p.p_total,1);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ownership,winner,total:await total(),attempts,accepted:logs}));
 } else {
 const dispatchOld=async()=>{
   const old=await open('?old');await startGuest(old);
   await new Promise(r=>setTimeout(r,250));await expire(old,61000);
   await until(()=>logs.some(v=>v.mode==='legacy'),'old begin');
   await old.close();
 };
 assert.equal(await total(),0);
 if(order==='legacy-first'){await dispatchOld();assert.equal(await total(),1);}
 const page=await open('?pilot');await startGuest(page);
 const starts=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('chameleonjp-lab-play-start-batch-v2',1);
   req.onupgradeneeded=()=>req.transaction.abort();
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
     const db=req.result;
     const read=db.transaction('starts','readonly').objectStore('starts').getAllKeys();
     read.onerror=()=>{db.close();reject(read.error);};
     read.onsuccess=()=>{db.close();resolve(read.result.sort());};
   };
 }));
 let rankRunId;
 if(resultUi){
   rankRunId=await page.evaluate(()=>{
    const game=window.__galaxyShark, run=game.rankingRun;
    if(game.usedDebug||run.name)throw Error('must start as a normal guest');
    game.showResult(true);
    return run.id;
   });
   await until(async()=>(await starts().catch(()=>[])).length===1,'guest start alone was not journaled exactly once');
   const guestKeys=await starts();
   await page.locator('#ranking-clear-name').fill('fixture-name');
   await page.locator('#ranking-clear-form button[type=submit]').click();
   await page.locator('#ranking-submit-retry').waitFor();
   assert.equal(rankScore.size,1);
   assert.equal(rankStart.has(rankRunId),true,'the result must use the guest start identity');
   assert.equal(await page.evaluate(id=>!!localStorage.getItem('gs_ranking_result_v1:'+id),rankRunId),true);
   await page.locator('#ranking-submit-retry').click();
   await page.locator('#ranking-rows').getByText('fixture-name',{exact:true}).waitFor();
   assert.equal(await page.locator('#ranking-rows li').count(),1);
   assert.equal(await page.evaluate(id=>!!localStorage.getItem('gs_ranking_result_v1:'+id),rankRunId),false);
   assert.deepEqual(await starts(),guestKeys,'naming and score retry may not create a start');
   await page.locator('#res-endless-btn').click();
   await page.locator('#hud.active').waitFor();
   assert.deepEqual(await starts(),guestKeys,'endless continues the same start');
   await page.evaluate(()=>window.__galaxyShark.showResult(false));
   await page.locator('#res-retry-btn').click();
   await page.locator('#hud.active').waitFor();
   const retryId=await page.evaluate(()=>window.__galaxyShark.rankingRun.id);
   assert.notEqual(retryId,rankRunId);
   await until(async()=>{const keys=await starts();return keys.length===2&&keys.includes(guestKeys[0]);},'retry must add one distinct journal key and preserve the guest key');
 }else{
   rankRunId=await page.evaluate(async()=>{
    const named=GalaxyRanking.begin('fixture-name');
    await GalaxyRanking.finish(named,'clear',5,12345)().catch(()=>{});
    return named.id;
   });
   assert.equal(rankScore.size,1);
   assert.equal(await page.evaluate(id=>!!localStorage.getItem('gs_ranking_result_v1:'+id),rankRunId),true);
 }
 await new Promise(r=>setTimeout(r,200));
 const close=()=>{window.dispatchEvent(new PageTransitionEvent('pagehide'));document.dispatchEvent(new Event('visibilitychange'));};
 await expire(page,61000);await page.evaluate(close);
 await until(()=>logs.filter(x=>x.mode==='batch').length===1,'batch commits before lost ack');
 assert.equal(logs.at(-1).p.p_total,2);
 if(order==='batch-first'){assert.equal(await total(),2);await dispatchOld();}
 assert.equal(await total(),3);
 await new Promise(r=>setTimeout(r,250));await page.close();
 const reopened=await open('?off');
 await until(async()=>!(await reopened.evaluate(id=>!!localStorage.getItem('gs_ranking_result_v1:'+id),rankRunId)),'same named result ack on reopen');
 assert.equal(rankStart.size,1);assert.equal(rankFinish.size,1);assert.equal(rankScore.size,1);
 assert.deepEqual(rankCalls,['start_game_play_v1','finish_game_play_v1','submit_score_idempotent_v1','start_game_play_v1','finish_game_play_v1','submit_score_idempotent_v1']);
 const beforeRetry=retryCandidates?(expose?153499:120999):(expose?147000:119000);
 const atRetry=retryCandidates?(expose?153500:121000):(expose?155000:131000);
 await expire(reopened,beforeRetry);
 await new Promise(r=>setTimeout(r,170));assert.equal(logs.filter(x=>x.mode==='batch').length,1,'server wait floor');
 await expire(reopened,atRetry);await until(()=>logs.filter(x=>x.mode==='batch').length===2,'reopened sends same total');
 const batchLogs=logs.filter(v=>v.mode==='batch');
 assert.deepEqual(batchLogs[1].p,batchLogs[0].p);assert.equal(await total(),3);
 assert.deepEqual(logs.map(v=>v.mode),order==='legacy-first'?['legacy','batch','batch']:['batch','legacy','batch']);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 const stat=await q("select total_play_count,player_count from public.get_game_play_stats('galaxy_shark')");
 assert.equal(Number(stat.player_count),1);assert.equal(Number(stat.total_play_count),3);
 if(scenario!=='same-day'){
  const count=async(a,b)=>Number((await q("select play_count from lab_ranking_private.game_plays_between(($1::date::timestamp at time zone 'Asia/Tokyo'),($2::date::timestamp at time zone 'Asia/Tokyo')) where game_slug='galaxy_shark'",[a,b]))?.play_count??0);
  const next=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  assert.equal(batchLogs[0].p.p_play_day,jstDay(t));
  assert.deepEqual([await count(jstDay(t),next(jstDay(t))),await count(serverDay,next(serverDay))],[2,1]);
  if(scenario==='late-month'){
   const priorMonth=jstDay(t).slice(0,7)+'-01', thisMonth=serverDay.slice(0,7)+'-01';
   const nextMonth=new Date(Date.UTC(Number(serverDay.slice(0,4)),Number(serverDay.slice(5,7)),1)).toISOString().slice(0,10);
   assert.deepEqual([await count(priorMonth,thisMonth),await count(thisMonth,nextMonth)],[2,1]);
  }
 }
 console.log(JSON.stringify({profile,scenario,order,source:resultUi?'packaged-result-ui':assetsRoot?'packaged-start-button':'adapter-only',rankedPlayers:Number(stat.player_count),uniqueRankResults:rankScore.size,score:[...rankScore.values()][0].p_score,rankRpcCalls:rankCalls.length,old:1,new:2,total:await total(),sameCumulativeAfterReopen:logs.at(-1).p.p_total,afterLostAck:batchLogs[0].simulatedLostAck,waitFloorSec:expose?90:60,verifiedRetryBoundarySec:retryCandidates?(atRetry-61000)/1000:null,expose,unexpected:unexpected.length}));
 }
}finally{await browser.close();await db.close();}
