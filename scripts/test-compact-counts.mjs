import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
const read = path => readFile(new URL(path, import.meta.url),'utf8');
const db=await PGlite.create();
const sql = name => read('../docs/chameleonjp-lab/'+name);
const one = async (q,params=[]) => (await db.query(q,params)).rows[0];
try {
  await db.exec(await read('fixtures/lab-batch-foundation.sql'));
  await db.exec(`
    create schema auth;
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create table private.lab_counted_start_modes_v1(game_slug text primary key,legacy_play_count bigint default 0,enabled_at timestamptz default '2020-01-01');
    create table private.lab_counted_starts_v1(play_id uuid primary key,game_slug text,started_at timestamptz default now());
    insert into public.games values ('head_spinner',true),('kubitori_hyakushou',true),('liquid_reversi',true),('tsunawataru',true),('santa_-flyingdisc',true),('korenanda',true),('100m_hashigo',true),('sruatnec',true),('bonnoumekkyaku_joyanokane',true);
    insert into private.lab_counted_start_modes_v1(game_slug) select game_slug from public.games;
  `);
  await db.exec(await sql('staged/fresh-batch-receiver/receiver-only.sql'));
  await db.exec(await sql('sql/lab-counted-totals-v1.sql'));
  await db.exec('begin;'+await sql('sql/lab-compact-counts-v2.sql')+'commit;');
  await db.exec(`
    begin; insert into private.lab_play_batch_modes_v1(game_slug,first_play_day,accepting)
      select game_slug,'2020-01-01',true from public.games;
    insert into private.lab_counted_starts_v1 values
      ('00000000-0000-4000-8000-000000000001','kubitori_hyakushou','2025-12-13 14:59:59Z'),
      ('00000000-0000-4000-8000-000000000002','kubitori_hyakushou','2025-12-13 15:00Z'),
      ('00000000-0000-4000-8000-000000000003','tsunawataru','2025-12-13 15:00Z');
    insert into private.lab_counted_starts_v1 select gen_random_uuid(),'kubitori_hyakushou',now()-interval '3 days'+s*interval '1 millisecond' from generate_series(1,2000) s;
    insert into private.named_fixture values('kubitori_hyakushou','fixture',42);
  `);
  const total=()=>one("select * from public.get_game_play_stats('kubitori_hyakushou')");
  const edge=()=>one("select play_count from lab_ranking_private.game_plays_between(now()-interval '3 days',now()-interval '3 days'+interval '1 second') where game_slug='kubitori_hyakushou'");
  const compact=()=>one('select private.lab_compact_starts_v2() n');
  assert.deepEqual(await total(),{total_play_count:2002,player_count:1});
  // Use a single clock for the boundary fixture.
  const prev=await edge();
  assert.equal(prev.play_count,999);
  assert.equal((await compact()).n,2002);
  assert.deepEqual(await edge(),prev);
  assert.equal((await compact()).n,0);
  assert.equal((await one("select count(*) n from private.lab_counted_starts_v1")).n,1);
  assert.equal((await one("select sum(cardinality(ids))::int n from private.lab_replay_blocks_v2 where moments is null")).n,2);
  assert.equal((await one("select public.lab_record_play_start_v1('00000000-0000-4000-8000-000000000001','kubitori_hyakushou') ok")).ok,true);
  assert.equal((await one("select public.lab_record_play_start_v1('00000000-0000-4000-8000-000000000001','liquid_reversi') ok")).ok,false);
  assert.deepEqual(await total(),{total_play_count:2002,player_count:1});
  const credit=async (n,slug='kubitori_hyakushou')=>(await one("select private.lab_record_play_start_batch_v1('00000000-0000-4000-8000-000000000011',$1,(now() at time zone 'Asia/Tokyo')::date,$2) d",[slug,n])).d;
  assert.equal((await credit(3,'tsunawataru')).status,'disabled');
  for(const [n,expected] of [[50,30],[50,50],[50,50],[2,50]])assert.equal((await credit(n)).accepted_total,expected);
  assert.equal((await total()).total_play_count,2052);
  assert.equal((await one("select play_count from lab_ranking_private.game_plays_between(now()-interval '5 days',now()) where game_slug='kubitori_hyakushou'")).play_count,2050);
  for (const slug of ['santa_-flyingdisc', 'korenanda']) {
    for (const n of [1, 2, 2, 1]) await credit(n, slug);
    assert.deepEqual(await one('select * from public.get_game_play_stats($1)', [slug]),
      {total_play_count:2, player_count:0});
  }
  assert.equal((await total()).total_play_count,2052);
  for (let i = 0; i < 2; i++) {
    assert.equal((await one("select public.lab_record_play_start_v1('00000000-0000-4000-8000-000000000085','100m_hashigo') ok")).ok,true);
  }
  assert.deepEqual(await one("select * from public.get_game_play_stats('100m_hashigo')"),
    {total_play_count:1, player_count:0});
  const raceId = '00000000-0000-4000-8000-000000000086';
  for (let i = 0; i < 2; i++) {
    assert.equal((await one("select public.lab_record_play_start_v1($1,'sruatnec') ok", [raceId])).ok, true);
  }
  assert.deepEqual(await one("select * from public.get_game_play_stats('sruatnec')"),
    {total_play_count:1, player_count:0});
  const bellId = '00000000-0000-4000-8000-000000000087';
  for (let i = 0; i < 2; i++) {
    assert.equal((await one("select public.lab_record_play_start_v1($1,'bonnoumekkyaku_joyanokane') ok", [bellId])).ok, true);
  }
  assert.deepEqual(await one("select * from public.get_game_play_stats('bonnoumekkyaku_joyanokane')"),
    {total_play_count:1, player_count:0});
  await db.exec("commit;set role anon");
  await assert.rejects(compact(),/permission denied/);
  await db.exec("reset role;insert into private.lab_counted_starts_v1 values(gen_random_uuid(),'liquid_reversi',now()-interval '2 days');update private.lab_counted_start_totals_v1 set accepted_count=999 where game_slug='liquid_reversi'");
  await assert.rejects(compact(),/counters differ/);
  assert.equal((await one("select count(*) n from private.lab_counted_starts_v1 where game_slug='liquid_reversi'")).n,1);
  console.log('PASS: lifetime, monthly edges, non-eligible modes, duplicates, retry, authorization, rollback');
} finally {await db.close();}
