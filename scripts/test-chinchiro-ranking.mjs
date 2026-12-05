import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const read = file => readFile(new URL(file, import.meta.url),'utf8');
test('anonymous starts, confirmed receipts, signed standings and same-name totals', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(await read('./fixtures/ironarabe-guest-db.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/20261013202016_restore_legacy_play_count_ranking.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/lab-ranking-page-v1.sql'));
    await db.exec(`
      alter table private.game_play_sessions alter start_id drop not null,
        add column finished_at timestamptz, add column result_type text;
      create table private.ironarabe_guest_plays_v1 (id integer);
      create table private.iroate_guest_plays_v1 (id integer);
      alter table public.games add title text, add game_url text, add description text, add share_text text,
        add release_date date, add display_order integer, add score_label text, add best_score_label text, add score_unit text,
        add score_min integer, add score_max integer, alter score_order set default 'desc',
        alter score_scale set default 1, alter score_decimals set default 0;
      alter table public.players alter created_at set default now(), alter last_played_at set default now();
      alter table public.game_scores alter updated_at set default now(), alter ranking_status set default 'normal';
    `);
    await db.exec(await read('../docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql'));
    await db.exec(await read('../docs/chameleonjp-lab/sql/otoshidama-chinchiro-v1.sql'));

    await db.exec('set role anon');
    const val=async(sql,args=[]) => (await db.query(sql,args)).rows[0].v;
    const start=id=>val("select public.chinchiro_start_v1($1) v",[id]);
    const submit=(id,name,stats)=>val('select public.chinchiro_finish_v1($1,$2,$3,$4,$5,$6,$7,$8,$9) v',[id,name,...stats]);
    const board=async(key)=> (await db.query('select * from public.chinchiro_board_v1($1,0,501)',[key])).rows;
    const stats=async()=> (await db.query("select * from public.get_game_play_stats('otoshidama_chinchiro')")).rows[0];
    const [one,two,guest,other]=Array.from({length:4},()=>randomUUID());
    for (const id of [one,one,two,guest,other]) assert.equal(await start(id),true);
    assert.deepEqual(await stats(),{total_play_count:4,player_count:0});
    const a=[2,1,1,2,500,900,-1000], b=[1,2,0,1,1200,1200,-2000];
    assert.equal(await submit(randomUUID(),'テスト',a),false);
    assert.equal(await submit(one,' Ａ ',a),true);
    assert.equal(await submit(one,'A',a),true);
    assert.equal(await submit(one,'別名',a),false);
    assert.equal(await submit(one,'A',b),false);
    assert.equal(await submit(two,'A',b),true);
    assert.equal(await submit(other,'B',[1,0,0,1,100,100,0]),true);
    assert.deepEqual(await stats(),{total_play_count:4,player_count:2});
    const [row]=await board('loss');
    assert.deepEqual(row,{rank_no:1,display_name:'A',wins:3,losses:3,draws:1,streak:2,
      single_win:1200,winnings:1200,loss_money:-2000,settlement:-100});
    assert.equal((await board('net'))[0].display_name,'B');
    assert.equal((await board('rounds'))[0].display_name,'A');
    assert.deepEqual(await board('unknown'),[]);
    assert.equal(await submit(guest,' ',a),false);
    assert.equal(await submit(guest,'B',[1,0,0,1,100000,100000,0]),false);
    await db.exec('reset role');
    await db.exec(await read('../docs/chameleonjp-lab/sql/otoshidama-chinchiro-publish.sql'));
    await db.exec('set role anon');
    assert.equal(await start(one),true);
    assert.deepEqual(await stats(),{total_play_count:4,player_count:2});
    await assert.rejects(db.query('select * from private.chinchiro_results_v1'));

    // Each leaderboard has a different winner, including the most negative loss.
    for (const [name, record] of [
      ['C', [4,1,0,4,100,400,-500]],
      ['D', [1,1,0,1,2000,2000,-2200]],
      ['E', [3,1,0,2,1000,2600,-2600]],
      ['F', [0,2,0,0,0,0,-3000]],
    ]) {
      const id = randomUUID();
      assert.equal(await start(id), true);
      assert.equal(await submit(id, name, record), true);
    }
    for (const [metric, winner] of Object.entries({
      rounds:'A', streak:'C', single:'D', winnings:'E', loss:'F', net:'B',
    })) {
      const [first] = await board(metric);
      assert.equal(first.rank_no, 1, metric);
      assert.equal(first.display_name, winner, metric);
    }
  } finally {await db.close();}
});
