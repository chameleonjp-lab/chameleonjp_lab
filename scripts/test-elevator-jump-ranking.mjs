import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
test('Elevator Jump accepts a result once for a counted play in its own mode', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(await read('./fixtures/ironarabe-guest-db.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/20261013202016_restore_legacy_play_count_ranking.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/lab-ranking-page-v1.sql'));
    // Supply the catalog columns and legacy counter tables used in production.
    await db.exec(`
      create table private.iroate_guest_plays_v1 (id integer);
      create table private.ironarabe_guest_plays_v1 (id integer);
      alter table public.games add title text, add game_url text, add description text, add share_text text,
        add display_order integer, add release_date date, add top_ranking_type text, add score_unit text,
        add score_label text, add first_score_label text, add best_score_label text, add score_min integer, add score_max integer;
      create function public.normalize_player_name(text) returns text language sql as 'select btrim($1)';
    `);
    await db.exec(await read('../docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/elevator-jump-rankings-v1.sql'));
    await db.exec('set role anon');
    const scalar = async (sql, args) => (await db.query(sql, args)).rows[0].v;
    const start = (id, slug) => scalar('select public.lab_record_play_start_v1($1,$2) v', [id, slug]);
    const normal = 'elevator_jump_normal_ej6_lift5', hard = 'elevator_jump_hard_ej6_lift5';
    const args = [randomUUID(), '参加者', normal, 'ej-6/lift-5', 6300, 9, 'clear'];
    const finish = (payload) => scalar('select public.elevator_jump_finish_v1($1,$2,$3,$4,$5,$6,$7) v', payload);
    assert.equal((await finish(args)).accepted, false);
    for (const slug of [normal, hard]) {
      args[0] = randomUUID();
      args[2] = slug;
      assert.equal(await start(args[0], slug), true);
      assert.equal(await start(args[0], slug), true);
      for (const [field, value] of [[1, ''], [2, slug === hard ? normal : hard], [3, 'old'], [4, 6301], [5, 8], [6, 'game_over']]) {
        assert.equal((await finish(args.with(field, value))).accepted, false);
      }
      const receipt = { accepted: true, play_id: args[0] };
      assert.deepEqual(await finish(args), receipt);
      assert.deepEqual(await finish(args), receipt);
      await assert.rejects(finish(args.with(4, 6000)), e => e.code === 'PT409');
      const lower = [randomUUID(), args[1], slug, args[3], 0, 0, 'retire'];
      assert.equal(await start(lower[0], slug), true);
      assert.equal((await finish(lower)).accepted, true);
      assert.equal(await start(randomUUID(), slug), true); // guest
      const stats = (await db.query('select * from public.get_game_play_stats($1)', [slug])).rows[0];
      assert.deepEqual(stats, { total_play_count: 3, player_count: 1 });
      for (const limit of [30, 501]) {
        const board = await db.query("select * from public.lab_ranking_page_v1($1,'best',0,$2)", [slug, limit]);
        assert.deepEqual(board.rows, [{ rank_no: 1, display_name: args[1], best_score: 6300, first_score: 6300, play_count: 2 }]);
      }
    }
    await assert.rejects(db.query('select * from private.elevator_jump_receipts_v1'), /permission denied/);
  } finally {
    await db.close();
  }
});
