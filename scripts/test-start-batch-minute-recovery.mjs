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


test('hot mode keeps overflow pending, independent mode accepts, replay after next minute catches up exactly',async()=>{
 const db=await PGlite.create();
 try {
  await db.exec(fixture);
  for(const file of ["lab-counted-starts-v1.sql","20261128_lab_monthly_game_plays_v1.sql","20261130_lab_play_summary_v1.sql","lab-play-start-batch-v1.sql"]) await db.exec(await source(file));
  await db.exec("insert into public.games values ('fixture_normal',true),('fixture_hard',true)");
  for(const slug of [M,H]){
   assert.equal((await db.query('select private.enable_lab_counted_starts_v1($1) as ok',[slug])).rows[0].ok,true);
   assert.equal((await db.query('select private.set_lab_play_batch_v1($1,true) as ok',[slug])).rows[0].ok,true);
  }
  let calls=0;
  const batch=async (slug,id,total)=>{
    calls++;
    return (await db.query('select '+f+'($1,$2,'+todayExpr+',$3) as ack',[id,slug,total])).rows[0].ack;
  };
  const total=async slug=>Number((await db.query('select total_play_count from public.get_game_play_stats($1)',[slug])).rows[0].total_play_count);
  // Avoid crossing a real wall-clock minute during the first burst.
  while (new Date().getUTCSeconds() >= 55) await new Promise(r=>setTimeout(r,250));
  await db.exec('begin');
  for(const id of [A,B,C,D]){
    assert.equal((await batch(M,id,50)).accepted_total,30);
  }
  assert.equal(await total(M),120);
  const delayed=await batch(M,L,50);
  assert.equal(delayed.status,'retry');assert.equal(delayed.accepted_total,0);assert.equal(delayed.retry_after_seconds,60);
  assert.equal((await batch(H,A,7)).accepted_total,7);
  assert.equal(await total(H),7);
  await db.exec('commit');
  const nextMinute=()=>db.exec("update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())-interval '1 minute' where game_slug='fixture_normal'");
  await nextMinute();
  for(const id of [A,B,C,D])assert.equal((await batch(M,id,50)).accepted_total,50);
  assert.equal((await batch(M,L,50)).accepted_total,30);
  assert.equal(await total(M),230);
  await nextMinute();
  assert.equal((await batch(M,L,50)).accepted_total,50);
  assert.equal((await batch(M,L,50)).accepted_total,50,'lost ACK replay normally sends the same cumulative total');
  assert.equal((await batch(M,L,23)).accepted_total,50,'older out-of-order total cannot lower the recorded total');
  assert.equal(await total(M),250);
  assert.equal(await total(H),7);
  console.log(JSON.stringify({calls,hotAcceptedInitially:120,hotDurablyCounted:250,otherMode:7,unreceived:0}));
 }finally{await db.close();}
});
