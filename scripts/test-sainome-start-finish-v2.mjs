import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const id=n=>'8b951da6-07ba-4cc4-b885-'+String(n).padStart(12,'0');

test('actual Sainome legacy procedures and exact v2 receipts coexist',async()=>{
 const db=await PGlite.create();
 const q=async(sql,args)=>(await db.query(sql,args)).rows[0];
 const send=async(p,seq,ids,names,days)=>(await q('select public.sainome_start_batch_v2($1,$2,$3,$4,$5) as response',[p,seq,ids,names,days])).response;
 const end=async(p,r,s,n)=>(await q('select public.sainome_finish_receipt_v2($1,$2,$3,$4) as response',[p,r,s,n])).response;
 const pg=`create role anon; create role authenticated; create role service_role; create schema private;
 create table public.games(game_slug text primary key,is_active boolean,score_order text);
 insert into public.games values('sainome_300_seconds',true,'desc');
 create table public.players(normalized_name text primary key,display_name text,created_at timestamptz,last_played_at timestamptz);
 create table public.game_scores(normalized_name text,game_slug text,display_name text,first_score integer,best_score integer,play_count integer,first_score_at timestamptz,best_score_at timestamptz,updated_at timestamptz,primary key(normalized_name,game_slug));
 create table public.score_runs(id bigint generated always as identity primary key,normalized_name text,game_slug text,play_id uuid,score integer,client_version text,created_at timestamptz,metadata jsonb default '{}');
 create table public.game_play_events(id bigint generated always as identity primary key,play_id text,game_slug text,normalized_name text,display_name text,ranking_score integer,result_type text,reached_wave integer,created_at timestamptz,score integer,client_version text);
 create table private.lab_counted_start_modes_v1(game_slug text primary key, enabled_at timestamptz, legacy_play_count bigint);
 create table private.lab_play_batch_modes_v1(game_slug text primary key);
 create table private.lab_counted_starts_v1(game_slug text, play_id uuid, started_at timestamptz);
 create table private.lab_play_batch_days_v1(game_slug text,play_day date,play_count bigint);
 create table private.game_play_sessions(game_slug text,normalized_name text,play_id uuid,started_at timestamptz);
 create schema lab_ranking_private;
 create schema jungle_gym_ranking;
 create table jungle_gym_ranking.runs(run_id uuid primary key,started_at timestamptz);
 create table jungle_gym_ranking.batch_start_days_v1(run_id uuid references jungle_gym_ranking.runs,play_day date);
 create schema ikagetto_ranking_private;create table ikagetto_ranking_private.runs(mode text,started_at timestamptz);
 create schema inubo_ranking_private;create table inubo_ranking_private.runs(run_id uuid,started_at timestamptz);
 create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);
 create schema medjed_ranking_private;create table medjed_ranking_private.runs(started_at timestamptz);
 create schema songen3_online_ranking;create table songen3_online_ranking.events(started_at_ms bigint, kind text);
 create table private.kamereoru_launches(received_at timestamptz);
 create table private.sabasaba_run_sessions(game_slug text,started_at timestamptz);
 create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);
 create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);
 create table private.iroate_guest_plays_v1(started_at timestamptz);
 create table private.ironarabe_guest_plays_v1(started_at timestamptz);
 create table private.takkeu_guest_plays_v1(started_at timestamptz);
 create view private.lab_start_receipt_jst_all_v1 as select null::uuid play_id,null::text game_slug,null::date play_day where false;
 create view private.lab_dedicated_receipt_jst_v1 with (security_invoker=true) as
   select 'jungle_gym_ranking.runs'::text source,'junglegym_onigokko'::text game_slug,run_id as receipt_id,play_day
   from jungle_gym_ranking.batch_start_days_v1;
 create function private.get_game_player_counts_v1(text) returns table(play_count integer)
   language sql stable as $$ select s.play_count from public.game_scores s where s.game_slug=$1 $$;
 create function public.normalize_player_name(text) returns text language sql immutable as $$ select lower(btrim($1)) $$;`;
 try {
  await db.exec(pg);
  await db.exec(await read('./fixtures/legacy-sainome-functions-fixture.sql'));
  await db.exec(await read('../docs/chameleonjp-lab/sql/sainome-start-finish-v2.sql'));
  assert.equal((await q('select private.set_sainome_start_accepting_v2(true) as ok')).ok,false);
  const j=await read('../docs/chameleonjp-lab/sql/junglegym-start-batch-v1.sql'), g=await read('../docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql');
  const dateSig='create or replace function lab_ranking_private.game_plays_between';
  await db.exec(j.slice(j.indexOf(dateSig),j.indexOf('notify pgrst')));
  // Reproduce the real reviewed lifetime predecessor before the guard. This
  // is still a lifetime-only fixture; don't reinstall its different dated reader.
  const counted=await read('../docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql');
  const originalStart=counted.indexOf('create or replace function public.get_game_play_stats');
  const originalEnd=counted.indexOf('\n$function$;',originalStart);
  assert.ok(originalStart>=0&&originalEnd>originalStart,'reviewed lifetime predecessor');
  await db.exec(counted.slice(originalStart,originalEnd+'\n$function$;'.length));
  const statsStart=g.indexOf('do $lifetime_patch$');
  const statsEnd=g.indexOf('do $period_patch$',statsStart);
  assert.ok(statsStart>=0&&statsEnd>statsStart,'shared lifetime SQL section boundaries');
  const lifetimeSql=g.slice(statsStart,statsEnd);
  assert.doesNotMatch(lifetimeSql,/game_plays_between|\b(begin|commit);/i);
  await db.exec(lifetimeSql);
  await db.exec(await read('../docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql'));
  const {today,yesterday}=await q("select (now() at time zone 'Asia/Tokyo')::date::text as today,((now() at time zone 'Asia/Tokyo')::date-1)::text as yesterday");
  const producer=id(1), alt=id(2), A=id(3), B=id(4), anon=id(5), absent=id(6);
  assert.equal((await send(producer,1,[A],['Same'],[today])).status,'disabled');
  assert.equal((await q('select private.set_sainome_start_accepting_v2(true) as ok')).ok,true);
  await db.exec("update private.sainome_start_policy_v2 set first_play_day=(now() at time zone 'Asia/Tokyo')::date-2");
  const v1=(await q("select public.record_game_play('Same','sainome_300_seconds','play','sainome-web-3') as response")).response;
  assert.equal(v1.accepted,true);
  assert.equal((await end(producer,A,id(20),500)).reason,'receipt_pending');
  assert.equal((await send(producer,1,[A,B,anon,absent],['Same','Same',null,'Retire'],[yesterday,today,today,today])).accepted_through,4);
  assert.equal((await send(producer,1,[A,B],['Same','Same'],[yesterday,today])).accepted_through,4);
  assert.equal((await send(alt,1,[A],['Same'],[yesterday])).reason,'receipt_conflict');
  assert.equal((await end(alt,A,id(20),500)).reason,'receipt_owner');
  assert.equal((await end(producer,anon,id(21),50)).reason,'receipt_owner');
  assert.equal((await q("select count(*)::int as n from public.game_play_events where normalized_name='same'")).n,1);
  assert.equal((await end(producer,B,id(22),0)).accepted,true);
  assert.equal((await q("select result_type, ranking_score from public.game_play_events where play_id=$1",[B])).result_type,'retire');
  assert.equal((await q("select ranking_score from public.game_play_events where play_id=$1",[v1.play_id])).ranking_score,null);
  const legacy=await q("select * from public.submit_score('Same','sainome_300_seconds',300,'sainome-web-3')");
  assert.equal(legacy.accepted,true);
  assert.equal((await q("select ranking_score from public.game_play_events where play_id=$1",[v1.play_id])).ranking_score,300);
  assert.equal((await q("select ranking_score from public.game_play_events where play_id=$1",[B])).ranking_score,0);
  const first=await end(producer,A,id(20),500);
  assert.equal(first.result_best_score,500);
  assert.equal(first.result_play_count,3);
  assert.deepEqual(await end(producer,A,id(20),500),first);
  assert.equal((await end(producer,A,id(20),501)).reason,'result_conflict');
  assert.equal((await end(producer,absent,id(20),700)).reason,'result_identity_conflict');
  assert.equal((await q("select count(*)::int as n from public.score_runs where normalized_name='retire'")).n,0);
  assert.equal((await q("select play_count,best_score from public.game_scores where normalized_name='retire'")).best_score,0);
  assert.deepEqual(await q("select play_day::text as original_day,(accepted_at at time zone 'Asia/Tokyo')::date::text as acceptance_day from private.sainome_start_receipts_v2 where play_id=$1",[A]),{original_day:yesterday,acceptance_day:today});
  assert.equal((await q("select count(*)::int as n from public.game_play_events where play_id=$1",[absent])).n,0);
  const range=async (from,n)=>Number((await q(`select play_count from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+$2::int)::timestamp at time zone 'Asia/Tokyo')
    where game_slug='sainome_300_seconds'`,[from,n]))?.play_count??0);
  assert.equal(await range(yesterday,1),1);
  assert.equal(await range(today,1),4); // legacy + new B, guest, abandoned named
  assert.equal(await range(yesterday,2),5);
  assert.equal(await range(yesterday,0),0);
  const lifetime=await q("select total_play_count::int as plays,player_count::int as players from public.get_game_play_stats('sainome_300_seconds')");
  assert.deepEqual(lifetime,{plays:5,players:2});
  await db.exec('set role anon');
  try { await assert.rejects(q('select * from private.sainome_start_receipts_v2'),/permission denied/); }
  finally { await db.exec('reset role'); }
  const diagnosticSql=await read('../docs/chameleonjp-lab/sql/sainome-rollout-diagnostic-v2.sql');
  await assert.rejects(db.exec(diagnosticSql),/acceptance must be off/);
  await db.exec('rollback');
  assert.equal((await q('select private.set_sainome_start_accepting_v2(false) as ok')).ok,true);
  const acl=() => q("select proacl::text as acl from pg_proc where oid='public.sainome_start_batch_v2(uuid,bigint,uuid[],text[],date[])'::regprocedure");
  const aclBefore=await acl();
  await db.exec(diagnosticSql);
  assert.deepEqual(await acl(),aclBefore);
  await assert.rejects(db.exec(diagnosticSql),/Unexpected Sainome v2 receiver body/);
  await db.exec('rollback');

  assert.equal((await send(producer,5,[id(12)],[null],[today])).status,'disabled');
  assert.equal((await end(producer,absent,id(24),0)).accepted,true); // recorded results can drain during rollback
  assert.equal((await q('select private.set_sainome_start_accepting_v2(true) as ok')).ok,true);
  await db.exec("update private.sainome_start_policy_v2 set first_play_day=(now() at time zone 'Asia/Tokyo')::date");
  const mixed=await send(producer,5,[id(32),id(31)],['Later','Old'],[today,yesterday]);
  assert.deepEqual(mixed,{status:'invalid',reason:'before_rollout',accepted_through:4,rejected_slot:6,first_play_day:today});
  const overlap=await send(producer,4,[absent,id(31)],['Retire','Old'],[today,yesterday]);
  assert.deepEqual(overlap,{...mixed,rejected_slot:5});
  const conflict=await send(producer,5,[A],['Same'],[yesterday]);
  assert.equal(conflict.reason,'receipt_conflict');
  assert.equal('rejected_slot' in conflict,false);
  assert.equal((await q("select count(*)::int as n from private.sainome_start_receipts_v2")).n,4);
  assert.equal((await q("select acknowledged::int as n from private.sainome_start_cursor_v2 where producer_id=$1",[producer])).n,4);
  assert.deepEqual(await end(producer,A,id(20),500),first);

 } finally {await db.close();}
});
