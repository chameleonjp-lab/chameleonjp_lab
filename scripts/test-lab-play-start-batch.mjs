/** Local WASM PostgreSQL only. No network or production DB target. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const source = async name => {
  try { return await read('../docs/chameleonjp-lab/sql/' + name); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return read('./' + name); }
};
const fixture = "create role anon; create role authenticated; create role service_role;\n    create schema private; create schema ikagetto_ranking_private; create schema inubo_ranking_private;\n    create schema jungle_gym_ranking; create schema medjed_ranking_private; create schema songen3_online_ranking;\n    create table public.games(game_slug text primary key,is_active boolean);\n    create table private.game_play_sessions(game_slug text, normalized_name text, play_id uuid, started_at timestamptz);\n    create table public.score_runs(game_slug text, normalized_name text, play_id uuid, created_at timestamptz);\n    create table public.game_play_events(game_slug text, normalized_name text, play_id text, result_type text, created_at timestamptz);\n    create table ikagetto_ranking_private.runs(mode text, started_at timestamptz);\n    create table inubo_ranking_private.runs(run_id integer, started_at timestamptz);\n    create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);\n    create table private.kamereoru_launches(received_at timestamptz);\n    create table jungle_gym_ranking.runs(started_at timestamptz);\n    create table medjed_ranking_private.runs(started_at timestamptz);\n    create table songen3_online_ranking.events(kind text, started_at_ms bigint);\n    create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);\n    create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);\n    create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);\n    create table private.iroate_guest_plays_v1(started_at timestamptz);\n    create table private.ironarabe_guest_plays_v1(started_at timestamptz);\n    create table private.takkeu_guest_plays_v1(started_at timestamptz);\n  \n-- The dated-play tables come from the monthly-games fixture. Stand in for\n-- game-owned leaderboards and lifetime counters, which have separate contracts.\ncreate schema lab_ranking_private;\ngrant usage on schema lab_ranking_private to anon, authenticated;\ncreate table private.kamereoru_ta_launches(started_at timestamptz);\ncreate table private.kamereoru_bests(display_name text);\ncreate table private.kamereoru_ta_bests(display_name text);\ncreate table ikagetto_ranking_private.best_scores(display_name text);\ncreate table inubo_ranking_private.best(display_name text);\ncreate table jungle_gym_ranking.bests(display_name text);\ncreate table medjed_ranking_private.bests(display_name text);\nalter table songen3_online_ranking.events add column display_name text;\ncreate table private.named_fixture(game_slug text,display_name text,play_count integer);\ncreate function private.get_game_player_counts_v1(text) returns table(display_name text,play_count integer) language sql as $fixture$ select display_name,play_count from private.named_fixture where game_slug = $1 $fixture$;\n\ncreate function public.get_faitofuraito_play_stats_v1(text) returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.get_inubo_play_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 3::bigint $$;\ncreate function public.junglegym_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.medjed_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.songen3_online_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.ikagetto_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 9::bigint $$;\n";
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222';
const C='33333333-3333-4333-8333-333333333333', D='44444444-4444-4444-8444-444444444444';
const L='55555555-5555-4555-8555-555555555555';
const M='fixture_normal', H='fixture_hard';
const f='public.lab_record_play_start_batch_v1';
const todayExpr="(statement_timestamp() at time zone 'Asia/Tokyo')::date";

test('batch SQL preserves stream/date high-water, legacy counts and ACL',async()=>{
 const db = await PGlite.create();
 const rows=async (sql,params)=> (await db.query(sql,params)).rows;
 const batch=async (id,mode,day,total)=>(await rows('select '+f+'($1::uuid,$2::text,$3::date,$4::bigint) as r',[id,mode,day,total]))[0].r;
 const credited=async mode=>Number((await rows('select coalesce(sum(play_count),0) as n from private.lab_play_batch_days_v1 where game_slug=$1',[mode]))[0].n);
 const day=async n=>(await rows('select ('+todayExpr+' + $1::integer)::text as day',[n]))[0].day;
 const game=async mode=>(await rows('select * from public.get_game_play_stats($1)',[mode]))[0];
 async function dayAfterSetup() {
   await db.exec(fixture);
   await db.exec(await source('lab-counted-starts-v1.sql'));
   await db.exec(await source('20261128_lab_monthly_game_plays_v1.sql'));
   await db.exec(await source('20261130_lab_play_summary_v1.sql'));
   await db.exec(await source('lab-play-start-batch-v1.sql'));
   return day(0);
 }
 try {
   const jst=await dayAfterSetup();
   await db.exec("insert into public.games values ('fixture_normal',true),('fixture_hard',true),('fixture_dedicated',true),('fixture_hidden',false); insert into private.named_fixture values ('fixture_normal','synthetic',7)");
   assert.deepEqual(await batch(A,M,jst,1),{status:'disabled',accepted_total:null,retry_after_seconds:60});
   assert.equal((await rows("select private.set_lab_play_batch_v1('fixture_dedicated',true) as ok"))[0].ok,false);
   assert.equal((await rows("select private.set_lab_play_batch_v1('fixture_hidden',true) as ok"))[0].ok,false);
   for (const m of [M,H]) {
     await rows("select private.enable_lab_counted_starts_v1($1)",[m]);
     assert.equal((await rows("select private.set_lab_play_batch_v1($1,true) as ok",[m]))[0].ok,true);
   }
   // Earlier activation here is synthetic fixture setup, not a production date change.
   await db.exec("update private.lab_play_batch_modes_v1 set first_play_day="+todayExpr+"-365");
   assert.equal((await rows("select public.lab_record_play_start_v1($1,$2) as ok",[L,M]))[0].ok,true);
   assert.equal((await rows("select public.lab_record_play_start_v1($1,$2) as ok",[L,M]))[0].ok,true);
   assert.equal(Number((await game(M)).total_play_count),8);
   assert.deepEqual((await rows("select has_table_privilege('anon','private.lab_play_batch_highwater_v1','SELECT') as a, has_table_privilege('anon','private.lab_play_batch_days_v1','INSERT') as b"))[0],{a:false,b:false});
   await db.exec('set role anon');
   assert.equal((await batch(A,M,jst,18)).accepted_total,18);
   assert.equal((await batch(A,M,jst,22)).accepted_total,22);
   assert.equal((await batch(A,M,jst,22)).accepted_total,22);
   assert.equal((await batch(A,M,jst,20)).accepted_total,22);
   await db.exec('reset role');
   assert.equal(await credited(M),22);
   const s=await game(M);
   assert.equal(Number(s.total_play_count),30);
   assert.equal(Number(s.player_count),1);
   assert.equal((await batch(A,H,jst,2)).accepted_total,2); // mode independence
   const old=await day(-200);
   assert.equal((await batch(A,M,old,3)).accepted_total,3);
   assert.equal((await batch(A,M,old,3)).accepted_total,3);
   const daySlice=await rows("select play_count from lab_ranking_private.game_plays_between($1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo') where game_slug=$2",[old,M]);
   assert.equal(Number(daySlice[0].play_count),3);
   const prior=await rows("select play_count from lab_ranking_private.game_plays_between(($1::date-1)::timestamp at time zone 'Asia/Tokyo',$1::date::timestamp at time zone 'Asia/Tokyo') where game_slug=$2",[old,M]);
   assert.equal(prior.length,0);
   for(const bad of [0,-1,2147483648]) assert.equal((await batch(A,M,jst,bad)).reason,'invalid_input');
   assert.equal((await batch('00000000-0000-0000-0000-000000000001',M,jst,1)).reason,'invalid_input');
   assert.equal((await batch(A,M,await day(1),1)).reason,'day_outside_rollout');
   assert.equal((await batch(A,M,await day(-366),1)).reason,'day_outside_rollout');
   assert.equal((await batch(A,'fixture_dedicated',jst,1)).status,'disabled');
   assert.equal(await credited(M),25);
   // Pin admission minute forward for deterministic replay across minute boundaries.
   await db.exec("update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())+interval '10 minutes' where game_slug='fixture_normal'");
   for (const [target,ack] of [[80,30],[100,60],[80,80],[100,95]]) {
     assert.equal((await batch(B,M,jst,target)).accepted_total,ack);
   }
   const capped=await batch(B,M,jst,100);
   assert.equal(capped.status,'retry');
   assert.equal(capped.accepted_total,95);
   assert.equal(await credited(M),120);
   await db.exec("update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())-interval '2 minutes' where game_slug='fixture_normal'");
   assert.equal((await batch(B,M,jst,100)).accepted_total,100);
   assert.equal(await credited(M),125);
   await db.exec('begin');
   assert.equal((await batch(C,M,jst,7)).accepted_total,7);
   await db.exec('rollback');
   assert.equal(await credited(M),125);
   assert.equal((await rows('select producer_id from private.lab_play_batch_highwater_v1 where producer_id=$1',[C])).length,0);
   assert.equal((await batch(C,M,jst,7)).accepted_total,7);
   await rows("select private.set_lab_play_batch_v1($1,false)",[M]);
   assert.equal((await batch(D,M,jst,7)).status,'disabled');
   assert.equal(await credited(M),132);
   await rows("select private.set_lab_play_batch_v1($1,true)",[M]);
   assert.equal((await batch(C,M,jst,7)).accepted_total,7);
   assert.equal(await credited(M),132);
   assert.equal(Number((await game(M)).total_play_count),140);
 } finally { await db.close(); }
});

