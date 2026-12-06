import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const id=n=>'7ae0450a-ec25-41f8-9216-'+String(n).padStart(12,'0');
const NORMAL='sabasaba_normal',ENDLESS='sabasaba_endless';
const support=`
alter table public.games add column game_url text,add column submission_mode text;
insert into public.games(game_slug,is_active,game_url,submission_mode) values
('sabasaba_normal',true,'https://chameleonjp-lab.github.io/sabasaba/','verified'),
('sabasaba_endless',true,'https://chameleonjp-lab.github.io/sabasaba/','verified'),
('other_mode',true,'https://chameleonjp-lab.github.io/other/','common');
create table public.players(normalized_name text primary key,display_name text,created_at timestamptz,last_played_at timestamptz);
create table public.game_scores(normalized_name text,game_slug text,display_name text,first_score integer,
 best_score integer,play_count integer,first_score_at timestamptz,best_score_at timestamptz,updated_at timestamptz,
 ranking_status text,ranking_note text,ranking_status_updated_at timestamptz,primary key(normalized_name,game_slug));
alter table public.score_runs add column id bigint generated always as identity, add column score int,
 add column client_version text,add column metadata jsonb default '{}';
create function public.normalize_player_name(value text) returns text immutable language sql
 as $$select lower(btrim(coalesce(value,'')))$$;
create or replace function private.get_game_player_counts_v1(text) returns table(display_name text,play_count integer)
language sql as $$ select s.display_name,s.play_count from public.game_scores s where s.game_slug=$1
  union all select f.display_name,f.play_count from private.named_fixture f where f.game_slug=$1 $$;
create table private.lab_counted_start_modes_v1(game_slug text primary key,legacy_play_count bigint,enabled_at timestamptz);
create table private.lab_counted_starts_v1(play_id uuid primary key, game_slug text,started_at timestamptz);
create table private.lab_play_batch_modes_v1(game_slug text primary key);
create table private.lab_play_batch_days_v1(game_slug text,play_day date,play_count bigint);
create table private.lab_play_batch_highwater_v1(game_slug text,play_day date,producer_id uuid,accepted_total bigint);
create schema santa_records_private;
create table santa_records_private.runs(run_id uuid primary key,started_at timestamptz not null,participant_id uuid);
create table santa_records_private.start_batch_run_days_v1(run_id uuid primary key references santa_records_private.runs,play_day date not null);
alter table ikagetto_ranking_private.runs add column run_id uuid;
alter table medjed_ranking_private.runs add column id uuid;
create table inubo_ranking_private.guest_batch_start_days_v1(run_id integer primary key,play_day date not null);
create table ikagetto_ranking_private.batch_start_days_v1(run_id uuid primary key,play_day date not null);
create table medjed_ranking_private.batch_days_v1(run_id uuid primary key,play_day date not null);
create view private.lab_start_receipt_jst_all_v1 as select null::uuid as play_id,null::text as game_slug,null::date as play_day where false;
alter table jungle_gym_ranking.runs add column run_id uuid;
create table jungle_gym_ranking.batch_start_days_v1(run_id uuid primary key,play_day date);
create table private.sainome_start_receipts_v2(play_id uuid primary key,play_day date,score_run_id bigint,event_id bigint,normalized_name text);
alter table public.game_play_events add column id bigint generated always as identity;
`;
test('dedicated overlay adds anonymous lifetime/period once and retains old history, same UUID in unrelated authority',async()=>{
 const db=await PGlite.create();
 const q=async(sql,args)=>(await db.query(sql,args)).rows[0];
 const rows=async(sql,args)=>(await db.query(sql,args)).rows;
 const enabled=async(s,on)=>(await q('select private.set_sabasaba_anonymous_batch_v1($1,$2) as enabled',[s,on])).enabled;
 const send=async(p,s,n,ids,days)=>(await q('select public.sabasaba_anonymous_start_batch_v1($1,$2,$3,$4,$5) as reply',[id(p),s,n,ids.map(id),days])).reply;
 const lifetime=async()=>Number((await q("select total_plays as n from lab_ranking_private.play_summary_v1()")).n);
 const stats=async s=>Number((await q('select total_play_count as n from public.get_game_play_stats($1)',[s])).n);
 const range=async(frameday,days)=>Object.fromEntries((await rows(`select game_slug,play_count
      from lab_ranking_private.game_plays_between($1::date::timestamp at time zone 'Asia/Tokyo',
      ($1::date+$2::int)::timestamp at time zone 'Asia/Tokyo')`,[frameday,days])).map(x=>[x.game_slug,Number(x.play_count)]));
 try{
  const foundation=(await read('./fixtures/lab-batch-foundation.sql'))
    .replace('create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);','')
    .replaceAll('like private.sabasaba_run_sessions','game_slug text,started_at timestamptz');
  await db.exec(foundation);
  await db.exec(support);
  await db.exec(await read('./fixtures/sabasaba-legacy-sessions.sql'));
  const oldReaders=await read('../docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql'), oldSummary=await read('../docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql');
  await db.exec(oldReaders.slice(oldReaders.indexOf('create or replace view'),oldReaders.indexOf('create function private.sainome_receipt_reader_installed')));
  await db.exec(oldSummary.slice(oldSummary.indexOf('create function lab_ranking_private.play_summary_v1()'),oldSummary.indexOf('revoke all on function lab_ranking_private.play_summary_v1()')));
  await db.exec(oldSummary.match(/create or replace function public\.lab_monthly_game_plays_v1[\s\S]*?\$body\$;/)[0]);
  const post129=await read('../docs/chameleonjp-lab/sql/lab-dedicated-start-receipts-v3-guarded.sql');
  await db.exec(await read('./fixtures/lab-dedicated-start-v3/20261204_santa_play_stats_v1.sql'));
  await db.exec(await read('./fixtures/lab-dedicated-start-v3/20261207_santa_start_window_v1.sql'));
  const overlay=await read('../docs/chameleonjp-lab/sql/sabasaba-lab-readers-v1.sql');
  const {today,yesterday}=await q("select (now() at time zone 'Asia/Tokyo')::date::text as today,((now() at time zone 'Asia/Tokyo')::date-1)::text as yesterday");
  await q("select * from public.start_sabasaba_run('old-normal','normal',$1,'sabasaba-web-2.0.0-verified-ranking')",[id(1)]);
  await q("select * from public.start_sabasaba_run('old-endless','endless',$1,'sabasaba-web-2.0.0-verified-ranking')",[id(2)]);
  await q("update private.sabasaba_run_sessions set started_at=($1::date::timestamp+interval '12 hours') at time zone 'Asia/Tokyo' where client_run_id=$2",[yesterday,id(1)]);
  await q("insert into private.lab_counted_start_modes_v1 values('other_mode',0,now()-interval '10 days')");
  await q("insert into private.lab_counted_starts_v1 values($1,'other_mode',now())",[id(3)]);
  assert.equal(await lifetime(),3);
  assert.deepEqual(await range(yesterday,2),{[NORMAL]:1,[ENDLESS]:1,other_mode:1});
  await db.exec(await read('../docs/chameleonjp-lab/sql/sabasaba-anonymous-start-batch-v1.sql'));
  assert.equal(await enabled(NORMAL,true),false);
  await assert.rejects(db.exec(overlay),/Expected audited Lab readers before Sabasaba overlay/);
  await db.exec('rollback');
  await db.exec(post129);
  assert.equal(await lifetime(),3);
  const beforeRange=await q("select md5(prosrc) as m from pg_proc where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure");
  await db.exec(overlay);
  assert.deepEqual(await q("select md5(prosrc) as m from pg_proc where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure"),beforeRange);
  assert.equal((await q("select md5(prosrc) as m from pg_proc where oid='lab_ranking_private.play_summary_v1()'::regprocedure")).m,'993d027aacb77b188b5e09eb75363a44');

  assert.equal(await lifetime(),3);
  assert.deepEqual(await range(yesterday,2),{[NORMAL]:1,[ENDLESS]:1,other_mode:1});
  assert.ok(await enabled(NORMAL,true));
  assert.ok(await enabled(ENDLESS,true));
  await db.exec("update private.sabasaba_anonymous_batch_policy_v1 set first_day=(now() at time zone 'Asia/Tokyo')::date-5");
  // Hard conflict on suffix cannot leave its earlier valid row half-accepted.
  assert.equal((await send(98,NORMAL,1,[9,1],[today,today])).reason,'different_receipt_path');
  assert.equal((await q("select count(*)::int as n from private.sabasaba_anonymous_starts_v1")).n,0);
  assert.equal((await send(91,NORMAL,1,[3],[yesterday])).accepted_through,1);
  assert.equal((await send(92,ENDLESS,1,[4],[today])).accepted_through,1);
  assert.equal((await send(93,NORMAL,1,[3],[yesterday])).accepted_through,1);
  assert.deepEqual(await range(yesterday,1),{[NORMAL]:2});
  assert.deepEqual(await range(today,1),{[ENDLESS]:2,other_mode:1});
  assert.equal(await lifetime(),5);
  assert.equal(await stats(NORMAL),2);assert.equal(await stats(ENDLESS),2);
  assert.deepEqual(await range(today,0),{});
  const part=await q(`select play_count::int as n from lab_ranking_private.game_plays_between(
     ($1::date::timestamp+interval '23 hours') at time zone 'Asia/Tokyo',
     ($1::date::timestamp+interval '23 hours 30 minutes') at time zone 'Asia/Tokyo') where game_slug='sabasaba_normal'`,[yesterday]);
  assert.equal(part.n,1); // JST whole-overlap policy, without moving legacy noon.
  await db.exec("insert into private.lab_play_batch_modes_v1 values('sabasaba_normal')");
  assert.equal(await enabled(NORMAL,true),false);
  assert.equal((await send(91,NORMAL,2,[10],[today])).status,'disabled');
  assert.equal(await stats(NORMAL),2);
 } finally {await db.close();}
});
