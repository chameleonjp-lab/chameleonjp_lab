// Node 24, PGlite 0.3.14; reproduce known risks, NOT validation of production.
// Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c, Saisupi snapshots:
// game 40fbba9f9513d6839e0a4ce62b1a580819de5cd2, after 91a5cd7007cf763a96f63d726845fb636e8102c9.
import {PGlite} from '@electric-sql/pglite';

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

assert.equal(process.argv.length,5,'expected Lab root, Saisupi main root and Saisupi #31 root');
const [lab,gameRoot,after]=process.argv.slice(2);
const roots={lab,game:gameRoot,after};
const pins={
  "game/js/main.js": "5e1e900c4e5ae188e1154c8556fad0331aa757ffb738b0de4ca1f93312e66b0f",
  "after/js/main.js": "3be4263570f8115d3548cfda2f4b1f219f108cf360bde5e5ce06eb7c10a70db4",
  "game/js/saisupi-ranking.js": "1e8dfc4ff11c8a3fa6135cbd8c3053b630b368d31cf80b3806f0ecbb7da93134",
  "after/js/saisupi-ranking.js": "1e8dfc4ff11c8a3fa6135cbd8c3053b630b368d31cf80b3806f0ecbb7da93134",
  "game/js/start-handoff.mjs": "f3a8d72c32b9211975eabc1845eedee055fd5bd561736d82c482946903116c89",
  "after/js/start-handoff.mjs": "f3a8d72c32b9211975eabc1845eedee055fd5bd561736d82c482946903116c89",
  "game/js/start-capture.js": "31427769e1c6b6dea96071cd83dbe1afe52234802d8c3116db500a7927ded5c7",
  "after/js/start-capture.js": "31427769e1c6b6dea96071cd83dbe1afe52234802d8c3116db500a7927ded5c7",
  "game/js/start-backup.mjs": "4a94fc859aa16c74814cb5210dcc250a0c1863525f0909525460c46db52eea9d",
  "after/js/start-backup.mjs": "4a94fc859aa16c74814cb5210dcc250a0c1863525f0909525460c46db52eea9d",
  "lab/play-start.js": "09e071c3a4531414871286fc531e19e44263128d77d72ac1582c86e7a90f0eba",
  "lab/scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "lab/docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "lab/docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "lab/docs/chameleonjp-lab/sql/20261013202016_restore_legacy_play_count_ranking.sql": "73eb054d01c9de1cd0ad608439eb733e79e61c8b18a7587fc81ee0827a31e853",
  "lab/scripts/fixtures/legacy-sainome-functions-fixture.sql": "6bb83fcfcac3e7e8035df6629291c4d4892ae5b75214db8ca56aeb952e27fe05",
  "lab/docs/chameleonjp-lab/sql/receipt-rank-baseline-v1.sql": "2b7881485ea52189ec8339b3c3dcb502cc1d7ce10f583b1b48ff52620039e792"
};
const files={};
for(const [path,pin] of Object.entries(pins)){
 const [base,...segments]=path.split('/');
 const bytes=readFileSync(join(roots[base],...segments));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin,path);
 files[path]=bytes.toString();
}
const sql=name=>files['lab/docs/chameleonjp-lab/sql/'+name+'.sql'];
const db=new PGlite();
try{
 await db.exec(files['lab/scripts/fixtures/lab-batch-foundation.sql']);
 await db.exec(`
   drop function private.get_game_player_counts_v1(text);
   create function public.normalize_player_name(text) returns text language sql as 'select lower($1)';
   insert into public.games values('saisupi',true);
   create table public.game_scores(normalized_name text,display_name text,game_slug text,play_count int,first_score int,best_score int,updated_at timestamptz,ranking_status text);
   alter table private.game_play_sessions add column display_name text, add column updated_at timestamptz;
   alter table public.game_play_events add column display_name text,add column reached_wave int,add column client_version text,alter column created_at set default now();
 `);
 const legacy=files['lab/scripts/fixtures/legacy-sainome-functions-fixture.sql'].split('create or replace function public.submit_score(')[0];
 await db.exec(legacy);
 const digest=(await db.query("select md5(prosrc) as digest from pg_proc where oid='public.record_game_play(text,text,text,text)'::regprocedure")).rows[0].digest;
 assert.ok(sql('receipt-rank-baseline-v1').includes("'public.record_game_play(text,text,text,text)','"+digest+"'"));
 for(const file of ['20261013202016_restore_legacy_play_count_ranking','lab-counted-starts-v1','20261130_lab_play_summary_v1']) await db.exec(sql(file));
 for(const version of ['game','after'])for(const scenario of ['guest','named','second-domain','off','cutover','wrong-path','wrong-origin','registration-mismatch'])await check(version,scenario);
}finally{await db.close()}

// Require a fresh SQL transaction after the newest receipt. Fast runs may
// share wall-clock milliseconds; elapsed JS time alone is not evidence.
async function pastReceipts(){
 for(let n=0;n<100;n++){
   const past=(await db.query(`select now() > max(ts) as past from (
    select created_at as ts from public.game_play_events union all select started_at from private.lab_counted_starts_v1) r`)).rows[0].past;
   if(past)return;
   await new Promise(r=>setTimeout(r,1));
 }
 assert.fail('database clock did not advance');
}

