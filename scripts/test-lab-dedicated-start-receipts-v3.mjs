import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const sql = file => readFile(new URL(file,import.meta.url),'utf8');
const santa='haken_no_santaclaus', other='fixture_other';
const id = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function exactStatement(source,re) {
 const m=source.match(re);if(!m)throw new Error('Pinned SQL source drift');return m[0];
}
const dateReader = await sql('../docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql');
const summary = await sql('../docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql');
for (const exactClosedReceiver of [false,true]) test(
  'Unified dedicated game days and guarded Santa replacement keep one authority per start: '+
  (exactClosedReceiver?'reviewed closed receiver':'reader fixture'), async()=>{
 const db=new PGlite();
 const rows=async(q,p=[]) => (await db.query(q,p)).rows;
 const row=async(q,p=[]) => (await rows(q,p))[0];
 const insertGeneric=async (slug,uuid,at)=>rows('insert into private.game_play_sessions (game_slug,normalized_name,play_id,started_at) values($1,$2,$3,$4)',[slug,'Fixture',uuid,at]);
 const set=async(on,audited)=>(await row('select lab_ranking_private.set_santa_dedicated_reader_v1($1,$2) as ok',[on,audited])).ok;
 const stats=async()=>row('select * from public.lab_play_summary_v1()');
 const monthly=async()=>Object.fromEntries((await rows('select * from public.lab_monthly_game_plays_v1()')).map(r=>[r.game_slug,Number(r.play_count)]));
 const slice=async(a,b)=>Object.fromEntries((await rows('select * from lab_ranking_private.game_plays_between($1,$2)',[a,b])).map(r=>[r.game_slug,Number(r.play_count)]));
 const asRole=async(db,fn)=>{await db.exec('set role anon');try{return await fn()}finally{await db.exec('reset role')}};
 try{
  await db.exec(await sql('fixtures/lab-batch-foundation.sql'));
  let readerFixture=await sql('fixtures/lab-dedicated-start-v3/reader-fixture.sql');
  if(exactClosedReceiver){
    const placeholders=/^create table private\.lab_play_batch_(?:modes|days|highwater)_v1[^\n]+;\n/gm;
    assert.equal(Array.from(readerFixture.matchAll(placeholders)).length,3);
    readerFixture=readerFixture.replace(placeholders,'');
  }
  await db.exec(readerFixture);
  const closedIntake=()=>row(`select
    (select count(*)::int from private.lab_play_batch_modes_v1) as modes,
    (select count(*)::int from private.lab_play_batch_days_v1) as credited_rows,
    has_function_privilege('anon','public.lab_record_play_start_batch_v1(uuid,text,date,bigint)','EXECUTE') as can_send`);
  if(exactClosedReceiver){
    await db.exec(await sql('../docs/chameleonjp-lab/staged/fresh-batch-receiver/receiver-only.sql'));
    assert.deepEqual(await closedIntake(),{modes:0,credited_rows:0,can_send:false});
  }
  for(const re of [
    /create or replace view private\.lab_dedicated_receipt_jst_v1[\s\S]*?;/,
    /create or replace function lab_ranking_private\.game_plays_between[\s\S]*?\$body\$;/,
    /create or replace function public\.get_game_play_stats[\s\S]*?\$function\$;/,
  ])await db.exec(exactStatement(dateReader,re));
  for(const re of [
    /create or replace function public\.lab_monthly_game_plays_v1[\s\S]*?\$body\$;/,
    /create function lab_ranking_private\.play_summary_v1[\s\S]*?\$body\$;/,
    /create function public\.lab_play_summary_v1[\s\S]*?\nend;/,
  ])await db.exec(exactStatement(summary,re));
  for(const re of [
    /revoke all on function lab_ranking_private\.play_summary_v1[^;]*;/,
    /grant execute on function lab_ranking_private\.play_summary_v1[^;]*;/,
    /revoke all on function public\.lab_play_summary_v1[^;]*;/,
    /grant execute on function public\.lab_play_summary_v1[^;]*;/,
  ]) await db.exec(exactStatement(summary,re));
  await db.exec(await sql('fixtures/lab-dedicated-start-v3/20261204_santa_play_stats_v1.sql'));
  await db.exec(await sql('fixtures/lab-dedicated-start-v3/20261207_santa_start_window_v1.sql'));
  await db.exec("insert into public.games values ('haken_no_santaclaus',true),('fixture_other',true); insert into private.named_fixture values ('fixture_other','Player',7);");
  const {day,older,previous,next,old}=await row(
    "select d::text as day,(d-2)::text as older,(d-1)::text as previous,(d+1)::text as next,(d-60)::text as old from (select (now() at time zone 'Asia/Tokyo')::date d)s");
  const jst=d=>d+'T00:00:00+09:00';
  await insertGeneric(other,id(1),jst(previous));
  // Existing dedicated history includes an old run outside the rolling month.
  for(const [n,date,person] of [[2,previous,id(21)],[3,day,null],[4,old,id(22)],[5,previous,null]])
    await rows('insert into santa_records_private.runs values($1,$2,$3)',[id(n),jst(date),person]);
  // Server assignment is current day; original JST day is two days earlier.
  await rows('update santa_records_private.runs set started_at=$1 where run_id=$2',[jst(day),id(5)]);
  await rows('insert into santa_records_private.start_batch_run_days_v1 values($1,$2)',[id(5),older]);
  await insertGeneric(santa,id(6),jst(previous));
  const card=await asRole(db,()=>row('select * from public.santa_play_stats_v1()'));
  const baseline=await stats(), beforeMonth=await monthly();
  assert.equal(Number(card.total_play_count),4);
  assert.deepEqual(beforeMonth,{[other]:1,[santa]:1});
  await db.exec(await sql('../docs/chameleonjp-lab/sql/lab-dedicated-start-receipts-v3-guarded.sql'));
  assert.deepEqual(await stats(),baseline);
  assert.deepEqual(await monthly(),beforeMonth);
  if(exactClosedReceiver)assert.deepEqual(await closedIntake(),{modes:0,credited_rows:0,can_send:false});
  assert.deepEqual(await asRole(db,()=>row('select * from public.santa_play_stats_v1()')),card);
  assert.equal(await set(true,true),false); // No count dropped if old generic evidence exists.
  assert.deepEqual(await stats(),baseline);
  assert.equal(Number((await row('select count(*) as n from private.game_play_sessions where game_slug=$1',[santa])).n),1);
  await rows('delete from private.game_play_sessions where game_slug=$1',[santa]); // fresh cold scenario ONLY in fixture
  assert.equal(await set(true,false),false); // Even zero needs old client verification.
  const cold=await stats();
  await rows('insert into private.lab_counted_start_modes_v1 values($1,now(),0)',[santa]);
  assert.equal(await set(true,true),false); // dormant enrollment also blocks
  await rows('delete from private.lab_counted_start_modes_v1 where game_slug=$1',[santa]);
  assert.equal(await set(true,true),true);
  const active=await asRole(db,stats);
  assert.equal(Number(active.total_plays)-Number(cold.total_plays),4);
  assert.equal(Number(active.today_plays)-Number(cold.today_plays),1);
  assert.equal(Number(active.last_7_plays)-Number(cold.last_7_plays),3);
  assert.equal(Number(active.last_30_plays)-Number(cold.last_30_plays),3);
  assert.equal(Number(active.ranked_players),Number(cold.ranked_players));
  assert.deepEqual(await monthly(),{[santa]:3,[other]:1});
  assert.deepEqual(await slice(jst(older),jst(previous)),{[santa]:1});
  assert.deepEqual(await slice(jst(previous),jst(day)),{[santa]:1,[other]:1});
  assert.deepEqual(await slice(jst(day),jst(next)),{[santa]:1});
  assert.deepEqual(await slice(jst(day),jst(day)),{});
  assert.deepEqual(await asRole(db,()=>row('select * from public.santa_play_stats_v1()')),card);
  await assert.rejects(asRole(db,()=>row('select lab_ranking_private.santa_legacy_evidence_v1()')),{code:'42501'});
  assert.equal(await set(false,false),true);
  assert.deepEqual(await stats(),cold);
  // Isolated verified identity cases: each run's accepted time stays today;
  // only its original JST contribution moves. Cleaning and cooking are not
  // silently folded into the Lab fishing total.
  const squid='ikagetto', medjed='medjedshin_ha_mamotteru', dog='inubo';
  await db.exec("insert into public.games values ('ikagetto',true),('inubo',true),('medjedshin_ha_mamotteru',true)");
  await rows("insert into ikagetto_ranking_private.runs (mode,started_at,run_id) values ('fishing',$1,$2),('fishing',$1,$3),('butcher',$1,$4),('cooking',$1,$5)",[jst(day),id(41),id(42),id(43),id(44)]);
  await rows('insert into medjed_ranking_private.runs (started_at,id) values ($1,$2),($1,$3)',[jst(day),id(51),id(52)]);
  await rows('insert into inubo_ranking_private.guest_starts values (61,$1),(62,$1),(63,$1)',[jst(day)]);
  await rows('insert into inubo_ranking_private.runs values (63,$1)',[jst(day)]);
  assert.deepEqual(await slice(jst(day),jst(next)),{[squid]:2,[medjed]:2,[dog]:3});
  await rows('insert into ikagetto_ranking_private.batch_start_days_v1 values ($1,$4),($2,$4),($3,$4)',[id(41),id(43),id(44),previous]);
  await rows('insert into medjed_ranking_private.batch_days_v1 values ($1,$2)',[id(51),previous]);
  await rows('insert into inubo_ranking_private.guest_batch_start_days_v1 values (61,$1),(63,$1)',[previous]);
  assert.deepEqual(await slice(jst(previous),jst(day)),{[other]:1,[squid]:1,[medjed]:1,[dog]:1});
  assert.deepEqual(await slice(jst(day),jst(next)),{[squid]:1,[medjed]:1,[dog]:2});
  await rows('insert into inubo_ranking_private.runs values (61,$1)',[jst(day)]);
  assert.deepEqual(await slice(jst(previous),jst(day)),{[other]:1,[squid]:1,[medjed]:1});
  assert.deepEqual(await slice(jst(day),jst(next)),{[squid]:1,[medjed]:1,[dog]:3});
 }finally{await db.close()}
});

// Exercise the exact reviewed Sabasaba follow-up after the unified readers.
await import('./test-sabasaba-start-batch.mjs');

// Check the disabled Tomato reader against both supported predecessor digests.
await import('./test-tomatoku-lab-reader-v1.mjs');

// Preserve original JST play days without changing Lab's TA display scope.
await import('./test-kamereoru-lab-period-v1.mjs');
