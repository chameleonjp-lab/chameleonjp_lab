import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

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
  const prior = { total_plays:955939, ranked_players:14594, today_plays:4415, last_7_plays:73106, last_30_plays:242066 };
  const expected = {
    summary:{...prior,last_7_plays:4,last_30_plays:7},
    play_periods:[
      {game_slug:'chameleol',last_7_plays:3,last_30_plays:6},
      {game_slug:'liquid_reversi',last_7_plays:1,last_30_plays:1},
    ],
  };
  assert.notEqual(expected.summary.last_30_plays, rolled.n);
  await db.exec(await readSql('../docs/chameleonjp-lab/staged/jst-play-periods/periods.sql'));
  assert.deepEqual((await db.query(`
    select private.lab_recent_play_periods_rehearsal_v1($1::timestamptz, $2::jsonb) as document
  `, [anchor, JSON.stringify(prior)])).rows[0].document, expected);
  // Missing period counts are genuinely zero; no materialized lifetime deltas.
  // On 12/06 the 30-day window begins on 11/07: all three 11/12 starts are present.
  const [midnight] = (await db.query(`
    select private.lab_recent_play_periods_rehearsal_v1('2026-12-06 00:00:00+09', $1::jsonb) as document
  `, [JSON.stringify(prior)])).rows;
  assert.deepEqual(midnight.document, {
    summary:{...prior,last_7_plays:1,last_30_plays:6},
    play_periods:[{game_slug:'chameleol',last_7_plays:1,last_30_plays:6}],
  });
  // A withdrawn title must disappear from both the periods and the summary, even if replies are retained.
  await db.exec("update public.games set is_active=false where game_slug='chameleol'");
  const [retired] = (await db.query(`
    select private.lab_recent_play_periods_rehearsal_v1($1::timestamptz, $2::jsonb) as document
  `, [anchor, JSON.stringify(prior)])).rows;
  assert.deepEqual(retired.document, {
    summary:{...prior,last_7_plays:1,last_30_plays:1},
    play_periods:[{game_slug:'liquid_reversi',last_7_plays:1,last_30_plays:1}],
  });
  await db.exec("update public.games set is_active=false where game_slug='liquid_reversi'");
  const [empty] = (await db.query(`
    select private.lab_recent_play_periods_rehearsal_v1($1::timestamptz, $2::jsonb) as document
  `, [anchor, JSON.stringify(prior)])).rows;
  assert.deepEqual(empty.document, {summary:{...prior,last_7_plays:0,last_30_plays:0},play_periods:[]});
  assert.equal((await db.query(`
    select has_function_privilege('anon',
       'private.lab_recent_play_periods_rehearsal_v1(timestamptz,jsonb)'::regprocedure::oid, 'execute') as allowed
  `)).rows[0].allowed, false);
  await db.exec('set local role anon');
  await assert.rejects(db.query(`
    select private.lab_recent_play_periods_rehearsal_v1($1::timestamptz, $2::jsonb)
  `, [anchor, JSON.stringify(prior)]), {code:'42501'});
  await db.exec('rollback');
  console.log('Same-source 7/30 JST rehearsal passed: rolling divergence, cutoff, replay dedup, TA, and hidden/empty periods.');
  console.log('Play summary verified across all three Tokyo date boundaries, distinct ranked names, guest receipts and hidden games.');
  console.log('Monthly play totals verified across period boundaries, mode cutover, guest starts and overlapping sources.');
} finally {await db.close();}
