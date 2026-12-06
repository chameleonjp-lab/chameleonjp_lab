// Run ONLY through the existing guarded native Postgres fixture's psql wrapper.
// This module owns neither a connection nor a child process; no URL is accepted.
import assert from 'node:assert/strict';

const rows = 20;
const perProducer = 5;
const repetitions = 3;
const id = n => `c011ec70-0000-4000-8000-${String(n).padStart(12, '0')}`;
const columns = "path text, trial int, microseconds double precision, request_bytes int, response_bytes int, okay boolean";

function invocation({path, trial, producer, start}) {
  const old = path === 'legacy';
  const slug = `fixture_timing_${old ? 'l' : 'b'}${trial}`; // both names equally long
  const key = id(trial * 1000 + producer * 10 + (old ? start : 0));
  const request = old ? `json_build_object('p_play_id','${key}','p_game_slug','${slug}')`
    : `json_build_object('p_producer_id','${key}','p_game_slug','${slug}','p_play_day',(statement_timestamp() at time zone 'Asia/Tokyo')::date,'p_total',${perProducer})`;
  const rpc = old ? `public.lab_record_play_start_v1('${key}','${slug}')`
    : `public.lab_record_play_start_batch_v1('${key}','${slug}',(statement_timestamp() at time zone 'Asia/Tokyo')::date,${perProducer})`;
  const responseOK = old ? 'answer is true'
    : `answer->>'status' = 'accepted' and (answer->>'accepted_total')::int = ${perProducer} and answer->>'retry_after_seconds' is null`;
  // The dependency on t precedes evaluating the volatile, real migration function.
  // q is materialized before the end timestamp. The measured interval excludes
  // COMMIT, client scheduling, JSON serialization/size calculation, HTTP and TLS.
  return `with t as materialized (select clock_timestamp() as before),
q as materialized (select before, case when before is not null then ${rpc} end as answer from t),
s as materialized (select clock_timestamp() as after,before,answer from q)
insert into timing_samples select '${path}',${trial},extract(epoch from (after-before))*1000000,
octet_length(replace(${request}::text,' ','')), octet_length(replace(answer::text,' ','')), (${responseOK})
from s;`;
}

export function buildBatchTimingSql() {
  const sql = [
    String.raw`do $guard$
begin
 if current_database() not in ('start_batch_fixture','lab_play_batch_fixture')
    or inet_server_addr() is not null
    or to_regprocedure('public.lab_record_play_start_v1(uuid,text)') is null
    or to_regprocedure('public.lab_record_play_start_batch_v1(uuid,text,date,bigint)') is null
    or (select count(*) from public.games where game_slug in ('fixture_normal','fixture_hard') and is_active) <> 2
    or exists (select 1 from public.games where game_slug like 'fixture_timing_%') then
   raise exception 'timing benchmark requires the fresh isolated native test fixture';
 end if;
end
$guard$;
set statement_timeout = '4s';
set lock_timeout = '1s';`,
    `create temp table timing_samples (${columns});`,
  ];
  for (let trial = 1; trial <= repetitions; trial++) {
    const slugs = [`fixture_timing_l${trial}`,`fixture_timing_b${trial}`];
    sql.push(`insert into public.games values ('${slugs[0]}',true),('${slugs[1]}',true);`,
      `do $enroll$ begin
if not private.enable_lab_counted_starts_v1('${slugs[0]}') or
   not private.enable_lab_counted_starts_v1('${slugs[1]}') or
   not private.set_lab_play_batch_v1('${slugs[1]}',true) then
raise exception 'fixture mode enrollment failed'; end if; end $enroll$;`);
    // Alternate path ordering to reduce (not eliminate) warm cache/plan effects.
    for (const path of trial % 2 === 1 ? ['legacy','batch'] : ['batch','legacy']) {
      for (let producer = 1; producer <= rows; producer++) {
        for (let start = 1; start <= (path === 'legacy' ? perProducer : 1); start++) {
          sql.push(invocation({path, trial, producer, start}));
        }
      }
    }
  }
  sql.push(`select json_build_object('scope','isolated-native-postgres-serial-sql',
 'pg_major',current_setting('server_version_num')::int/10000,
 'timing',json_agg(report order by trial,path)) from (
 select path, trial, count(*) as calls, count(*) filter (where okay is not true) as non_acceptances,
 round(sum(microseconds)::numeric/1000,3) as sql_sum_ms,
 round(percentile_cont(0.50) within group (order by microseconds)::numeric/1000,3) as sql_p50_ms,
 round(percentile_cont(0.95) within group (order by microseconds)::numeric/1000,3) as sql_p95_ms,
 sum(request_bytes) as request_body_bytes, sum(response_bytes) as response_body_bytes,
 (case when path='legacy' then
   (select count(*) from private.lab_counted_starts_v1 s where s.game_slug='fixture_timing_l'||trial)
  else
   (select sum(s.play_count) from private.lab_play_batch_days_v1 s where s.game_slug='fixture_timing_b'||trial)
 end) as credited_starts
 from timing_samples group by path,trial
 ) report;`);
  return sql.join('\n');
}

