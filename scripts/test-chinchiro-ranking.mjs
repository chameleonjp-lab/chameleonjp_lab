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
    await db.exec('reset role');
    // Reproduce the published, pre-change visibility rule in this isolated DB.
    const tune=await read('../docs/chameleonjp-lab/sql/chinchiro-recent-board-v1.sql');
    const undo=await read('../docs/chameleonjp-lab/rollback/chinchiro-recent-board-v1.sql');
    const prior=tune.split('$original
});
)[1];
    const fn="'lab_ranking_private.chinchiro_board_v1(text,integer,integer)'::regprocedure";
    const attrs=async()=> (await db.query(`select oid,proowner,proacl::text,proconfig::text,prosecdef,provolatile
      from pg_proc where oid=${fn}`)).rows;
    const wrapper = await val(`select pg_get_functiondef(${fn}) v`);
    const originalBody = await val(`select prosrc v from pg_proc where oid=${fn}`);
    assert.ok(wrapper.includes(originalBody));
    await db.exec(`
      create or replace function private.lab_midnight_v1() returns timestamptz
      language sql stable set search_path='' as $
        select date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'
      $;
      ${wrapper.replace(originalBody,prior)};
      with seeded as (
        insert into private.lab_counted_starts_v1(play_id,game_slug,started_at)
        select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
          'otoshidama_chinchiro', private.lab_midnight_v1() +
          case when n in (121,122,123) then interval '0 second' else interval '-1 microsecond' end
        from generate_series(1,124) n returning play_id
      ), numbered as (
        select play_id,right(play_id::text,3)::integer n from seeded
      )
      insert into private.chinchiro_results_v1
      select play_id,case when n in (120,122) then 'Z-return'
                          when n=121 then 'Z-midnight' when n=124 then 'Z-before' else 'T-'||n end,
             0,0,1,0,0,0,0 from numbered where n<>123;
    `);
    const fixture=await attrs();
    const capture=async()=>{
      await db.exec('set role anon');
      const rows=[];
      try {
        for(const metric of ['rounds','streak','single','winnings','loss','net']){
          const all=await board(metric);
          assert.ok(all.length>100);
          assert.ok(all.some(row=>row.display_name==='Z-midnight'));
          assert.ok(!all.some(row=>row.display_name==='Z-before'));
          assert.ok(!all.some(row=>row.display_name==null));
          if(metric==='single') assert.ok(!all.some(row=>row.display_name==='Z-return'));
          const offset=(await db.query('select * from public.chinchiro_board_v1($1,99,3)',[metric])).rows;
          assert.deepEqual(offset,all.slice(99,102));
          rows.push(all);
        }
        assert.deepEqual(await board('unknown'),[]);
      } finally {await db.exec('reset role');}
      return rows;
    };
    const previous=await capture();
    await db.exec(tune);
    assert.deepEqual(await attrs(),fixture);
    assert.deepEqual(await capture(),previous);
    await db.exec(undo);
    assert.deepEqual(await attrs(),fixture);
    assert.deepEqual(await capture(),previous);
  } finally {await db.close();}
});
