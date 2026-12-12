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


test('isolated Ironarabe legacy attribution around enrollment', async () => {
 const db = await PGlite.create();
 try {
   await db.exec(fixture);
   for (const n of ["lab-counted-starts-v1.sql","20261128_lab_monthly_game_plays_v1.sql","20261130_lab_play_summary_v1.sql","lab-play-start-batch-v1.sql"]) await db.exec(await source(n));
   await db.exec("insert into public.games values ('ironarabe',true); insert into private.ironarabe_guest_plays_v1 values (now() - interval '1 hour')");
   const sql="select total_play_count from public.get_game_play_stats('ironarabe')";
   const total=async()=>Number((await db.query(sql)).rows[0].total_play_count);
   const period=async()=>Number((await db.query("select play_count from lab_ranking_private.game_plays_between(now()-interval '2 hours',now()+interval '1 second') where game_slug='ironarabe'")).rows[0]?.play_count||0);
   const y=[];
   const record=async(tag,count)=>{const a=[await total(),await period()]; assert.deepEqual(a,[count,count]); y.push([tag,...a]);};
   await record('existing guest receipt',1);
   assert.equal((await db.query("select public.lab_record_play_start_v1($1,'ironarabe') as ok",[A])).rows[0].ok,false);
   assert.equal((await db.query("select private.enable_lab_counted_starts_v1('ironarabe') as ok")).rows[0].ok,true);
   await record('snapshot',1);
   // Model a dedicated receipt being persisted before its companion common receipt arrives.
   await db.exec("insert into private.ironarabe_guest_plays_v1 values(clock_timestamp())");
   await record('dedicated only after enrollment',1);
   assert.equal((await db.query("select public.lab_record_play_start_v1($1,'ironarabe') as ok",[B])).rows[0].ok,true);
   await record('matching common received',2);
   assert.equal((await db.query("select public.lab_record_play_start_v1($1,'ironarabe') as ok",[B])).rows[0].ok,true);
   await record('common retry unchanged',2);
   console.log(JSON.stringify(y));
 } finally {await db.close();}
});
test('isolated: late common companion after dedicated play was captured in the baseline', async () => {
 const db=await PGlite.create();
 try {
   await db.exec(fixture);
   for(const slug of ['iroate','ironarabe']) {
     await db.query('insert into public.games values ($1,true)',[slug]);
     await db.exec('alter table private.'+slug+'_guest_plays_v1 add column start_id uuid');
   }
   for(const n of ["lab-counted-starts-v1.sql","20261128_lab_monthly_game_plays_v1.sql","20261130_lab_play_summary_v1.sql","lab-play-start-batch-v1.sql"]) await db.exec(await source(n));
   for(const [slug,id] of [['iroate',A],['ironarabe',B]]) {
     await db.query('insert into private.'+slug+'_guest_plays_v1(started_at,start_id) values (now()-interval \'25 hours\',$1)',[id]);
     const n=async()=>Number((await db.query('select total_play_count from public.get_game_play_stats($1)',[slug])).rows[0].total_play_count);
     assert.equal(await n(),1);
     assert.equal((await db.query('select private.enable_lab_counted_starts_v1($1) as ok',[slug])).rows[0].ok,true);
     assert.equal(await n(),1);
     for(let i=0;i<2;i++) assert.equal((await db.query('select public.lab_record_play_start_v1($1,$2) as ok',[id,slug])).rows[0].ok,true);
     assert.equal(await n(),2);
     const r=(await db.query("select d.start_id=c.play_id as same_id, (d.started_at at time zone 'Asia/Tokyo')::date < (c.started_at at time zone 'Asia/Tokyo')::date as older_day from private."+slug+"_guest_plays_v1 d join private.lab_counted_starts_v1 c on c.play_id=d.start_id where c.game_slug=$1",[slug])).rows;
     assert.deepEqual(r,[{same_id:true,older_day:true}]);
     console.log(slug+': baseline 1 + same-ID late common 1 = 2; JST receipt days diverge');
   }
 } finally {await db.close();}
});

