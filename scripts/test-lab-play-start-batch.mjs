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

test('mixed release: legacy and batch admissions have separate limits; unaccepted starts can retry', async () => {
 const db = await PGlite.create();
 const mode = 'fixture_overlap';
 try {
   await db.exec(fixture);
   for (const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql']) await db.exec(await source(name));
   await db.exec("insert into public.games values ('fixture_overlap',true); select private.enable_lab_counted_starts_v1('fixture_overlap'); select private.set_lab_play_batch_v1('fixture_overlap',true)");
   const jst = (await db.query('select '+todayExpr+'::text as day')).rows[0].day;
   const old = async n => (await db.query('select public.lab_record_play_start_v1($1,$2) as ok',
     ['bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0'),mode])).rows[0].ok;
   const fresh = async target => (await db.query('select '+f+'($1::uuid,$2,$3::date,$4::bigint) as r',[A,mode,jst,target])).rows[0].r;
   // One fixture clock for the old rolling window; batch uses clock_timestamp().
   await db.exec('begin');
   for(let n=1;n<=120;n++) assert.equal(await old(n),true);
   assert.equal(await old(121),false);
   assert.equal(await old(1),true); // replay when the prior response was not observed
   await db.exec('commit');
   assert.equal((await fresh(122)).accepted_total,30);
   await db.query("update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())+interval '10 minutes' where game_slug=$1",[mode]);
   for (const agreed of [60,90,120]) assert.equal((await fresh(122)).accepted_total,agreed);
   assert.deepEqual(await fresh(122),{status:'retry',accepted_total:120,retry_after_seconds:60});
   assert.equal((await fresh(120)).accepted_total,120);
   assert.equal((await fresh(119)).accepted_total,120);
   const total = async () => Number((await db.query('select total_play_count from public.get_game_play_stats($1)',[mode])).rows[0].total_play_count);
   assert.equal(await total(),240); // independent ceilings, not a shared 120-credit cap
   await db.query("update private.lab_counted_starts_v1 set started_at=now()-interval '2 minutes' where game_slug=$1",[mode]);
   await db.query("update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())-interval '2 minutes' where game_slug=$1",[mode]);
   assert.equal(await old(121),true);
   assert.equal(await old(121),true);
   assert.equal((await fresh(122)).accepted_total,122);
   assert.equal((await fresh(121)).accepted_total,122);
   assert.equal(await total(),243);
 } finally { await db.close(); }
});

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
   const coming=await batch(A,M,await day(1),1);
   assert.equal(coming.status,'retry');
   assert.equal(coming.reason,'day_pending');
   assert.ok(coming.retry_after_seconds>=1 && coming.retry_after_seconds<=480);
   assert.equal((await batch(A,M,await day(2),1)).reason,'clock_skew');
   assert.equal((await batch(A,M,await day(-366),1)).reason,'day_before_rollout');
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