export function runBatchTiming(psql) {
  const report = JSON.parse(psql(buildBatchTimingSql()));
  assert.equal(report.scope,'isolated-native-postgres-serial-sql');
  assert.equal(report.timing.length,repetitions * 2);
  for (let trial = 1; trial <= repetitions; trial++) {
    for (const path of ['legacy','batch']) {
      const entry = report.timing.find(r => r.path === path && r.trial === trial);
      assert.ok(entry, `${path} trial ${trial}`);
      assert.equal(entry.calls, rows * (path === 'legacy' ? perProducer : 1));
      assert.equal(entry.credited_starts, rows * perProducer);
      assert.equal(entry.non_acceptances, 0);
      for (const key of ['request_body_bytes','response_body_bytes']) assert.ok(entry[key]>0);
      for (const key of ['sql_sum_ms','sql_p50_ms','sql_p95_ms']) assert.ok(Number.isFinite(entry[key]) && entry[key]>=0);
      assert.ok(entry.sql_p95_ms>=entry.sql_p50_ms);
    }
  }
  return report;
}

// Exercise the two paths under the same synthetic "mode already busy"
// condition, separately from the serial throughput sample. Reuse two guarded,
// distinct backend sessions only after runBatchTiming() has seeded the fixture.
// The 200 ms legacy wait is a chosen fixture lock timeout, not a live error rate.
export async function runBatchContention(a, b) {
  const lock = await a.query(`begin;
select game_slug from private.lab_counted_start_modes_v1 where game_slug='fixture_timing_l3' for update;
select pg_try_advisory_xact_lock(hashtextextended('lab-play-batch-v1:fixture_timing_b3',0));`);
  try {
    assert.equal(lock,'fixture_timing_l3\nt');
    const old = JSON.parse(await b.query(`begin;
set local lock_timeout='200ms';
create temp table timing_contention(value json) on commit drop;
do $p$
declare t timestamptz := clock_timestamp(); result text; begin
 begin
   perform public.lab_record_play_start_v1('${id(9001)}','fixture_timing_l3');
   result := 'unexpected_return';
 exception when lock_not_available then
   result := 'lock_timeout';
 end;
 insert into timing_contention values (json_build_object(
   'outcome',result,'elapsed_sql_ms',round((extract(epoch from (clock_timestamp()-t))*1000)::numeric,3)));
end $p$;
select value from timing_contention;
commit;`));
    const batch = JSON.parse(await b.query(`
with t as materialized (select clock_timestamp() as before),
q as materialized (
 select before,case when before is not null then
 public.lab_record_play_start_batch_v1('${id(9002)}','fixture_timing_b3',(statement_timestamp() at time zone 'Asia/Tokyo')::date,5)
 end as answer from t)
select json_build_object('outcome',answer,'elapsed_sql_ms',round((extract(epoch from (clock_timestamp()-before))*1000)::numeric,3)) from q;`));
    assert.equal(old.outcome,'lock_timeout');
    assert.deepEqual(batch.outcome,{status:'retry',accepted_total:null,retry_after_seconds:2});
    assert.equal(await b.query(`select
      (select count(*) from private.lab_counted_starts_v1 where game_slug='fixture_timing_l3') || ':' ||
      (select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_timing_b3');`),'100:100');
    return {scope:'forced-mode-contention-not-throughput', legacy_fixture_lock_timeout_ms:200, old, batch};
  } finally {await a.query('rollback;');}
}