test('guard prevents new enrollment or reactivation for dual-route titles; other modes and stop still work', async () => {
 const db=await PGlite.create();
 try {
  await db.exec(fixture);
  for(const n of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql']) await db.exec(await source(n));
  await db.exec("insert into public.games values ('iroate',true),('ironarabe',true),('paripari',true),('example_single_path',true)");
  const enable=async(slug)=>(await db.query('select private.enable_lab_counted_starts_v1($1) as ok',[slug])).rows[0].ok;
  const batch=async(slug,accepting)=>(await db.query('select private.set_lab_play_batch_v1($1,$2) as ok',[slug,accepting])).rows[0].ok;
  assert.equal(await enable('ironarabe'),true);
  assert.equal(await batch('ironarabe',true),true);
  const acl="select oid::regprocedure::text as fn, proowner, proacl, prosecdef, proconfig from pg_proc where proname in ('enable_lab_counted_starts_v1','set_lab_play_batch_v1') order by fn";
  const rules=(await db.query(acl)).rows;
  const guard=await read('../docs/chameleonjp-lab/staged/dual-start-cutover/hold-unsafe-enrollment.sql');
  await db.exec(guard);
  await db.exec(guard);
  assert.deepEqual((await db.query(acl)).rows,rules);
  assert.equal(await enable('paripari'),false,'confirmed overlap must block first activation');
  assert.equal(await batch('paripari',true),false);
  assert.equal((await db.query("select count(*)::int as n from private.lab_counted_start_modes_v1 where game_slug='paripari'")).rows[0].n,0);
  assert.equal(await enable('iroate'),false);
  assert.equal(await enable('ironarabe'),false);
  assert.equal(await batch('ironarabe',false),true);
  assert.equal(await batch('ironarabe',true),false);
  assert.equal(await enable('example_single_path'),true);
  assert.equal(await batch('example_single_path',true),true);
  const active=(await db.query('select game_slug, accepting from private.lab_play_batch_modes_v1 order by game_slug')).rows;
  assert.deepEqual(active,[{game_slug:'example_single_path',accepting:true},{game_slug:'ironarabe',accepting:false}]);
  await db.exec("create or replace function private.set_lab_play_batch_v1(p_game_slug text,p_accepting boolean) returns boolean language sql as 'select false'");
  await assert.rejects(db.exec(guard),/Unknown definition or owner/);
  await db.exec('rollback');
  assert.equal(await batch('example_single_path',true),false,'unknown helper was left unchanged');
 } finally {await db.close();}
});

test('read-only audit matches receipts outside the window, counts conflicts and masks IDs',async()=>{
 const db=await PGlite.create();
 try {
  await db.exec(fixture);
  await db.exec("alter table private.game_play_sessions add column start_id uuid; alter table private.iroate_guest_plays_v1 add column start_id uuid; alter table private.ironarabe_guest_plays_v1 add column start_id uuid");
  const preflight=await read('../docs/chameleonjp-lab/staged/dual-start-cutover/audit-preflight.sql');
  const missing=(await db.query(preflight)).rows;
  assert.equal(missing.find(x=>x.relation==='private.lab_start_receipt_jst_v1').status,'missing');
  await db.exec("create table private.lab_counted_starts_v1(play_id uuid primary key,game_slug text,started_at timestamptz); create table private.lab_start_receipt_jst_v1(play_id uuid primary key,game_slug text,play_day date)");
  assert.ok((await db.query(preflight)).rows.every(x=>x.status==='ready'));
  await db.exec('grant usage on schema private to anon; set role anon');
  assert.ok((await db.query(preflight)).rows.every(x=>x.status==='unreadable'));
  await db.exec('reset role');

  await db.query("insert into private.iroate_guest_plays_v1(start_id,started_at) values ($1,'2026-12-09T14:59:59Z'),($2,'2026-12-09T15:00:01Z')",[A,C]);
  await db.query("insert into private.ironarabe_guest_plays_v1(start_id,started_at) values ($1,'2026-12-09T15:00:01Z'),($2,'2026-12-09T15:00:01Z')",[A,B]);
  await db.query("insert into private.lab_counted_starts_v1 values ($1,'iroate','2026-12-09T15:00:59Z'),($2,'iroate','2026-12-09T15:01:00Z'),($3,'iroate','2026-12-09T15:01:00Z'),($4,'ironarabe','2026-12-09T15:01:00Z')",[A,L,D,B]);
  await db.query("insert into private.lab_start_receipt_jst_v1 values ($1,'iroate','2026-12-08')",[A]);
  await db.query("insert into private.game_play_sessions(game_slug,normalized_name,start_id) values ('iroate','fixture',$1),('ironarabe','conflict',$2)",[D,B]);
  const query=await read('../docs/chameleonjp-lab/staged/dual-start-cutover/overlap-audit.sql');
  await db.exec('begin transaction isolation level repeatable read read only');
  const result=(await db.query(query,['2026-12-10','2026-12-11'])).rows;
  assert.deepEqual(result.map(x=>[x.slug,x.category,x.exact_start_day_known,x.receipts,x.receipt_day_disagreements]).sort(),[
   ['iroate','matched_guest',true,1,1],['iroate','common_unclassified',false,1,0],
   ['iroate','matched_named',false,1,0],['iroate','dedicated_only',false,1,0],
   ['ironarabe','dedicated_only',false,1,0],['ironarabe','named_guest_conflict',false,1,0]
  ].sort());
  const matchedGuest=async(lo,hi)=>(await db.query(query,[lo,hi])).rows.find(
   x=>x.slug==='iroate'&&x.category==='matched_guest')?.receipts??0;
  assert.equal(await matchedGuest('2026-12-09','2026-12-10'),1);
  assert.equal(await matchedGuest('2026-12-10','2026-12-11'),1);
  assert.equal(await matchedGuest('2026-12-09','2026-12-11'),1,'adjacent intake windows are not additive');
  assert.deepEqual((await db.query(query,['2026-12-01','2026-12-30'])).rows,[]);
  assert.ok(result.every(x=>Object.keys(x).sort().join(',')==='category,exact_start_day_known,receipt_day_disagreements,receipts,slug'));
  const anchored=await read('../docs/chameleonjp-lab/staged/dual-start-cutover/anchored-audit.sql');
  const readAnchored=async(lo,hi)=>(await db.query(anchored,[lo,hi])).rows;
  const countTagged=rows=>rows.reduce((sum,row)=>sum+row.receipts,0);
  const early=await readAnchored('2026-12-09','2026-12-10');
  const late=await readAnchored('2026-12-10','2026-12-11');
  const whole=await readAnchored('2026-12-09','2026-12-11');
  assert.equal(countTagged(early)+countTagged(late),countTagged(whole));
  assert.equal(early.some(row=>row.slug==='iroate'&&row.category==='matched_guest'),false);
  const exactOnly=await readAnchored('2026-12-08','2026-12-09');
  assert.deepEqual(exactOnly,[{slug:'iroate',category:'matched_guest',basis:'exact_start_day',assigned_day:new Date('2026-12-08T00:00:00Z'),receipts:1}]);
  assert.equal(countTagged(exactOnly)+countTagged(early)+countTagged(late),countTagged(await readAnchored('2026-12-08','2026-12-11')));
  assert.equal(late.some(row=>row.slug==='iroate'&&row.category==='matched_guest'),false);
  assert.equal(late.find(row=>row.slug==='ironarabe'&&row.category==='dedicated_only')?.basis,'earliest_receipt_day');
  await db.exec('commit');
 } finally { await db.close(); }
});

test('cumulative receipts cannot distinguish a delayed baseline start from a new one',async()=>{
 const outcomes=[];
 for(const delayedWasAlreadyCounted of [true,false]){
  const db=await PGlite.create();
  try{
   await db.exec(fixture);
   for(const slug of ['iroate','ironarabe']){
    await db.query('insert into public.games values ($1,true)',[slug]);
    await db.exec('alter table private.'+slug+'_guest_plays_v1 add column start_id uuid');
   }
   for(const n of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
     '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])await db.exec(await source(n));
   const rows=[];
   for(const slug of ['iroate','ironarabe']){
    // Ground truth tells the fixture whether A was already represented. Neither A nor
    // the identity of any single play is present in the cumulative request.
    await db.query('insert into private.'+slug+'_guest_plays_v1 values (clock_timestamp()-interval \'1 second\',$1)',
      [delayedWasAlreadyCounted?A:L]);
    const snapshot=async()=> [
      Number((await db.query('select total_play_count from public.get_game_play_stats($1)',[slug])).rows[0].total_play_count),
      Number((await db.query('select play_count from public.lab_monthly_game_plays_v1() where game_slug=$1',[slug])).rows[0]?.play_count??0)
    ];
    assert.deepEqual(await snapshot(),[1,1]);
    assert.equal((await db.query('select private.enable_lab_counted_starts_v1($1) as ok',[slug])).rows[0].ok,true);
    assert.equal((await db.query('select private.set_lab_play_batch_v1($1,true) as ok',[slug])).rows[0].ok,true);
    const body=[C,slug,1];
    const submit=async()=>(await db.query(`select ${f}($1,$2,${todayExpr},$3) as response`,body)).rows[0].response;
    const one=await submit(),replay=await submit(),counts=await snapshot();
    assert.equal(one.status,'accepted');assert.equal(one.accepted_total,1);
    assert.deepEqual(replay,one,'a byte-for-byte aggregate retry is idempotent');
    assert.deepEqual(counts,[2,2]);
    rows.push({body,one,replay,counts});
   }
   outcomes.push(rows);
  }finally{await db.close();}
 }
 assert.deepEqual(outcomes[0],outcomes[1],'identical aggregate inputs give identical reader results despite different underlying play identity');
 const correctUniqueCounts=[1,2]; // Already covered in the old ledger vs new play.
 assert.notEqual(outcomes[0][0].counts[0],correctUniqueCounts[0],'late old play is added twice');
 assert.equal(outcomes[1][0].counts[0],correctUniqueCounts[1],'a genuine new play must still be added');
 console.log('iroate/ironarabe: same cumulative packet yields lifetime/month 2/2; correct ground truth is 1 for delayed overlap, 2 for new play.');
});

test('identity-first transition model separates covered, proven-new and unknown receipts',async()=>{
 const db=await PGlite.create();
 try{
  // These authorities are synthetic facts, NOT client claims or a production
  // adoption rule. In particular, no absence of a prior row proves newness.
  await db.exec(`
   create temporary table migration_authority (
    id uuid primary key, slug text not null, day date not null,
    disposition text not null check(disposition in ('baseline','new','waiting'))
   );
   create temporary table migration_settled (
     id uuid primary key, slug text not null, day date not null, credited boolean not null
   );
   create temporary view migration_credits as select id,slug,day from migration_settled where credited;
  `);
  await db.query(`insert into migration_authority values
    ($1,'iroate','2026-12-10','baseline'),($2,'iroate','2026-12-11','new'),
    ($3,'iroate','2026-12-10','waiting'),($4,'ironarabe','2026-12-11','new')`,[A,B,D,L]);
  const transition=await read('./fixtures/start-cutover-decisions.sql');
 const submit=async entries=>(await db.query(transition,[JSON.stringify(entries)])).rows.map(r=>[r.id,r.outcome]);
  const row=(id,day,slug='iroate')=>({id,slug,day});
  assert.deepEqual(await submit([row(B,null)]),[[B,'invalid']]);
  const entries=[row(A,'2026-12-10'),row(B,'2026-12-11'),row(B,'2026-12-11'),
    row(C,'2026-12-11'),row(D,'2026-12-10'),row(L,'2026-12-10','ironarabe'),row(L,'2026-12-11','ironarabe')];
  assert.deepEqual(await submit(entries),[[A,'already-covered'],[B,'added'],[C,'hold'],[D,'hold'],[L,'conflict']]);
  assert.deepEqual(await submit([...entries].reverse()),[[A,'already-covered'],[B,'already-credited'],[C,'hold'],[D,'hold'],[L,'conflict']]);
  // A late authoritative classification resolves D without altering the
  // start day or submitting a second row for any other identity.
  await db.query("update migration_authority set disposition='new' where id=$1",[D]);
  assert.deepEqual(await submit([row(D,'2026-12-10','ironarabe'),row(C,'2026-12-11')]),[[C,'hold'],[D,'conflict']]);
  assert.deepEqual(await submit([row(D,'2026-12-10')]),[[D,'added']]);
  assert.deepEqual(await submit([row(D,'2026-12-10')]),[[D,'already-credited']]);
  // A later source revision can only change unresolved receipts.
  // Simulate bad cross-title and date reclassification after the original credit.
  await db.query("update migration_authority set slug='paripari',day='2026-12-12' where id=$1",[B]);
  assert.deepEqual(await submit([row(B,'2026-12-12','paripari')]),[[B,'conflict']]);
  assert.deepEqual(await submit([row(B,'2026-12-11')]),[[B,'already-credited']]);
  await db.query("update migration_authority set disposition='new' where id=$1",[A]);
  assert.deepEqual(await submit([row(A,'2026-12-10')]),[[A,'already-covered']]);
  // A distinct receipt for a genuinely new play on the other title still proceeds.
  await db.query("insert into migration_authority values ($1,'paripari','2026-12-12','new')",[C]);
  assert.deepEqual(await submit([row(C,'2026-12-12','paripari')]),[[C,'added']]);
  // A previously conflicting receipt stays recoverable; only conclusive evidence is frozen.
  await db.query("update migration_authority set disposition='waiting' where id=$1",[L]);
  assert.deepEqual(await submit([row(L,'2026-12-11','ironarabe')]),[[L,'hold']]);
  await db.query("update migration_authority set disposition='baseline' where id=$1",[L]);
  assert.deepEqual(await submit([row(L,'2026-12-11','ironarabe')]),[[L,'already-covered']]);
  await db.query("update migration_authority set disposition='new' where id=$1",[L]);
  assert.deepEqual(await submit([row(L,'2026-12-11','ironarabe')]),[[L,'already-covered']]);
  assert.deepEqual(await submit([row(L,'2026-12-12','paripari')]),[[L,'conflict']]);
  const counts=(await db.query("select slug,day::text,count(*)::int as n from migration_credits group by slug,day order by day")).rows;
  assert.deepEqual(counts,[{slug:'iroate',day:'2026-12-10',n:1},{slug:'iroate',day:'2026-12-11',n:1},{slug:'paripari',day:'2026-12-12',n:1}]);
  console.log('transition fixture: never add covered, unknown or conflicting receipts; accepted IDs and original days remain fixed on replay.');
 }finally{await db.close();}
});

// The old game receipt uses start_id as the client key, not the returned play_id.
test('Iroate anonymous overlap uses a proven original JST day and one client start ID', async () => {
 const db = await PGlite.create();
 try {
   await db.exec(fixture);
   for (const n of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql']) {
     await db.exec(await source(n));
   }
   const value=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0]??{})[0];
   await db.exec(`
     insert into public.games values ('iroate',true);
     alter table private.iroate_guest_plays_v1 add column start_id uuid primary key,
       add column play_id uuid not null unique;
     create temp table iroate_proof (
       start_id uuid primary key,
       play_day date not null check (isfinite(play_day)),
       basis text not null check (basis in ('baseline','new'))
     );
     create temp table iroate_audit_anchor (day date primary key);
     create temp view iroate_preview as
       select p.start_id,p.play_day
       from iroate_proof p
       where p.play_day <= (select max(day) from iroate_audit_anchor)
         and (p.basis='baseline'
          or exists (select 1 from private.iroate_guest_plays_v1 r where r.start_id=p.start_id)
          or exists (select 1 from private.lab_counted_starts_v1 r
                     where r.game_slug='iroate' and r.play_id=p.start_id));
   `);
   const today=await value("select (now() at time zone 'Asia/Tokyo')::date::text");
   await db.query("insert into iroate_audit_anchor values ($1)",[today]);
   const yesterday=await value("select ($1::date-1)::text",[today]);
   const receipt=async (id,returned,received)=>value(`
     with insert_once as (
       insert into private.iroate_guest_plays_v1(started_at,start_id,play_id)
       values($3,$1,$2) on conflict(start_id) do nothing returning play_id
     )
     select play_id from insert_once union all
     select play_id from private.iroate_guest_plays_v1 where start_id=$1`,[id,returned,received]);
   const midnight=await value("select ($1::date::timestamp at time zone 'Asia/Tokyo')::text",[today]);
   const justBefore=await value("select ($1::timestamptz-interval '1 millisecond')::text",[midnight]);
   const proof=(id,day,basis)=>db.query('insert into iroate_proof values ($1,$2,$3)',[id,day,basis]);
   const common=id=>value("select public.lab_record_play_start_v1($1,'iroate')",[id]);
   const preview=async()=>Object.values((await db.query(`select count(*)::int as total,
     count(*) filter(where play_day=$1)::int as yesterday,
     count(*) filter(where play_day=$2)::int as today from iroate_preview`,[yesterday,today])).rows[0]);
   const actual=async()=>[
     Number(await value("select total_play_count from public.get_game_play_stats('iroate')")),
     ...await Promise.all([yesterday,today].map(async day=>Number(await value(`
       select play_count from lab_ranking_private.game_plays_between(
           $1::date::timestamp at time zone 'Asia/Tokyo',
           ($1::date+1)::timestamp at time zone 'Asia/Tokyo') where game_slug='iroate'`,[day])??0)))
   ];
   assert.equal(await receipt(A,D,justBefore),D);
   await proof(A,yesterday,'baseline');
   assert.deepEqual(await actual(),[1,1,0]);
   assert.equal(await value("select private.enable_lab_counted_starts_v1('iroate')"),true);
   assert.equal(await common(A),true);
   assert.deepEqual(await actual(),[2,1,1],'negative control: original start replayed across JST midnight');
   assert.deepEqual(await preview(),[1,1,0]);

   const acceptedAt=await value("select clock_timestamp()::text");
   // After enrollment, the old-only acknowledgement must not be lost.
   assert.equal(await receipt(B,L,acceptedAt),L);
   assert.deepEqual(await preview(),[1,1,0],'no authority yet');
   await proof(B,today,'new');
   assert.deepEqual(await preview(),[2,1,1]);
   assert.equal(await common(B),true);
   assert.equal(await receipt(B,C,acceptedAt),L,'original old server-generated ID stays stable');
   assert.deepEqual(await preview(),[2,1,1]);

   // Replay the reverse order, with delivery today but a proven start yesterday.
   await proof(C,yesterday,'new');
   assert.deepEqual(await preview(),[2,1,1],'proof alone is not a receipt');
   assert.equal(await common(C),true);
   assert.deepEqual(await preview(),[3,2,1]);
   const returned='66666666-6666-4666-8666-666666666666';
   assert.equal(await receipt(C,returned,acceptedAt),returned);
   assert.deepEqual(await actual(),[4,1,3]);
   assert.deepEqual(await preview(),[3,2,1]);

   // A damaged future-dated reconciliation record must not add to totals
   // while contributing to neither reporting day.
   await proof(D,today,'new');
   assert.deepEqual(await preview(),[3,2,1],'the legacy acknowledgement play_id is not a canonical start receipt');
   const future='77777777-7777-4777-8777-777777777777';
   const tomorrow=await value("select ($1::date+1)::text",[today]);
   await proof(future,tomorrow,'new');
   assert.equal(await common(future),true);
   assert.deepEqual(await preview(),[3,2,1],'future evidence remains held, even with a matching receipt');
 } finally { await db.close(); }
});