async function check(version,scenario){
 const game=f=>files[version+'/js/'+f];
 const name=scenario==='guest'?'':'Alice',active=scenario!=='registration-mismatch';
 const shared=!['wrong-origin','wrong-path'].includes(scenario), named=!!name&&active;
 await db.exec('truncate private.lab_counted_starts_v1,private.lab_counted_start_modes_v1,public.game_play_events');
 const enable=async()=>assert.equal((await db.query("select private.enable_lab_counted_starts_v1('saisupi') as ok")).rows[0].ok,true);
 if(!['off','cutover'].includes(scenario))await enable();
 const origin=scenario==='wrong-origin'?'https://other.invalid':scenario==='second-domain'?'https://chameleonjp-lab.github.io':'https://chameleonjp.com';
 let seq=0,clock=Date.parse('2026-12-31T14:59:59.999Z'),reg=0,lost=false;
 const disk=new Map(),backup=new Map(),errors=[],rpc=[],handoff=[],common=[],faults=[],pending=[];
 const capture=p=>{pending.push(p);return p};
 // Fake display, registration response, fetch and journal. The ranking
 // constructor requires a Supabase-shaped URL; no networking API is exposed.
 const browser=vm.createContext({location:{origin,pathname:scenario==='wrong-path'?'/alt/':'/saisupi/'},
   crypto:{randomUUID:()=> '10000000-0000-4000-8000-'+String(++seq).padStart(12,'0')},
   Date:class extends Date{static now(){return clock}},AbortController,DOMException,navigator:{onLine:true},
   document:{hidden:false,visibilityState:'visible',addEventListener(){},removeEventListener(){}},
   setTimeout:()=>0,clearTimeout(){},addEventListener(){},removeEventListener(){},
   localStorage:{get length(){return disk.size},key:i=>[...disk.keys()][i]??null,
    getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)},
   journal:{saveFallback:async row=>{backup.set(row.id,row);return true},listFallback:async()=>[...backup.values()],
    readLegacyRetry:async()=>null,removeFallback:async row=>backup.delete(row.id)},
   console:{error:e=>errors.push(e)},inputName:name,
   fetch:(url,opts)=>capture((async()=>{
    try{
     if(opts.method==='GET'){
       assert.ok(url.startsWith('https://fixture.supabase.co/rest/v1/games?'));reg++;
       return Response.json([{game_slug:'saisupi',is_active:true,score_order:active?'asc':'desc'}]);
     }
     assert.equal(opts.method,'POST');
     const p=JSON.parse(opts.body);
     const call=(q,args)=>db.transaction(async tx=>{
      await tx.exec('set local role anon');
      return (await tx.query('select public.'+q+' as reply',args)).rows[0].reply;
     });
     if(url==='https://fixture.supabase.co/rest/v1/rpc/record_game_play'){
       assert.deepEqual(p,{p_display_name:'Alice',p_game_slug:'saisupi',p_result_type:'play',p_client_version:'saisupi-web-1'});
       const r=await call('record_game_play($1,$2,$3,$4)',[p.p_display_name,p.p_game_slug,p.p_result_type,p.p_client_version]);assert.equal(r.accepted,true);assert.equal(r.play_id,undefined);rpc.push(p);
       return rpc.length===1?Response.json({}, {status:503}):Response.json(r);
     }
     assert.ok(url.endsWith('/rest/v1/rpc/lab_record_play_start_v1'));
     assert.deepEqual(Object.keys(p).sort(),['p_game_slug','p_play_id']);assert.equal(p.p_game_slug,'saisupi');
     const ok=await call('lab_record_play_start_v1($1,$2)',[p.p_play_id,p.p_game_slug]);
     common.push([p.p_play_id,ok]);if(ok&&!lost){lost=true;return Response.json({}, {status:503})}
     return Response.json(ok);
    }catch(e){faults.push(e);throw e}
   })())
 });
 vm.runInContext('(()=>{'+files['lab/play-start.js'].replace(/^export /gm,'').replace("if(!globalThis.indexedDB)return Promise.resolve(null);","return Promise.resolve(journal);")+
  '\n globalThis.queue={recordPlayStart,legacy,drainLegacy,get due(){return legacyCooldown.due}};})()',browser);
 browser.moduleBridge={recordPlayStart:Object.assign(()=>assert.fail('not durable'),{batchOnlyProtocol:1,durable:(slug,p)=>{handoff.push({...p});return browser.queue.recordPlayStart.durable(slug,p)}})};
 const main=game('main.js'),part=(a,b)=>{const i=main.indexOf(a),j=main.indexOf(b,i);assert.ok(i>=0&&j>i);return main.slice(i,j)};
 const modules=['saisupi-ranking.js','start-backup.mjs','start-handoff.mjs','start-capture.js'].map(f=>game(f).replace(/^import .*$/gm,'').replace(/^export \{[\s\S]*?\};/gm,'').replace(/^export /gm,'').replace(/return import\(.*;/,'return Promise.resolve(moduleBridge);')).join('\n');
 vm.runInContext(`const SAISUPI_GAME_SLUG='saisupi',SUPABASE_URL='https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY='not-a-real-key-for-testing';
 ${modules}
 const app={dataset:{}},loading={},retireButton={},webglErrorPanel={hidden:true},soundEffects={unlock(){}},startGate={begin(){return 1},isCurrent(){return true},invalidate(){}};
 let game=null,roundToken=0,rankingState,currentPlayerName='',startPending=false,latestResult;
 const createSubmissionId=()=>crypto.randomUUID(),capturePlayerName=()=>inputName,checkWebGL2Support=()=>({available:true}),setHomeError=()=>{},clearResultImage=()=>{};
 function showGame(){app.dataset.screen='playing'}
 async function ensureGame(){game={reset(){},setActive(){},getSnapshot(){return {}}};return true}
 function showResult(){app.dataset.screen='result'}
 ${part('function createRankingClient','let messageSource')}
 const rankingClient=createRankingClient();
 ${part('const sharedStartCapture','async function syncResultRanking')}
 ${part(version==='game'?'async function startGame':'function completePlayableStart','function requestMove')}
 globalThis.test={startGame,replayGame,retireGame,check:()=>startPlayRecording(currentPlayerName,roundToken),state:()=>rankingState,screen:()=>app.dataset.screen};
 `,browser);
 const settle=async()=>{for(let i=0;i<5;i++){await new Promise(r=>setImmediate(r));await Promise.all(pending)}assert.deepEqual(faults,[])};
 const test=browser.test,q=browser.queue;
 for(let round=1;round<=2;round++){
   if(round===1)await test.startGame();
   else {test.retireGame();assert.equal(test.screen(),'result');test.replayGame();}
   test.check();await settle();
   assert.equal(test.screen(),'playing');assert.equal(rpc.length,named?round:0);
   assert.equal(reg,name?(active?1:round):0);
   assert.equal(!!test.state().startError,!!name&&(!active||round===1));
   assert.equal(handoff.length,shared?round:0);
   if(!shared)continue;
   assert.equal(round===1,clock<Date.parse('2026-12-31T15:00:00Z'));
   const row=handoff.at(-1);assert.equal(row.legacyOwned,true);assert.equal(row.startedAt,clock);
   assert.notEqual(row.id,test.state().run.submissionId);assert.equal(q.legacy.get(row.id).time,clock);
   if(round===1&&scenario==='cutover'){
     await pastReceipts();
     await enable();
     assert.equal((await db.query("select e.created_at < m.enabled_at as past from public.game_play_events e join private.lab_counted_start_modes_v1 m using(game_slug)")).rows[0].past,true);
   }
   if(scenario==='off'&&round===2)continue;
   for(let i=0;i<(round===1&&scenario!=='off'?2:1);i++){
     const before=common.length;clock=q.due-1;await q.drainLegacy(false);assert.equal(common.length,before);
     clock++;await q.drainLegacy(false);await settle();assert.equal(common.length,before+1);assert.deepEqual(common.at(-1),[row.id,scenario!=='off']);
   }
   assert.equal(q.legacy.size,scenario==='off'?1:0);
 }
 if(shared)assert.notEqual(handoff[0].id,handoff[1].id);
 if(scenario==='off')assert.equal(q.legacy.size,2);
 assert.equal(errors.length,!name?0:active?1:2);
 await pastReceipts();
 const row=(await db.query(`select (select count(*) from public.game_play_events)::int events,
  (select count(*) from private.lab_counted_starts_v1)::int receipts,total_plays::int total,
  last_7_plays::int as week,last_30_plays::int as month from public.lab_play_summary_v1()`)).rows[0];
 if(scenario==='cutover'){
   const gate=(await db.query(`select legacy_play_count::int as frozen,
     (select count(*) from public.game_play_events where created_at<m.enabled_at)::int as earlier,
     (select count(*) from private.lab_counted_starts_v1 where started_at>=m.enabled_at)::int as later
     from private.lab_counted_start_modes_v1 m where game_slug='saisupi'`)).rows;
   assert.deepEqual(gate,[{frozen:0,earlier:1,later:2}]);
 }
 // Two starts but three dated credits is the defect under reproduction.
 const total=shared&&scenario!=='off'?2:0;
 const period=scenario==='off'?2:scenario==='cutover'?3:total;
 assert.deepEqual(row,{events:named?2:0,receipts:total,total,week:period,month:period});
 if(scenario==='named'){
   // Deliberately unsafe replay in a rolled-back transaction only; the app never does this.
   await db.exec('begin; set local role anon');
   try {
     const p=rpc[0];
     await db.query('select public.record_game_play($1,$2,$3,$4)',[p.p_display_name,p.p_game_slug,p.p_result_type,p.p_client_version]);
     await db.exec('reset role');
     assert.equal((await db.query('select count(*)::int as n from public.game_play_events')).rows[0].n,3);
   }finally{await db.exec('rollback')}
   assert.equal((await db.query('select count(*)::int as n from public.game_play_events')).rows[0].n,2);
 }
 console.log(version,scenario,row,'pending',q.legacy.size);
}