test('Tokyo midnight and mixed old/new releases retain valid day streams',async()=>{
 const db=await PGlite.create();
 const {sendCumulativePlay}=await import('../play-start-batch.mjs');
 const rows=async(q,p=[]) => (await db.query(q,p)).rows;
 const scalar=async(q,p=[]) => (await rows(q,p))[0].n;
 try{
  await db.exec(fixture);
  for(const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql'])
    await db.exec(await source(name));
  const candidate=await source('lab-play-start-batch-v1.sql');
  const fn=candidate.match(/create function public\.lab_record_play_start_batch_v1\([\s\S]*?\$function\$;/)[0];
  await db.exec(candidate);
  await db.exec("insert into public.games values ('fixture_normal',true); insert into private.named_fixture values ('fixture_normal','synthetic',7);");
  await rows("select private.enable_lab_counted_starts_v1($1)",[M]);
  await rows("select private.set_lab_play_batch_v1($1,true)",[M]);
  await db.exec("update private.lab_play_batch_modes_v1 set first_play_day='2026-12-06'");
  const onlyReceiverClock=fn.replace('create function','create or replace function')
    .replaceAll('statement_timestamp()',"(current_setting('test.receiver_instant')::timestamptz)");
  await db.exec(onlyReceiverClock);
  const time=t=>rows("select set_config('test.receiver_instant',$1,false)",[t]);
  await time('2026-12-06T14:59:58Z');
  const wire=[], namedStream={producer:A,slug:M,day:'2026-12-07',total:2};
  const send=async (entry,oldServer=false)=>sendCumulativePlay({endpoint:'fixture',publishableKey:'fixture',fetch:async (_url,opt)=>{
    const b=JSON.parse(opt.body);wire.push(b);
    const result=oldServer?{status:'invalid',reason:'day_outside_rollout'}:(await rows(
      "select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as r",
      [b.p_producer_id,b.p_game_slug,b.p_play_day,b.p_total]))[0].r;
    return {ok:true,json:async()=>result};
  }},entry);
  const old=await send(namedStream,true);
  assert.equal(old.status,'retry');assert.ok(old.retryAfterSeconds>=300);
  assert.deepEqual(await send(namedStream),{status:'retry',retryAfterSeconds:2});
  assert.equal(await scalar("select count(*)::int as n from private.lab_play_batch_days_v1"),0);
  assert.equal((await send({...namedStream,producer:B,day:'2026-12-06',total:1})).acceptedTotal,1);
  assert.deepEqual(await send({...namedStream,day:'2026-12-08'}),{status:'retry',retryAfterSeconds:480});
  assert.deepEqual(await send({...namedStream,day:'2026-12-05'}),{status:'invalid',reason:'day_before_rollout'});
  await time('2026-12-06T15:00:01Z');
  assert.equal((await send(namedStream)).acceptedTotal,2);
  assert.deepEqual(wire[1],wire.at(-1));
  assert.equal((await send(namedStream)).acceptedTotal,2);
  assert.equal(await scalar("select sum(play_count)::int as n from private.lab_play_batch_days_v1"),3);
  assert.deepEqual((await rows("select play_day::text,play_count::int from private.lab_play_batch_days_v1 order by play_day"))
    .map(r=>[r.play_day,r.play_count]),[['2026-12-06',1],['2026-12-07',2]]);
  await db.exec("update private.named_fixture set play_count=8");
  const card=(await rows("select * from public.get_game_play_stats('fixture_normal')"))[0];
  assert.equal(Number(card.total_play_count),10); // 7 frozen named history + three starts
  assert.equal(Number(card.player_count),1);
 }finally{await db.close()}
});

test('guarded receiver-only upgrade preserves existing ACL and refuses drift',async()=>{
 const db=await PGlite.create();
 const row=async(q)=>(await db.query(q)).rows[0];
 try{
  const patch=await read('../docs/chameleonjp-lab/staged/common-start-midnight/upgrade-existing.sql');
  const p="public.lab_record_play_start_batch_v1(uuid,text,date,bigint)";
  const rights=()=>row("select proacl,proowner,proconfig from pg_proc where oid='"+p+"'::regprocedure");
  await assert.rejects(db.exec(patch),/differs from the reviewed version/);
  await db.exec('rollback');
  await db.exec(fixture);
  for(const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql'])
    await db.exec(await source(name));
  const staged=await source('lab-play-start-batch-v1.sql');
  // Simulate the old identical signature/settings by replacing only the revised day check.
  const old=staged.replace(/  if p_play_day < v_first_day then[\s\S]*?(?=  select h.accepted_total)/,
    "  if p_play_day < v_first_day or p_play_day > v_today then\n    return jsonb_build_object('status', 'invalid', 'reason', 'day_outside_rollout', 'accepted_total', null, 'retry_after_seconds', null);\n  end if;\n");
  assert.notEqual(old,staged);
  await db.exec(old);
  const before=await rights();
  await db.exec(patch);
  await db.exec(patch);
  assert.deepEqual(await rights(),before);
  await db.exec("alter function "+p+" set lock_timeout='2s'");
  await assert.rejects(db.exec(patch),/differs from the reviewed version/);
  await db.exec('rollback');
  assert.match(JSON.stringify((await rights()).proconfig),/2s/);
 }finally{await db.close()}
});

test('catalog cutover keeps legacy totals and ranking rows distinct from new browser starts', async () => {
 const db = await PGlite.create();
 const rows = async (sql, params) => (await db.query(sql, params)).rows;
 const one = async (sql, params) => (await rows(sql, params))[0];
 const stats = slug => one('select * from public.get_game_play_stats($1)', [slug]);
 const counts = async () => Object.fromEntries(Object.entries(await one(
   'select * from public.lab_play_summary_v1()')).map(([k,v]) => [k,Number(v)]));
 const historyId = '41111111-1111-4111-8111-111111111111';
 const oldTabId = '42222222-2222-4222-8222-222222222222';
 const producer = '43333333-3333-4333-8333-333333333333';
 try {
   await db.exec(fixture);
   await db.exec(`
     drop function private.get_game_player_counts_v1(text);
     alter table private.game_play_sessions add display_name text, add updated_at timestamptz;
     create table public.game_scores(game_slug text, normalized_name text, display_name text,
       play_count int, first_score int, best_score int, updated_at timestamptz, ranking_status text);
   `);
   const legacy = await source('20261013202016_restore_legacy_play_count_ranking.sql');
   const first = legacy.indexOf('create or replace function private.get_game_player_counts_v1');
   const next = legacy.indexOf('create or replace function public.get_play_count_ranking', first);
   assert.ok(first >= 0 && next > first, 'load the exact legacy per-player aggregation');
   await db.exec(legacy.slice(first,next));
   for (const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
     '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql']) await db.exec(await source(name));
   // Fixtures model different historical readers. They do not prove production enrollment.
   await db.exec(`
     insert into public.games values ('saisupi', true), ('kakomare', true);
     insert into public.game_scores values
       ('saisupi','same','Same',7,900,800,now(),null),
       ('saisupi','only','Only',4,700,660,now(),null),
       ('saisupi','exclude','Exclude',999,500,400,now(),'disqualified');
     insert into private.game_play_sessions
        values ('saisupi','same','${historyId}',now()-interval '36 hours','Same',now()),
               ('kakomare','one','${oldTabId}',now()-interval '36 hours','One',now());
     insert into public.score_runs values ('kakomare','one','${oldTabId}',now()-interval '34 hours');
   `);
   assert.deepEqual(await stats('saisupi'), {total_play_count:11,player_count:2});
   assert.deepEqual(await stats('kakomare'), {total_play_count:1,player_count:1});
   assert.equal((await counts()).last_7_plays, 2, 'linked named start/result contributes once');
   const today=(await one('select '+todayExpr+'::text as d')).d;
   const accept = (slug,total) => one(`select ${f}($1,$2,$3::date,$4) as r`,[producer,slug,today,total]);
   assert.equal((await accept('saisupi',2)).r.status,'disabled');
   for (const slug of ['saisupi','kakomare']) {
     assert.equal((await one('select private.enable_lab_counted_starts_v1($1) as ok',[slug])).ok,true);
     assert.equal((await one('select private.set_lab_play_batch_v1($1,true) as ok',[slug])).ok,true);
   }
   await db.exec("update public.game_scores set play_count=10 where game_slug='saisupi' and normalized_name='same'");
   assert.deepEqual(await stats('saisupi'), {total_play_count:11,player_count:2}, 'freeze old lifetime, not the ranking rows');
   const rank=()=>rows("select normalized_name,play_count,first_score,best_score from private.get_game_player_counts_v1('saisupi') order by normalized_name");
   const named=[
     {normalized_name:'only',play_count:4,first_score:700,best_score:660},
     {normalized_name:'same',play_count:10,first_score:900,best_score:800},
   ];
   assert.deepEqual(await rank(),named);
   for (const total of [2,2,1]) assert.equal((await accept('saisupi',total)).r.accepted_total,2);
   const freshOldTabId = '44444444-4444-4444-8444-444444444442';
   for (let i=0;i<2;i++) assert.equal((await one("select public.lab_record_play_start_v1($1,'kakomare') as ok",[freshOldTabId])).ok,true);
   for (let i=0;i<2;i++) assert.equal((await accept('kakomare',1)).r.accepted_total,1);
   assert.deepEqual(await stats('saisupi'), {total_play_count:13,player_count:2});
   assert.deepEqual(await stats('kakomare'), {total_play_count:3,player_count:1});
   assert.deepEqual(await counts(), {ranked_players:3,total_plays:16,today_plays:4,last_7_plays:6,last_30_plays:6});
   assert.deepEqual(await rows("select * from public.lab_monthly_game_plays_v1() order by game_slug"),[
     {game_slug:'kakomare',play_count:3},{game_slug:'saisupi',play_count:3},
   ]);
   await one("select private.set_lab_play_batch_v1('saisupi',false)");
   assert.equal((await accept('saisupi',3)).r.status,'disabled');
   assert.deepEqual(await stats('saisupi'), {total_play_count:13,player_count:2});
   await one("select private.set_lab_play_batch_v1('saisupi',true)");
   assert.equal((await accept('saisupi',2)).r.accepted_total,2);
   assert.deepEqual(await stats('saisupi'), {total_play_count:13,player_count:2});
   assert.deepEqual(await rank(),named);
 } finally {await db.close();}
});

test('fresh receiver is closed and cannot overwrite existing play readers or V2', async()=>{
 const {verifyFreshClosedReceiver}=await import('../docs/chameleonjp-lab/staged/fresh-batch-receiver/verify.mjs');
 await verifyFreshClosedReceiver();
});

test('a close arriving during an ordinary send is tried once after that send settles', async () => {
 const {createPlayBatchSender}=await import('../play-start-batch.mjs');
 let release;
 const transfer=new Promise(resolve=>{release=resolve;});
 let started;
 const first=new Promise(resolve=>{started=resolve;});
 const claims=[],events=[];
 let serial=0;
 const sender=createPlayBatchSender({
   uuid:()=>String(++serial),
   now:()=>1860000000000,
   store:{
     async claim(now,owner,early){claims.push([owner,early]);return {key:early?'unsent':'ordinary'};},
     async settle(row,_when,result){events.push([row.key,result.status]);},
   },
   send:async row=>{
     if(row.key==='ordinary'){started();await transfer;throw new Error('transport closed');}
     return {status:'accepted',acceptedTotal:1};
   },
 });
 const open=sender.flush();
 await first;
 const hidden=sender.flush(true),pagehide=sender.flush(true);
 release();
 await Promise.all([open,hidden,pagehide]);
 assert.deepEqual(claims,[['1',false],['2',true]]);
 assert.deepEqual(events,[['ordinary','retry'],['unsent','accepted']]);
});

test('entrypoint keeps one close attempt while the start moves to the outbox',async()=>{
 const {runInNewContext}=await import('node:vm');
 const source=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
 const fixture=source.replace('const BATCH_MODES = Object.freeze({})',
   "const BATCH_MODES = Object.freeze({close_fixture:['default']})")
   .replaceAll(/import\('\.\/play-start-batch\.mjs(?:'\+[^)]*|\?retry='\+[^)]*|')\)/g,'Promise.resolve(fixtureBatch)')
   .replace(/^export /gm,'')+'\nglobalThis.record=recordPlayStart;';
 const stamp=1796569199000;
 const id='12345678-1234-4123-8123-123456789e00';
 for(const events of [false,true]) {
   const stores=new Map(),listeners={},flushed=[],written=[];
   const localStorage={get length(){return stores.size;},key:i=>[...stores.keys()][i],
    getItem:k=>stores.get(k)??null,setItem:(k,v)=>stores.set(k,v),removeItem:k=>stores.delete(k)};
   const location={origin:'https://chameleonjp-lab.github.io'};
   let signal,release;
   const moved=new Promise(resolve=>{signal=resolve;});
   const hold=new Promise(resolve=>{release=resolve;});
   const sandbox={location,localStorage,window:{location,addEventListener:(name,fn)=>{listeners[name]=fn;}},
     document:{visibilityState:'visible',addEventListener:(name,fn)=>{listeners[name]=fn;}},
     Date:{now:()=>stamp},setTimeout:()=>0,clearTimeout:()=>{},navigator:{onLine:true},
     fixtureBatch:{startPlayBatchInBrowser:()=>({
       record:async(...args)=>{signal();await hold;written.push(args);},
       flush:async early=>{flushed.push([early,written.length]);}
     })}};
   runInNewContext(fixture,sandbox);
   assert.equal(sandbox.record('close_fixture',{id,startedAt:stamp,requireBatch:true}),true);
   await moved;
   if(events){
     sandbox.document.visibilityState='hidden';
     listeners.visibilitychange();listeners.pagehide();
   }
   assert.deepEqual(flushed,[]);
   release();
   await new Promise(resolve=>setImmediate(resolve));
   assert.deepEqual(written,[['close_fixture',id,stamp,'default']]);
   assert.deepEqual(flushed,events?[[true,1]]:[]);
   assert.equal([...stores.keys()].some(k=>k.includes('batch-ingress')),false);
 }
});
