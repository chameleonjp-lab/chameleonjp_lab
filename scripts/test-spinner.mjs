import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../lab-catalog.js';
import {tokyoPlayDay} from '../play-start-batch.mjs';
const slug='head_spinner';
for (const n of [0,1,2]) {
  const games=catalog.withPlayOnlyGames(Array(n).fill({slug,url:'invalid'}));
  const rows=games.filter(g=>g.slug===slug).map(catalog.withVerifiedPlayUrl);
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,'https://chameleonjp.com/head_spinner/');
  assert(rows[0].playOnly && !rows[0].releaseDate);
  assert.equal(catalog.areaByGame.get(slug),'action');
}
const db=await PGlite.create();
const sql=path=>readFile(new URL('../docs/chameleonjp-lab/staged/'+path,import.meta.url),'utf8');
try {
  await db.exec(await readFile(new URL('fixtures/lab-batch-foundation.sql',import.meta.url),'utf8'));
  await db.exec(`create table private.lab_counted_start_modes_v1(game_slug text primary key);
    insert into public.games values ('head_spinner',true);
    insert into private.lab_counted_start_modes_v1 values ('head_spinner');`);
  await db.exec(await sql('fresh-batch-receiver/receiver-only.sql'));
  await db.exec(await sql('head-spinner/counts.sql'));
  await db.exec("insert into private.lab_play_batch_modes_v1 values ('head_spinner','2025-01-01',true)");
  const summary={today_plays:0,last_7_plays:0,last_30_plays:0,total_plays:0,ranked_players:2};
  const doc={generated_at:'2026-01-31T15:00Z',stats:{[slug]:{total_play_count:0}},monthly:[],summary,measured_summary:summary};
  const read=async()=> (await db.query('select private.spinner_document($1) as d',[JSON.stringify(doc)])).rows[0].d;
  assert.deepEqual((await read()).stats[slug],{total_play_count:0});
  const producer=crypto.randomUUID();
  for (const days of [30,29,7,6,1,0]) {
    const day=tokyoPlayDay(Date.parse(doc.generated_at)-days*86400000);
    for(const total of [3,3,1])
      await db.query('select public.lab_record_play_start_batch_v1($1,$2,$3,$4)',[producer,slug,day,total]);
  }
  const output=await read();
  assert.deepEqual(output.summary,{...summary,total_plays:18,today_plays:3,last_7_plays:9,last_30_plays:15});
  assert.deepEqual(output.measured_summary,output.summary);
  assert.deepEqual(output.stats[slug],{total_play_count:18});
  assert.equal(output.monthly[0].play_count,15);
  doc.stats[slug].total_play_count=1;
  await assert.rejects(read,/overlapping reader/);
  const {candidate}=await import('../docs/chameleonjp-lab/staged/head-spinner/candidate.mjs');
  // Exercise the generated refresh, with unrelated games' readers isolated.
  await db.exec(`
    alter table private.lab_counted_start_modes_v1 add legacy_play_count bigint default 0;
    create table private.lab_counted_starts_v1(game_slug text);
    alter table public.games add title text, add game_url text, add description text, add share_text text,
      add release_date date, add display_order int;
    create table private.lab_reported_play_baselines_v1(game_slug text, meaning text, quantity bigint);
    insert into private.lab_reported_play_baselines_v1 values('liquid_reversi','unmeasured_addition',580000);
    create function lab_ranking_private.play_summary_v1()
      returns table(total_plays int, today_plays int,last_7_plays int,last_30_plays int,ranked_players int)
      language sql as $$select 40,0,0,0,2$$;
    create function public.lab_monthly_game_plays_v1() returns table(game_slug text,play_count int)
      language sql as $$select 'other',5$$;
  `);
  await db.exec(await candidate());
  await assert.rejects(db.exec("insert into private.lab_counted_starts_v1 values('head_spinner')"),/spinner_batch_only/);
  await db.exec("insert into private.lab_counted_starts_v1 values('other');select private.refresh_lab_public_stats_v1()");
  const published=(await db.query("select public.lab_public_stats_v1() as d")).rows[0].d;
  assert.deepEqual(published.stats.head_spinner,{total_play_count:18});
  assert.equal(published.summary.total_plays,58);
  assert.equal(published.summary.ranked_players,2);
  assert.deepEqual(published.monthly[0],{game_slug:'other',play_count:5});
  console.log('Head Spinner isolated rollup and snapshot PASS');
} finally { await db.close(); }
