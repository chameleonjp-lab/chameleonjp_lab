// Node 24: node scripts/test-tomatooku-start-boundary.mjs <local-tomatooku>
// tomatooku main 098c04a3ba5e5068903613b4b7fd83cb05a54d70; Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Isolated counterexample, not a browser, release check or deployed state.
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
const pins={
  "game/src/main.js": "11dd9f1ab3bd3b5122c9a18ca0de4148fe3a9085da6cbcc9446335954ca989fa",
  "game/src/ranking.js": "55b4aab4e830da5e10676a6e028d56089730917e0e9692e5b987c028ecdfd517",
  "game/src/anonymous-start-batch.js": "b8ed158cfd62f893cb3d338338c8390676c828e47434fffa34b397b6a9ebdd3d",
  "game/src/anonymous-start-backup.js": "c0bc2dc223a370389d1955f645f1f2c1917f86706d0f6d16b6f3fbadf13ba6d1",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/lab-dedicated-start-v3/reader-fixture.sql": "59c39bd68db78f7d9cb720250a81f35a15dc414717a65866c5262e4977c1bf6c",
  "scripts/fixtures/tomatoku-reader-v1/20260802000000_tomatoku_verified_competition.sql": "ac8739ee48ca6d3aafa0c31afbf78e9c4e2aaa1eb1eab2a7eeba9c63cec64d04",
  "scripts/fixtures/tomatoku-reader-v1/20260802010000_tomatoku_verified_competition_review_safety.sql": "0829b431d793633036b3e420ba52a9673062ccd16eff9e281282b6139c11c5ec",
  "scripts/fixtures/tomatoku-reader-v1/20260802020000_tomatoku_verified_competition_network_tolerance.sql": "2350348e11889cea97bd37f97fc6ad02f487df3d43e96ebbb0e7b0e0e4caf529",
  "scripts/fixtures/tomatoku-reader-v1/20260820051254_enable_tomatoku_private_rls.sql": "7af5dadac776138d14302722bb7a9e221f2f02f12f83c9bddcd6694354d84aeb",
  "scripts/fixtures/tomatoku-reader-v1/20261207_tomatoku_anonymous_start_batch_v1.sql": "0433ad8df5416ad5c9c9d34548f5ebd7803b0e4ae88be73aa1f5d36ed6b60681"
};
assert.ok(process.argv[2], 'supply the local Tomatooku root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const lab=p=>files[p],scoped=p=>files['scripts/fixtures/tomatoku-reader-v1/'+p];
const db=await PGlite.create();
const run=s=>db.exec(s);
const query=async (s,v)=>(await db.query(s,v)).rows;
const scalar=async (s,v)=>Object.values((await query(s,v))[0])[0];
try {
 await run(lab('scripts/fixtures/lab-batch-foundation.sql'));
 await run(lab('scripts/fixtures/lab-dedicated-start-v3/reader-fixture.sql'));
 await run(`
 drop table private.tomatoku_runs_v1;
 alter table public.games add column if not exists submission_mode text not null default 'shared';
 alter table public.games add column title text, add column game_url text, add column description text,
  add column share_text text, add column score_order text, add column score_unit text, add column release_date date,
  add column score_scale integer, add column score_decimals integer, add column score_label text, add column first_score_label text,
  add column best_score_label text, add column display_order integer, add column top_ranking_type text;
 create table public.game_scores (id bigint);
 create function public.normalize_player_name(text) returns text language sql immutable as 'select lower(trim($1))';
 insert into public.games(game_slug,is_active) values('tomatoku',true);
 `);
 for(const f of ['20260802000000_tomatoku_verified_competition.sql','20260802010000_tomatoku_verified_competition_review_safety.sql','20260802020000_tomatoku_verified_competition_network_tolerance.sql','20260820051254_enable_tomatoku_private_rls.sql','20261207_tomatoku_anonymous_start_batch_v1.sql']){
  await run(scoped(f));
 }
 await run("update public.games set is_active=true where game_slug='tomatoku_competition_v1'; update private.tomatoku_competition_config set accepting_runs=true;");
 const main=files['game/src/main.js'];
 const section=(a,b)=>{
   const i=main.indexOf('function '+a+'('),j=main.indexOf('function '+b+'(',i+1);
   assert.ok(i>=0&&j>i,a);return main.slice(i,j);
 };
 assert.match(main,/const ANONYMOUS_START_BATCH = false;/);
 const noop=()=>{};
 const frames=[], legacy=[],enabled=[],actions=[];
 const PHASE={COUNTDOWN:'countdown',STAGE_TRANSITION:'transition',HOME:'home',PLAYING:'playing',RETIRED:'retired'};
 const ctx={URL,AbortController,setTimeout,clearTimeout,PHASE,GAME_MODE:{OFFICIAL:'official',PRACTICE:'practice'},
   RANKING_CONFIG:{supabaseUrl:'https://tomato.invalid',supabasePublishableKey:'dummy-test-publishable-0000',
     rankingsEnabled:true,submissionsEnabled:true,competitionFunction:'offline',timeoutMs:8000},
   startInFlight:false,countdownRafId:null,session:null,pendingPlay:null,activePlayId:null,
   officialSubmissionPromise:null,cells:[],ANONYMOUS_START_BATCH:false,legacyStartCapture:{enabled:true,recordStart:()=>legacy.push(ctx.activePlayId)},
   setPhase:p=>ctx.phase=p,requestAnimationFrame:f=>frames.push(f),clearCountdownWork:noop,
   clearAsyncWork:noop,buildBoard:noop,renderBoard:noop,updateHud:noop,startTimer:noop,monotonicNow:()=>1,
   setBoardInputEnabled:on=>{if(on)enabled.push(ctx.activePlayId);},setGameStatus:noop,t:s=>s,
   $:s=>s==='#player-name'?{}:null,loadPlayerName:()=>'',GameSession:class{
     constructor(playerName,random,options){Object.assign(this,options,{playerName,stageNumber:1});}
     startStage(){} retire(){}
   }};
 // Pinned pure JS, no network primitives in this context. UI, session and edge transport are doubles.
 const adapt=file=>files['game/src/'+file+'.js'].replace(/^import .*$/gm,'').replace(/^export /gm,'');
 const api=runInNewContext([adapt('ranking'),adapt('anonymous-start-batch'),
    section('isActivePlay','createPendingPlayId'),section('prepareFirstStage','setGameStatus'),
    main.match(/function cancelActivePlay[^]*?\n}/)[0],
    '({createRankingClient,prepareFirstStage,startPlayingAfterBoardPaint,createAnonymousStarts,guestPrefix})'].join('\n'),ctx);
 let drop=true;
 const client=api.createRankingClient(undefined,{fetch:async(url,options)=>{
   assert.equal(url,'https://tomato.invalid/functions/v1/offline');
   const body=JSON.parse(options.body);
   actions.push(body.action);
   const result=body.action==='prepare'
     ? (await query("select * from public.tomatoku_prepare_run_internal($1,$2,repeat('a',64))",[body.playerName,body.clientVersion]))[0]
     : (await query("select * from public.tomatoku_begin_run_internal($1,$2)",[body.runToken,body.clientVersion]))[0];
   if(drop&&body.action==='begin')throw Error('lost begin ACK after SQL commit');
   return {ok:true,json:async()=>({accepted:result.accepted,runToken:result.run_token,stageIds:result.stage_ids})};
 }});
 ctx.beginOfficialRun=client.beginOfficialRun;
 const count=()=>scalar("select count(*)::int from private.tomatoku_canonical_start_evidence_v1 where kind='verified'");
 async function attempt(playId,name){
   const before=await count();
   const {status,runToken}=await client.prepareOfficialRun({playerName:name});
   assert.equal(status,'ok');
   assert.equal(await count(),before);
   Object.assign(ctx,{phase:PHASE.COUNTDOWN,activePlayId:playId,pendingPlay:{name,mode:'official',runToken,playId}});
   api.prepareFirstStage(playId);
   await frames.shift()();
   assert.equal(await count(),before+1);
   return runToken;
 }
 const lost=await attempt('failed','one');
 assert.equal(ctx.phase,PHASE.HOME);
 assert.equal(await scalar("select count(*)::int from private.tomatoku_runs_v1 where run_token=$1 and status='active' and started_at is not null",[lost]),1);
 assert.equal(frames.length,0);
 assert.deepEqual(enabled,[]);
 assert.deepEqual(legacy,[]);
 drop=false;
 await assert.rejects(query("select * from public.tomatoku_begin_run_internal($1,$2)",[lost,'tomatooku-web-3.0.0-verified-competition-v1']),/run cannot begin/);
 assert.equal(await count(),1);
 const ok=await attempt('success','two');
 assert.notEqual(ok,lost);
 assert.deepEqual(actions,['prepare','begin','prepare','begin']);
 assert.equal(ctx.session.runToken,ok);
 assert.equal(ctx.session.officialStageIds.length,3);
 assert.deepEqual(Array.from(ctx.session.officialStageIds),await scalar("select stage_ids from private.tomatoku_runs_v1 where run_token=$1",[ok]));
 frames.shift()();
 assert.deepEqual(enabled,[]);
 frames.shift()();
 assert.deepEqual(enabled,['success']);
 assert.deepEqual(legacy,['success']);
 assert.equal(await count(),2);
 // Same handoff gates under an isolated opt-in. No public setting changes.
 const [{today,yesterday}]=await query("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) t");
 const edge=Date.parse(today+'T00:00:00+09:00');
 let now=edge-1000;
 const store=new Map(),sends=[];
 const storage={get length(){return store.size;},key:i=>[...store.keys()][i],
   getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const make=()=>api.createAnonymousStarts({storage,clock:()=>now,jitter:()=>0,send:async body=>{
   sends.push(JSON.parse(JSON.stringify(body)));
   const result=await db.transaction(async tx=>{
     await tx.exec('set local role anon');
     return (await tx.query("select public.tomatoku_record_guest_start_batch_v1($1::jsonb) as reply",[JSON.stringify(body.p_receipts)])).rows[0].reply;
   });
   if(sends.length===1) throw Error('lost guest ACK');
   return result;
 }});
 await db.query("update private.tomatoku_guest_start_control_v1 set enabled=true,first_day=$1::date",[yesterday]);
 ctx.ANONYMOUS_START_BATCH=true;
 ctx.anonymousStarts=make();
 function stage(playId,stageNumber,mode='official',playerName='',runToken=''){
   Object.assign(ctx,{activePlayId:playId,phase:PHASE.STAGE_TRANSITION,session:{playId,stageNumber,mode,playerName,runToken,startStage:noop}});
   api.startPlayingAfterBoardPaint(playId);
   frames.shift()();frames.shift()();
 }
 const first='11111111-1111-4111-8111-111111111111',again='22222222-2222-4222-8222-222222222222';
 stage('practice',1,'practice');
 stage('named',1,'official','two',ok);
 assert.equal(store.size,0);
 stage(first,1);stage(first,2);stage(first,3);
 assert.equal(store.size,1);
 now=edge+1000;stage(again,1);
 assert.equal(store.size,2);
 assert.deepEqual(legacy,['success']);
 now=edge+60999;
 await ctx.anonymousStarts.flush();
 assert.equal(sends.length,1); // Only the first row is due. Do not pull forward the second.
 assert.deepEqual(sends[0],{p_receipts:[{id:first,play_day:yesterday}]});
 const guestCount=()=>scalar("select count(*)::int from private.tomatoku_guest_starts_v1");
 assert.equal(await guestCount(),1);
 const retry=make();
 const row=id=>JSON.parse(storage.getItem(api.guestPrefix+id));
 const due=row(first).due;
 assert.equal(due,now+60000);
 now=due-1;
 await retry.flush(true);
 assert.deepEqual(sends[1],{p_receipts:[{id:again,play_day:today}]});
 assert.equal(row(first).status,'pending');
 assert.equal(row(again).status,'confirmed');
 now=due;
 await retry.flush(true);
 assert.equal(sends.length,2,'another accepted packet enforces one full minute');
 now=due+59998;
 await retry.flush(true);
 assert.equal(sends.length,2);
 now++;
 await retry.flush();
 assert.equal(sends.length,3);
 assert.deepEqual(sends[2],sends[0]);
 assert.equal(row(first).status,'confirmed');
 assert.equal(await guestCount(),2);
 assert.deepEqual(await query("select play_id::text id,play_day::text as day from private.tomatoku_guest_starts_v1 order by day"),
   [{id:first,day:yesterday},{id:again,day:today}]);
 assert.equal(await count(),2);
 console.log('OFF named begin ACK lost + success: verified evidence 2, playable 1, legacy handoff 1. Disposable opt-in guest: 2 starts, 3 sends, 2 original JST days, 0 extra counts.');
}finally{await db.close();}
