// Node 24: node scripts/test-tomatooku-playable-witness.mjs <local-tomatooku>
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
 const proofs=new Map();
 const fingerprint=token=>createHash('sha256').update(token).digest('hex');
 function observe(){
   const s=ctx.session;
   if(ctx.phase!==PHASE.PLAYING||!s||s.mode!=='official'||s.stageNumber!==1||!s.runToken||
     s.playId!==ctx.activePlayId||ctx.cells.flat().length!==25||ctx.cells.flat().some(c=>c.disabled))return;
   const key=fingerprint(s.runToken);
   // Test-only client outbox. A hash is a link, not proof against a dishonest sender.
   if(!proofs.has(key))proofs.set(key,{hash:key,day:today});
 }
 const PHASE={COUNTDOWN:'countdown',STAGE_TRANSITION:'transition',HOME:'home',PLAYING:'playing',RETIRED:'retired'};
 const ctx={URL,AbortController,setTimeout,clearTimeout,PHASE,GAME_MODE:{OFFICIAL:'official',PRACTICE:'practice'},
   RANKING_CONFIG:{supabaseUrl:'https://tomato.invalid',supabasePublishableKey:'dummy-test-publishable-0000',
     rankingsEnabled:true,submissionsEnabled:true,competitionFunction:'offline',timeoutMs:8000},
   startInFlight:false,countdownRafId:null,session:null,pendingPlay:null,activePlayId:null,
   officialSubmissionPromise:null,cells:[],ANONYMOUS_START_BATCH:false,legacyStartCapture:{enabled:true,recordStart:()=>legacy.push(ctx.activePlayId)},
   setPhase:p=>ctx.phase=p,requestAnimationFrame:f=>frames.push(f),clearCountdownWork:noop,
   clearAsyncWork:noop,buildBoard:()=>{ctx.cells=Array.from({length:5},()=>Array.from({length:5},()=>({disabled:true})));},renderBoard:noop,updateHud:noop,startTimer:noop,monotonicNow:()=>1,
   setGameStatus:noop,t:s=>s,
   $:s=>s==='#player-name'?{}:null,loadPlayerName:()=>'',GameSession:class{
     constructor(playerName,random,options){Object.assign(this,options,{playerName,stageNumber:1});}
     startStage(){} retire(){}
   }};
 // Pinned pure JS, no network primitives in this context. UI, session and edge transport are doubles.
 const adapt=file=>files['game/src/'+file+'.js'].replace(/^import .*$/gm,'').replace(/^export /gm,'');
 const api=runInNewContext([adapt('ranking'),adapt('anonymous-start-batch'),
    section('isActivePlay','createPendingPlayId'),section('prepareFirstStage','setGameStatus'),
    main.match(/function setBoardInputEnabled[^]*?\n}/)[0],
    main.match(/function cancelActivePlay[^]*?\n}/)[0],
    '({setBoardInputEnabled,createRankingClient,prepareFirstStage,startPlayingAfterBoardPaint,createAnonymousStarts,guestPrefix})'].join('\n'),ctx);
 ctx.setBoardInputEnabled=on=>{
   api.setBoardInputEnabled(on);
   if(on){enabled.push(ctx.activePlayId);observe();}
 };
 let drop=true,unreachable=false;
 const client=api.createRankingClient(undefined,{fetch:async(url,options)=>{
   assert.equal(url,'https://tomato.invalid/functions/v1/offline');
   const body=JSON.parse(options.body);
   actions.push(body.action);
   if(unreachable&&body.action==='begin')throw Error('request never arrived');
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
   assert.equal(await count(),before+(unreachable?0:1));
   return runToken;
 }
 // The old guest switch stays OFF. No RPC or SQL change outside this temp table.
 const today=await scalar("select (statement_timestamp() at time zone 'Asia/Tokyo')::date::text");
 await run('create temp table witness(hash bytea primary key, play_day date not null)');
 const tokenSnapshot=t=>query("select status,started_at::text,expires_at::text,stage_ids from private.tomatoku_runs_v1 where run_token=$1",[t]);
 const confirmed=()=>scalar('select count(*)::int from witness');
 const deliver=async ({hash,day})=>{
   // No row on unknown/prepared attempts. Never infer confirmation from active status alone.
   const r=await query(`insert into witness(hash,play_day)
    select sha256(convert_to(run_token::text,'UTF8')),$2::date from private.tomatoku_runs_v1
      where game_slug='tomatoku_competition_v1' and status in ('active','completed') and started_at is not null
      and sha256(convert_to(run_token::text,'UTF8'))=decode($1,'hex')
      and $2::date between (started_at at time zone 'Asia/Tokyo')::date and (now() at time zone 'Asia/Tokyo')::date
    on conflict (hash) do nothing returning 1`,[hash,day]);
   if(r.length)return 'new';
   return await scalar('select exists(select 1 from witness where hash=decode($1,\'hex\') and play_day=$2::date)',[hash,day])?'duplicate':'hold';
 };
 unreachable=true;
 const absent=await attempt('no-request','absent');
 assert.equal((await tokenSnapshot(absent))[0].status,'prepared');
 assert.equal(await deliver({hash:fingerprint(absent),day:today}),'hold');
 unreachable=false;
 const lost=await attempt('lost-ack','lost');
 assert.equal((await tokenSnapshot(lost))[0].status,'active');
 assert.equal(ctx.phase,PHASE.HOME);
 assert.equal(proofs.size,0);
 assert.equal(frames.length,0);
 drop=false;
 const interrupted=await attempt('no-paint','interrupted');
 frames.shift()(); // First frame only. The next callback becomes stale.
 ctx.activePlayId=null;
 frames.shift()();
 assert.equal((await tokenSnapshot(interrupted))[0].status,'active');
 assert.deepEqual(enabled,[]);
 assert.equal(proofs.size,0);
 const ok=await attempt('playable','success');
 const original=await tokenSnapshot(ok);
 frames.shift()();
 assert.equal(proofs.size,0);
 frames.shift()();
 assert.deepEqual(enabled,['playable']);
 assert.deepEqual(legacy,['playable']);
 assert.equal(proofs.size,1);
 assert.equal(await count(),3);
 assert.equal(await confirmed(),0);
 const record=proofs.get(fingerprint(ok));
 assert.ok(record);
 ctx.session.stageNumber=2;
 ctx.phase=PHASE.STAGE_TRANSITION;
 api.startPlayingAfterBoardPaint('playable');frames.shift()();frames.shift()();
 assert.equal(proofs.size,1);
 assert.deepEqual(legacy,['playable']);
 const cold=JSON.parse(JSON.stringify(record));
 assert.equal(await deliver(record),'new'); // committed; ACK never delivered
 assert.equal(await deliver(cold),'duplicate');
 assert.equal(await deliver({...cold,day:'1999-01-01'}),'hold');
 assert.equal(await confirmed(),1);
 assert.equal(await scalar("select count(*)::int from private.tomatoku_runs_v1 r left join witness w on w.hash=sha256(convert_to(r.run_token::text,'UTF8')) where r.started_at is not null and w.hash is null"),2);
 assert.deepEqual(await tokenSnapshot(ok),original);
 assert.equal(await scalar("select count(*)::int from private.tomatoku_guest_start_control_v1 where enabled"),0);
 assert.equal(await scalar('select count(*)::int from public.score_runs'),0);
 assert.equal(await scalar('select count(*)::int from public.game_scores'),0);
 console.log('OFF: 4 prepared; 3 active (lost ACK, interrupted, playable); 1 playable witness, 1 duplicate replay, 0 score writes. Original start / expiry / stage IDs intact.');
}finally{await db.close();}
