import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import LabCatalog from '../lab-catalog.js';
import { projectRecentPlayCards, validateRecentPlayPeriods } from '../docs/chameleonjp-lab/staged/jst-play-periods/validate.mjs';

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema private; create schema ikagetto_ranking_private; create schema inubo_ranking_private;
    create schema jungle_gym_ranking; create schema medjed_ranking_private; create schema songen3_online_ranking;
    create table public.games(game_slug text primary key,is_active boolean);
    create table private.lab_counted_start_modes_v1(game_slug text, enabled_at timestamptz);
    create table private.lab_counted_starts_v1(game_slug text, started_at timestamptz);
    create table private.game_play_sessions(game_slug text, normalized_name text, play_id uuid, started_at timestamptz);
    create table public.score_runs(game_slug text, normalized_name text, play_id uuid, created_at timestamptz);
    create table public.game_play_events(game_slug text, normalized_name text, play_id text, result_type text, created_at timestamptz);
    create table ikagetto_ranking_private.runs(mode text, started_at timestamptz);
    create table inubo_ranking_private.runs(run_id integer, started_at timestamptz);
    create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);
    create table private.kamereoru_launches(received_at timestamptz);
    create table jungle_gym_ranking.runs(started_at timestamptz);
    create table medjed_ranking_private.runs(started_at timestamptz);
    create table songen3_online_ranking.events(kind text, started_at_ms bigint);
    create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);
    create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);
    create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);
    create table private.iroate_guest_plays_v1(started_at timestamptz);
    create table private.ironarabe_guest_plays_v1(started_at timestamptz);
    create table private.takkeu_guest_plays_v1(started_at timestamptz);
  `);
  const migration = await readFile(new URL('../docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  const readSql = file => readFile(new URL(file, import.meta.url), 'utf8');
  await db.exec(await readSql('./fixtures/lab-play-summary.sql'));
  await db.exec(await readSql('../docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql'));
  await db.exec(`
    begin;
    set local time zone 'Asia/Tokyo';
    insert into public.games values ('old',true),('inactive',false),('ikagetto',true),('inubo',true),('iroate',true),('new',true),('sainome_300_seconds',true);
    insert into private.lab_counted_start_modes_v1 values ('new',now()-interval '4 days');
    insert into private.lab_counted_starts_v1 values ('new',now()-interval '1 day');
    insert into private.game_play_sessions values
      ('new','p',null,now()-interval '6 days'),('new','p',null,now()-interval '1 day'),
      ('old','p','00000000-0000-0000-0000-000000000001',now()-interval '35 days'),
      ('old','q',null,now()-interval '1 month'),('old','q',null,now()-interval '1 month 1 second');
    insert into public.score_runs values
      ('old','p','00000000-0000-0000-0000-000000000001',now()-interval '2 days'),
      ('old','q',null,now()-interval '1 day'),('old','r',null,now()-interval '1 day'),
      ('inactive','p',null,now()-interval '1 day');
    insert into inubo_ranking_private.runs values (1, now()-interval '4 days');
    insert into inubo_ranking_private.guest_starts values (1,now()-interval '4 days'),(2,now()-interval '2 days');
    insert into ikagetto_ranking_private.runs values ('fishing',now()-interval '3 days'),('cooking',now()-interval '2 days');
    insert into private.iroate_guest_plays_v1 values (now()-interval '1 day'),(now()+interval '1 day');
    insert into public.game_play_events values ('sainome_300_seconds','p','id','retire',now()-interval '1 week');
    set local role anon;
  `);
  const {rows} = await db.query('select * from public.lab_monthly_game_plays_v1()');
  assert.deepEqual(Object.fromEntries(rows.map(r => [r.game_slug, Number(r.play_count)])), {
    inubo:2, old:2, new:2, ikagetto:1, iroate:1, sainome_300_seconds:1
  });
  await db.exec('rollback');
  // Keep the database connection in UTC. Use Tokyo midnight for each boundary.
  await db.exec(`
    begin;
    set local time zone 'UTC';
    insert into public.games values ('old',true),('ikagetto',true),('inubo',false),('chameleol',true);
    insert into private.game_play_sessions values ('old','A',null,now() - interval '45 days');
    insert into ikagetto_ranking_private.best_scores values (' A '),('B'),(null),(' ');
    insert into private.kamereoru_bests values ('B'),('C');
    insert into private.kamereoru_ta_bests values ('D');
    insert into inubo_ranking_private.best values ('Hidden');
    insert into private.kamereoru_launches
      select date_trunc('day',now(),'Asia/Tokyo') - days * interval '1 day' + delta
      from (values (0,interval '0'),(0,interval '-1 millisecond'),
                   (6,interval '0'),(6,interval '-1 millisecond'),
                   (29,interval '0'),(29,interval '-1 millisecond')) as b(days,delta);
    insert into private.kamereoru_ta_launches values (now() - interval '2 days');
    insert into inubo_ranking_private.guest_starts values (1,now()-interval '3 days');
    set local role anon;
  `);
  assert.deepEqual((await db.query('select * from public.lab_play_summary_v1()')).rows, [{
    ranked_players:4,total_plays:58,today_plays:1,last_7_plays:4,last_30_plays:6
  }]);
  assert.equal((await db.query("select has_function_privilege(current_user,'lab_ranking_private.game_plays_between(timestamptz,timestamptz)','execute') as allowed")).rows[0].allowed,false);
  await db.exec('rollback');
  assert.deepEqual((await db.query('select * from public.lab_play_summary_v1()')).rows, [{
    ranked_players:0,total_plays:0,today_plays:0,last_7_plays:0,last_30_plays:0
  }]);

  // Deterministic reproduction of the two independent Lab period calculations.
  // Do not bend the legacy monthly API; give both 7/30 consumers a single row set.
  await db.exec(`
    begin;
    set local time zone 'UTC';
    insert into public.games values
      ('chameleol',true),('liquid_reversi',true),('rotation_reversi',true),('inactive',false),('songen_wo_kakeyouka3',true);
    insert into private.kamereoru_launches values
      ('2026-11-12 17:00:00+09'),('2026-11-12 19:00:00+09'),('2026-11-12 23:59:59.999+09'),
      ('2026-11-13 00:00:00+09'),('2026-12-05 23:59:59.999+09'),
      ('2026-12-06 00:00:00+09'),('2026-12-12 16:59:59.999+09'),
      ('2026-12-12 17:00:00+09');
    insert into private.kamereoru_ta_launches values
      ('2026-11-13 00:00:00+09'),('2026-12-06 00:00:00+09'),('2026-12-12 17:00:00+09');
    insert into private.game_play_sessions values
      ('liquid_reversi','p','00000000-0000-0000-0000-000000000001','2026-12-06 00:00:00+09'),
      ('inactive','p',null,'2026-12-12 16:00:00+09'),
      ('songen_wo_kakeyouka3','p',null,'2026-12-12 16:00:00+09');
    insert into public.score_runs values
      ('liquid_reversi','p','00000000-0000-0000-0000-000000000001','2026-12-07 00:00:00+09');
  `);
  const anchor = '2026-12-12T17:00:00+09:00';
  const [rolled] = (await db.query(`
    select sum(play_count)::int as n from lab_ranking_private.game_plays_between(
      (($1::timestamptz at time zone 'Asia/Tokyo') - interval '1 month') at time zone 'Asia/Tokyo',
      $1::timestamptz
    )
  `, [anchor])).rows;
  assert.equal(rolled.n, 8, 'old rolling month includes three excluded rows and omits two TA rows');
  // Mimic the public summary's prior independently prepared period fields.
  const prior = { total_plays:10000, ranked_players:8, today_plays:2, last_7_plays:15, last_30_plays:50 };
  const captured = '2026-12-12T08:00:00+00:00';
  const eligible = ['chameleol','liquid_reversi','rotation_reversi'];
  const zeroRotation = {game_slug:'rotation_reversi',last_7_plays:0,last_30_plays:0};
  const expected = {
    summary:{...prior,last_7_plays:4,last_30_plays:7},
    play_periods:{
      version:1,generated_at:captured,since_7_jst:'2026-12-06',since_30_jst:'2026-11-13',
      rows:[
        {game_slug:'chameleol',last_7_plays:3,last_30_plays:6},
        {game_slug:'liquid_reversi',last_7_plays:1,last_30_plays:1},
        zeroRotation,
      ],
    },
  };
  assert.notEqual(expected.summary.last_30_plays, rolled.n);
  await db.exec(await readSql('../docs/chameleonjp-lab/staged/jst-play-periods/periods.sql'));
  async function stagedSnapshot(time) {
    return (await db.query(`
      select private.lab_recent_play_periods_rehearsal_v1($1::timestamptz, $2::jsonb) as document
    `, [time, JSON.stringify(prior)])).rows[0].document;
  }
  const actual = await stagedSnapshot(anchor);
  assert.deepEqual(actual, expected);
  const snapshot = {schema_version:1,generated_at:captured,...actual};
  const nowMs = Date.parse(captured) + 1000;
  const verify = (data, slugs = eligible, now = nowMs) => validateRecentPlayPeriods(data, slugs, now);
  assert.deepEqual(verify(snapshot), {play_periods:expected.play_periods,last_7_plays:4,last_30_plays:7});
  function refuses(mutate, message) {
    const data = structuredClone(snapshot);
    mutate(data);
    assert.throws(() => verify(data), message);
  }
  refuses(s => delete s.play_periods, /capture/);
  refuses(s => {s.play_periods.version = 2;}, /capture/);
  refuses(s => {s.play_periods.generated_at = '2026-12-12T08:00:00.000001+00:00';}, /capture/);
  refuses(s => {s.play_periods.since_7_jst = '2026-12-05';}, /anchors/);
  refuses(s => {s.play_periods.since_30_jst = '2026-11-12';}, /anchors/);
  refuses(s => {s.play_periods.rows.pop();}, /Incomplete/); // Missing zero row: totals still agree.
  refuses(s => {s.play_periods.rows[2] = s.play_periods.rows[1];}, /duplicate/);
  refuses(s => {s.play_periods.rows[2].game_slug = 'inactive';}, /Unknown/);
  refuses(s => {delete s.play_periods.rows[2];}, /invalid/);
  refuses(s => {s.play_periods.rows[2].last_7_plays = 1;}, /invalid/);
  refuses(s => {s.play_periods.rows[2].last_30_plays = -1;}, /invalid/);
  refuses(s => {s.play_periods.rows[2].last_30_plays = '0';}, /invalid/);
  refuses(s => {s.play_periods.rows[2].last_30_plays = Number.MAX_SAFE_INTEGER;}, /overflow/);
  refuses(s => {s.summary.last_30_plays += 1;}, /reproduce summary/);
  assert.throws(() => verify(snapshot, [...eligible,'chameleol']), /Incomplete/);
  assert.throws(() => verify(snapshot, eligible, Date.parse(captured)+3*3600000+1), /stale/);
  assert.throws(() => verify(snapshot, eligible, Date.parse(captured)-60001), /stale/);
  assert.throws(() => validateRecentPlayPeriods(snapshot,eligible,nowMs,Date.parse(captured)+1), /stale/);
  assert.doesNotThrow(() => validateRecentPlayPeriods(snapshot,eligible,nowMs,Date.parse(captured)));
  assert.doesNotThrow(() => verify(snapshot, eligible, Date.parse(captured)+3*3600000));
  assert.doesNotThrow(() => verify(snapshot, eligible, Date.parse(captured)-60000));

  // Reuse the Lab catalog's grouped card rather than treating route names as card IDs.
  const modes = ['sabasaba_normal','sabasaba_endless'];
  const card = {slug:'sabasaba',title:'サバサバ',detailSlug:'sabasaba',statsSlugs:modes};
  const games = LabCatalog.buildGamesFromRows(
    [...modes].reverse().map(game_slug => ({game_slug,is_active:true})), card);
  assert.deepEqual(games.map(({slug,statsSlugs}) => ({slug,statsSlugs})), [{slug:'sabasaba',statsSlugs:modes}]);
  const unmatched = {game_slug:'dedicated_no_card',last_7_plays:1,last_30_plays:2};
  const groupedSource = {
    ...snapshot,
    summary:{...snapshot.summary,last_7_plays:15,last_30_plays:25},
    play_periods:{...snapshot.play_periods,rows:[
      {game_slug:modes[0],last_7_plays:11,last_30_plays:20},
      {game_slug:modes[1],last_7_plays:3,last_30_plays:3},
      unmatched,
    ]},
  };
  const grouped = verify(groupedSource, [...modes,unmatched.game_slug]);
  assert.deepEqual(projectRecentPlayCards(grouped,games), {
    cards:[{game_slug:'sabasaba',last_7_plays:14,last_30_plays:23}],
    unassigned:[unmatched],last_7_plays:15,last_30_plays:25,
  });
  assert.throws(() => projectRecentPlayCards(grouped, [...games,{slug:modes[0]}]), /assigned more than once/);
  assert.throws(() => projectRecentPlayCards(grouped, [{...card,statsSlugs:[...modes,modes[0]]}]), /assigned more than once/);

  // At JST midnight only earlier play dates are eligible; the UTC date is still December 5.
  const midCapture = '2026-12-05T15:00:00+00:00';
  const midnight = await stagedSnapshot('2026-12-06 00:00:00+09');
  assert.deepEqual(midnight.summary, {...prior,last_7_plays:1,last_30_plays:6});
  assert.deepEqual(midnight.play_periods, {
    version:1,generated_at:midCapture,since_7_jst:'2026-11-30',since_30_jst:'2026-11-07',
    rows:[
      {game_slug:'chameleol',last_7_plays:1,last_30_plays:6},
      {game_slug:'liquid_reversi',last_7_plays:0,last_30_plays:0},
      zeroRotation,
    ],
  });
  const midnightMs = Date.parse(midCapture);
  const oldDayCapture = '2026-12-05T14:59:59.999+00:00';
  const oldDay = {schema_version:1,generated_at:oldDayCapture,...await stagedSnapshot(oldDayCapture)};
  const priorCopy = structuredClone(oldDay);
  assert.equal(Date.parse(oldDayCapture),midnightMs-1);
  assert.doesNotThrow(() => verify(oldDay,eligible,midnightMs-1));
  assert.throws(() => verify(oldDay,eligible,midnightMs), /current JST day/);
  assert.deepEqual(oldDay,priorCopy,'failed validation must not alter the old date or counts');
  const newDay = {schema_version:1,generated_at:midCapture,...midnight};
  assert.throws(() => verify(newDay,eligible,midnightMs-1), /current JST day/);
  assert.doesNotThrow(() => verify(newDay,eligible,midnightMs));
  // Withdrawn titles leave both periods even while their receipts remain.
  await db.exec("update public.games set is_active=false where game_slug='chameleol'");
  const retired = await stagedSnapshot(anchor);
  assert.deepEqual(retired.summary, {...prior,last_7_plays:1,last_30_plays:1});
  assert.deepEqual(retired.play_periods.rows, [
    {game_slug:'liquid_reversi',last_7_plays:1,last_30_plays:1},zeroRotation,
  ]);
  assert.doesNotThrow(() => verify({schema_version:1,generated_at:captured,...retired}, eligible.slice(1)));
  await db.exec("update public.games set is_active=false where game_slug='liquid_reversi'");
  const emptyPlays = await stagedSnapshot(anchor);
  assert.deepEqual(emptyPlays.summary, {...prior,last_7_plays:0,last_30_plays:0});
  assert.deepEqual(emptyPlays.play_periods.rows, [zeroRotation]);
  assert.doesNotThrow(() => verify({schema_version:1,generated_at:captured,...emptyPlays}, ['rotation_reversi']));
  await db.exec("update public.games set is_active=false where game_slug='rotation_reversi'");
  const emptyCatalog = await stagedSnapshot(anchor);
  assert.deepEqual(emptyCatalog.play_periods.rows, []);
  assert.doesNotThrow(() => verify({schema_version:1,generated_at:captured,...emptyCatalog}, []));
  assert.equal((await db.query(`
    select has_function_privilege('anon',
       'private.lab_recent_play_periods_rehearsal_v1(timestamptz,jsonb)'::regprocedure::oid, 'execute') as allowed
  `)).rows[0].allowed, false);
  await db.exec('set local role anon');
  await assert.rejects(db.query(`
    select private.lab_recent_play_periods_rehearsal_v1($1::timestamptz, $2::jsonb)
  `, [anchor, JSON.stringify(prior)]), {code:'42501'});
  await db.exec('rollback');
  // The site card's 66,316 at 2026-12-12 21:22 JST included 1,316 dated starts.
  await db.exec(`
    alter table public.games add column release_date date;
    create table private.lab_reported_play_baselines_v1 (
      game_slug text primary key, quantity bigint, meaning text, reported_on date, created_at timestamptz
    );
    insert into public.games values
      ('rotation_reversi', true, '2026-12-10'), ('liquid_reversi', true, '2026-12-05');
    insert into private.lab_reported_play_baselines_v1 values
      ('rotation_reversi',65000,'reported_total','2026-12-12','2026-12-12 04:41:10+09'),
      ('liquid_reversi',580000,'unmeasured_addition','2026-12-12','2026-12-12 04:41:10+09');
    insert into private.lab_counted_start_modes_v1 values ('rotation_reversi','2026-12-12 06:03:10+09');
    insert into private.lab_counted_starts_v1
      select 'rotation_reversi','2026-12-12 09:00:00+09' from generate_series(1,1316);
  `);
  // Freeze both production window formulas in this isolated DB, independent of the test date.
  const wrappers = (await db.query(`select pg_get_functiondef(oid) as sql from pg_proc
    where oid in ('lab_ranking_private.play_summary_v1()'::regprocedure,
                  'public.lab_monthly_game_plays_v1()'::regprocedure)`)).rows;
  for (const {sql} of wrappers) await db.exec(sql.replaceAll('now()', "timestamptz '2026-12-12 21:22:19+09'"));
  const readSummary = async () => (await db.query('select * from public.lab_play_summary_v1()')).rows[0];
  const before = await readSummary();
  assert.equal(before.last_30_plays,1316);
  const overlay = await readSql('../docs/chameleonjp-lab/sql/lab-rotation-reported-periods-v1.sql');
  await db.exec(overlay);
  await db.exec(overlay);
  const counts = async (start, end = '2026-12-12 21:22:19+09') => (await db.query(`
    select * from lab_ranking_private.game_plays_between($1,$2)
  `, [start,end])).rows;
  const rotation = play_count => [{game_slug:'rotation_reversi',play_count}];
  await db.exec('set role anon');
  assert.deepEqual(await readSummary(), {...before, today_plays:1316, last_7_plays:66316, last_30_plays:66316});
  assert.deepEqual((await db.query('select * from public.lab_monthly_game_plays_v1()')).rows, rotation(66316));
  await db.exec('reset role');
  assert.deepEqual(await counts('2026-12-12 00:00+09'), rotation(1316));
  assert.deepEqual(await counts('2026-12-06 00:00+09'), rotation(66316));
  assert.deepEqual(await counts('2026-11-13 00:00+09'), rotation(66316));
  assert.deepEqual(await counts('2026-11-12 21:22:19+09'), rotation(66316));
  assert.deepEqual(await counts('2026-12-10 00:00+09','2026-12-12 04:41:09+09'), []);
  assert.deepEqual(await counts('2026-12-10 00:00+09','2026-12-12 05:00+09'), rotation(65000));
  assert.deepEqual(await counts('2026-12-10 00:00+09','2027-01-08 23:59+09'), rotation(66316));
  assert.deepEqual(await counts('2026-12-11 00:00+09','2027-01-09 00:00+09'), rotation(1316));
  assert.deepEqual(await counts('2026-12-10 00:00:00.001+09','2027-01-10 00:00:00.001+09'), rotation(1316));
  assert.deepEqual(await counts('2026-12-13 00:00+09','2027-01-11 00:00+09'), []);
  // Re-publishing or changing the catalog date must not put the entire report in Today.
  await db.exec("update public.games set release_date='2026-12-12' where game_slug='rotation_reversi'");
  assert.deepEqual(await counts('2026-12-12 00:00+09'), rotation(1316));
  assert.deepEqual(await counts('2026-11-13 00:00+09'), rotation(66316));
  // A later report cannot inherit this report's first possible play date.
  await db.exec("update private.lab_reported_play_baselines_v1 set reported_on='2026-12-13' where game_slug='rotation_reversi'");
  assert.deepEqual(await counts('2026-11-13 00:00+09','2026-12-14 12:00+09'), rotation(1316));
  await db.exec("update private.lab_reported_play_baselines_v1 set reported_on='2026-12-12' where game_slug='rotation_reversi'");
  await db.exec("update public.games set is_active=false where game_slug='rotation_reversi'");
  assert.deepEqual(await counts('2026-11-13 00:00+09'), []);
  assert.equal((await db.query(`select has_function_privilege('anon',
    'lab_ranking_private.game_plays_between(timestamptz,timestamptz)', 'execute') allowed`)).rows[0].allowed,false);
  // 12/12 JST: December 5 is outside the seven-day window. It is inside
  // both the 30-day window and the distinct rolling month used for popularity.
  const liquidOverlay = await readSql('../docs/chameleonjp-lab/sql/lab-liquid-reported-periods-v1.sql');
  await db.exec(`
    update public.games set is_active=true where game_slug='rotation_reversi';
    insert into private.lab_counted_start_modes_v1 values ('liquid_reversi','2026-12-05 23:54:48+09');
    insert into private.lab_counted_starts_v1
      select 'liquid_reversi','2026-12-06 10:00+09' from generate_series(1,4);
    insert into private.lab_counted_starts_v1 values ('liquid_reversi','2026-12-12 09:00+09');
  `);
  const preLiquid = await readSummary();
  await db.exec(liquidOverlay);
  await db.exec(liquidOverlay);
  const liquid = play_count => [{game_slug:'liquid_reversi',play_count}];
  await db.exec('set role anon');
  assert.deepEqual(await readSummary(), {...preLiquid, today_plays:1317, last_7_plays:66321, last_30_plays:646321});
  assert.deepEqual((await db.query('select * from public.lab_monthly_game_plays_v1()')).rows,
    [...liquid(580005),...rotation(66316)]);
  await db.exec('reset role');
  assert.deepEqual(await counts('2026-12-05 00:00+09','2026-12-12 04:41:09+09'), liquid(4));
  assert.deepEqual(await counts('2026-12-05 00:00+09','2027-01-03 23:59+09'), [...liquid(580005),...rotation(66316)]);
  assert.deepEqual(await counts('2026-12-06 00:00+09','2027-01-04 00:00+09'), [...rotation(66316),...liquid(5)]);
  assert.deepEqual(await counts('2026-12-05 00:00:00.001+09','2027-01-05 00:00:00.001+09'), [...rotation(66316),...liquid(5)]);
  const beforeUpgrade=await counts('2026-11-13 00:00+09');
  const beforeWeek=await counts('2026-12-06 00:00+09');
  const beforeTotals=await readSummary();
  const generic=await readSql('../docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql');
  const candidate=await readSql('../docs/chameleonjp-lab/sql/chinchiro-start-batch-v1.sql');
  const priorReader=(await db.query("select pg_get_functiondef('lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure) as ddl")).rows[0].ddl;
  const patchStart=generic.indexOf('do $period_patch$');
  const patchEnd=generic.indexOf("notify pgrst",patchStart);
  assert.ok(patchStart>=0&&patchEnd>patchStart);
  const genericReader=generic.slice(patchStart,patchEnd);
  await db.exec(`
    alter table private.lab_counted_starts_v1 add column play_id uuid unique;
    create table private.lab_play_batch_days_v1(game_slug text,play_day date,play_count bigint);
  `);
  const oldBranch='select s.slug, max(s.n) from named_sources s group by s.slug, s.player';
  assert.equal(priorReader.split(oldBranch).length,2);
  await db.exec(priorReader.replace(oldBranch,'select s.slug, max(s.n) from named_sources s group by s.player, s.slug'));
  await assert.rejects(db.exec(genericReader),/Reconcile the changed play-period reader/);
  assert.deepEqual(await counts('2026-11-13 00:00+09'),beforeUpgrade);
  await db.exec(priorReader);
  await db.exec(genericReader);
  assert.deepEqual(await counts('2026-11-13 00:00+09'),beforeUpgrade);
  await db.exec("insert into public.games(game_slug,is_active) values ('other_batch_fixture',true); insert into private.lab_play_batch_days_v1 values ('other_batch_fixture','2026-12-10',3)");
  const combinedMonth=await counts('2026-11-13 00:00+09');
  const combinedWeek=await counts('2026-12-06 00:00+09');
  const combinedTotals=await readSummary();
  const extra={game_slug:'other_batch_fixture',play_count:3};
  assert.deepEqual(combinedMonth,[...beforeUpgrade,extra]);
  assert.deepEqual(combinedWeek,[...beforeWeek,extra]);
  assert.equal(combinedTotals.last_7_plays,beforeTotals.last_7_plays+3);
  assert.equal(combinedTotals.last_30_plays,beforeTotals.last_30_plays+3);
  const combinedSaved=(await db.query("select pg_get_functiondef('lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure) as ddl")).rows[0].ddl;
  const difference='and s.started_at < m.hi group by 1';
  assert.equal(combinedSaved.split(difference).length,2);
  // A different reader may contain the shared batch table while changing the precise insertion point.
  await db.exec(combinedSaved.replace(difference,'and s.started_at < m.hi group by m.slug'));
  await assert.rejects(db.exec(candidate),/Reconcile the changed play-period reader/);
  await db.exec('rollback');
  assert.equal((await db.query("select to_regclass('private.chinchiro_batch_policy_v1') is null as rolled_back")).rows[0].rolled_back,true);
  assert.deepEqual(await counts('2026-11-13 00:00+09'),combinedMonth);
  await db.exec(combinedSaved);
  await db.exec(candidate);
  const afterUpgrade=await counts('2026-11-13 00:00+09');
  assert.deepEqual(afterUpgrade,combinedMonth);
  assert.deepEqual(await counts('2026-12-06 00:00+09'),combinedWeek);
  assert.deepEqual(await readSummary(),combinedTotals);
  assert.equal((await db.query('select not accepting as disabled from private.chinchiro_batch_policy_v1')).rows[0].disabled,true);
  await db.exec("delete from private.lab_play_batch_days_v1 where game_slug='other_batch_fixture'; delete from public.games where game_slug='other_batch_fixture'");
  console.log('Chinchiro install preserves both reported game totals and rejects a changed reader without installing any objects.');
  await db.exec("update public.games set is_active=false where game_slug='liquid_reversi'");
  assert.deepEqual(await counts('2026-11-13 00:00+09'), rotation(66316));
  console.log('Liquid report verified alongside rotation: full windows only, once, with no change to lifetime or today.');
  await db.exec(`create or replace function lab_ranking_private.game_plays_between(p_from timestamptz, p_until timestamptz)
    returns table(game_slug text,play_count bigint) language sql as $$select 'alternate'::text, 1::bigint$$;`);
  await assert.rejects(db.exec(overlay), /Reconcile the changed play-period reader/);
  await db.exec('rollback');
  await assert.rejects(db.exec(liquidOverlay), /Reconcile the changed play-period reader/);
  await db.exec('rollback');
  assert.deepEqual(await counts('2026-11-13 00:00+09'), [{game_slug:'alternate',play_count:1}]);
  console.log('Rotation report verified against the published card, including replay, expiry and hidden games.');
  console.log('Same-source 7/30 JST rehearsal passed: rolling divergence, cutoff, replay dedup, TA, and hidden/empty periods.');
  console.log('Play summary verified across all three Tokyo date boundaries, distinct ranked names, guest receipts and hidden games.');
  console.log('Monthly play totals verified across period boundaries, mode cutover, guest starts and overlapping sources.');
} finally {await db.close();}
