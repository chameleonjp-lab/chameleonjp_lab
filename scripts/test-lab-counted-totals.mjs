import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await readFile(new URL('../docs/chameleonjp-lab/sql/lab-counted-totals-v1.sql', import.meta.url), 'utf8');
test('retained totals count accepted IDs once, preserve archived totals and apply the reported baseline once', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema private;
      create table private.lab_counted_start_modes_v1 (game_slug text primary key, legacy_play_count bigint not null);
      create table private.lab_counted_starts_v1 (play_id uuid primary key, game_slug text, started_at timestamptz default now());
      create function private.get_game_player_counts_v1(text) returns table(play_count integer) language sql as 'select 2';
      create table private.takkeu_guest_plays_v1 (id int);
      create table private.iroate_guest_plays_v1 (id int);
      create table private.ironarabe_guest_plays_v1 (id int);
      insert into private.lab_counted_start_modes_v1 values ('liquid_reversi',0),('demo',10);
      insert into private.lab_counted_starts_v1 values
        ('00000000-0000-4000-8000-000000000001','demo','2026-12-11T14:59:59Z'),
        ('00000000-0000-4000-8000-000000000002','demo','2026-12-11T15:00:00Z'),
        ('00000000-0000-4000-8000-000000000003','liquid_reversi','2026-12-11T15:00:00Z');
    `);
    await db.exec(migration);
    const total = async slug => Number((await db.query('select total_play_count from public.get_game_play_stats($1)',[slug])).rows[0].total_play_count);
    assert.equal(await total('liquid_reversi'),1);
    assert.equal(await total('demo'),12);
    await db.exec(`insert into private.lab_counted_starts_v1 values
      ('00000000-0000-4000-8000-000000000004','demo','2026-12-11T15:01:00Z') on conflict do nothing;
      insert into private.lab_counted_starts_v1 values
      ('00000000-0000-4000-8000-000000000004','demo','2026-12-11T15:01:00Z') on conflict do nothing;`);
    assert.equal(await total('demo'),13);
    const days=(await db.query("select local_day::text,accepted_count::integer from private.lab_counted_start_days_v1 where game_slug='demo' order by local_day")).rows;
    assert.deepEqual(days,[{local_day:'2026-12-11',accepted_count:1},{local_day:'2026-12-12',accepted_count:2}]);
    await db.exec("delete from private.lab_counted_starts_v1 where game_slug='demo'");
    assert.equal(await total('demo'),13);
    await db.exec(migration);
    assert.equal(await total('demo'),13);
    assert.equal(await total('liquid_reversi'),1);
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from private.lab_counted_start_totals_v1'),/permission denied/);
    await assert.rejects(db.query('select * from private.lab_reported_play_baselines_v1'),/permission denied/);
    await db.exec('reset role');
    assert.equal(Number((await db.query("select quantity from private.lab_reported_play_baselines_v1 where game_slug='liquid_reversi'")).rows[0].quantity),580000);
  } finally { await db.close(); }
});
