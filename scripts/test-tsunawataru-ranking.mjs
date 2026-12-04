import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
test('Tsunawataru preserves existing runs across publication and groups confirmed player identities', async () => {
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
    await db.exec(`
      insert into public.games(game_slug, is_active, submission_mode, score_order, score_scale, score_decimals, game_url)
        values ('tsunawataru',false,'verified','desc',100,2,'https://chameleonjp-lab.github.io/tsunawataru/');
    `);
    await db.exec(await read('../docs/chameleonjp-lab/sql/tsunawataru-ranking-v1.sql'));
    const listed = await db.query("select game_slug from public.games where game_slug='tsunawataru' and is_active");
    assert.deepEqual(listed.rows, []);
    await db.exec('set role anon');
    const scalar = async (sql, args) => (await db.query(sql, args)).rows[0].v;
    const start = (id, player, name) => scalar("select public.tsunawataru_start_v1($1,$2,$3,'rope-1') v", [id,player,name]);
    const finish = (id, player, cm) => scalar("select public.tsunawataru_finish_v1($1,$2,$3,'rope-1') v", [id,player,cm]);
    const board = async tab => (await db.query("select * from public.lab_ranking_page_v1('tsunawataru',$1,0,501)", [tab])).rows;
    const guest = randomUUID(), player = randomUUID(), other = randomUUID(), one = randomUUID(), two = randomUUID(), three = randomUUID();
    assert.equal(await start(guest, null, null), true);
    assert.equal(await start(guest, null, null), true);
    assert.equal(await start(guest, player, '同名'), false);
    assert.equal(await finish(guest, player, 100), false);
    assert.deepEqual(await board('plays'), []);
    assert.equal(await start(one, player, '旧名'), true);
    assert.equal(await start(one, player, '旧名'), true);
    assert.equal(await start(two, player, '同名'), true);
    assert.equal(await start(three, other, '同名'), true);
    assert.equal(await finish(one, other, 200), false);
    assert.equal(await finish(one, player, 200000), false);
    assert.equal(await finish(two, player, 200), true);
    assert.equal(await finish(one, player, 166), true);
    assert.equal(await finish(two, player, 200), true);
    assert.equal(await finish(two, player, 202), false);
    assert.equal(await finish(three, other, 200), true);
    const rows = await board('best');
    assert.equal(rows.length, 2);
    assert.ok(rows.every(r => r.display_name === '同名' && r.best_score === 200 && r.rank_no === 1));
    assert.equal(rows.find(r => r.play_count === 2).first_score, 166);
    assert.deepEqual((await db.query("select * from public.get_game_play_stats('tsunawataru')")).rows,
      [{ total_play_count: 4, player_count: 2 }]);
    assert.deepEqual((await db.query("select * from public.lab_ranking_page_v1('other-hidden','best',0,30)")).rows, []);
    await assert.rejects(db.query('select * from private.tsunawataru_named_runs_v1'), /permission denied/);
    await db.exec('reset role');
    await db.exec(await read('../docs/chameleonjp-lab/sql/tsunawataru-player-aliases-v1.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/tsunawataru-publish.sql'));
    assert.equal((await db.query("select is_active from public.games where game_slug='tsunawataru'")).rows[0].is_active, true);
    await db.query('insert into private.tsunawataru_player_aliases_v1 values ($1,$2)', [other,player]);
    await db.exec('set role anon');
    assert.equal(await finish(three, player, 200), false);
    assert.equal(await finish(three, other, 200), true);
    const fourth = randomUUID();
    assert.equal(await start(fourth, other, '同名'), true);
    assert.equal(await finish(fourth, other, 250), true);
    for (const tab of ['best','first','plays']) {
      const merged = await board(tab);
      assert.equal(merged.length, 1);
      assert.deepEqual([merged[0].first_score, merged[0].best_score, merged[0].play_count], [166,250,4]);
    }
    const stranger = randomUUID(), fifth = randomUUID();
    assert.equal(await start(fifth, stranger, '同名'), true);
    assert.equal(await finish(fifth, stranger, 190), true);
    assert.equal((await board('best')).length, 2);
    assert.deepEqual((await db.query("select * from public.get_game_play_stats('tsunawataru')")).rows,
      [{ total_play_count: 6, player_count: 2 }]);
    await assert.rejects(db.query('select * from private.tsunawataru_player_aliases_v1'), /permission denied/);
  } finally { await db.close(); }
});
