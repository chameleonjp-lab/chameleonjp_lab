import spinnerDb from './fixtures/spinner-db.cjs';
import {renderGuide} from './game-guide.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../lab-catalog.js';
import {tokyoPlayDay} from '../play-start-batch.mjs';
const slug='head_spinner';
const index=await readFile(new URL('../index.html',import.meta.url),'utf8');
const guide=await readFile(new URL('../games.html',import.meta.url),'utf8');
for (const n of [0,1,2]) {
  const games=catalog.withPlayOnlyGames(Array(n).fill({slug,url:'invalid'}));
  const rows=games.filter(g=>g.slug===slug).map(catalog.withVerifiedPlayUrl);
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,'https://chameleonjp.com/head_spinner/');
  assert.equal(rows[0].playOnly,true);
  assert.equal(rows[0].releaseDate,'2026-12-19');
  assert.equal(catalog.areaByGame.get(slug),'action');
  const generated=renderGuide(guide,index,Array(n).fill({
    game_slug:slug,is_active:true,title:'obsolete',game_url:'https://invalid.example/'
  }));
  assert.equal(generated.match(/id="title-head_spinner"/g)?.length,1);
  const section=generated.match(/<section aria-labelledby="action">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section?.includes('id="title-head_spinner"><a itemprop="url" href="https://chameleonjp.com/head_spinner/"'));
  assert.ok(section.includes('src="https://chameleonjp.com/head_spinner/assets/head-spinner-share.jpg"'));
  assert.doesNotMatch(generated,/rank-head_spinner|obsolete|invalid\.example/);
}
const db=await spinnerDb();
try {
  const producer=crypto.randomUUID();
  const send=async(day,total,id=producer)=> (await db.query(
    'select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as result',[id,slug,day,total])).rows[0].result;
  assert.equal((await send('2025-01-01',1)).status,'disabled');
  await db.exec("update private.lab_play_batch_modes_v1 set accepting=true where game_slug='head_spinner'");
  assert.equal((await send('2024-12-31',1)).reason,'day_before_rollout');
  assert.equal((await send('9999-01-01',1)).reason,'clock_skew');
  for (const bad of [null,0,-1,2147483648]) assert.equal((await send('2025-01-01',bad)).reason,'invalid_input');
  assert.equal((await send('2025-01-01',1,'00000000-0000-0000-0000-000000000000')).reason,'invalid_input');
  assert.equal((await db.query('select * from private.lab_play_batch_highwater_v1')).rows.length,0);
  console.log('Head Spinner closed receiver, invalid day / producer / count PASS');
  const summary={today_plays:0,last_7_plays:0,last_30_plays:0,total_plays:0,ranked_players:2};
  const doc={generated_at:'2026-01-31T15:00Z',stats:{[slug]:{total_play_count:0}},monthly:[],summary,measured_summary:summary};
  const read=async()=> (await db.query('select private.spinner_document($1) as d',[JSON.stringify(doc)])).rows[0].d;
  assert.deepEqual((await read()).stats[slug],{total_play_count:0});
  for (const days of [30,29,7,6,1,0]) {
    const day=tokyoPlayDay(Date.parse(doc.generated_at)-days*86400000);
    for(const total of [3,3,1])
      assert.equal((await send(day,total)).accepted_total,3);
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

// Rehearse setup before registration, including a failure partway through the transaction.
const {PGlite}=await import('@electric-sql/pglite');
const {prepare}=await import('../docs/chameleonjp-lab/staged/head-spinner/prepare.mjs');
const setup=await prepare();
const isolated=await PGlite.create();
try {
  const sql=async file=>readFile(new URL(file,import.meta.url),'utf8');
  await isolated.exec(await sql('./fixtures/lab-batch-foundation.sql'));
  await isolated.exec(await sql('../docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql'));
  await isolated.exec('create schema auth; create function auth.uid() returns uuid language sql as $$select null::uuid$$;');
  const original=await sql('../docs/chameleonjp-lab/sql/lab-public-stats-snapshot-v1.sql');
  await isolated.exec(original.replace('manual_rotation bigint;', 'manual_rotation bigint; -- changed'));
  const reject=async(reason)=>{
    await assert.rejects(isolated.exec(setup),reason);
    await isolated.exec('rollback');
    assert.equal((await isolated.query("select to_regclass('private.lab_play_batch_modes_v1') as v")).rows[0].v,null);
  };
  await reject(/Review current stats refresh/);
  await isolated.exec(original);
  await isolated.exec("insert into public.games values('head_spinner',false)");
  await reject(/Existing Head Spinner state/);
  await isolated.exec(`delete from public.games where game_slug='head_spinner';
    create function private.spinner_document(doc jsonb) returns jsonb language sql as $$select doc$$`);
  await reject(/already exists/);
  await isolated.exec('drop function private.spinner_document(jsonb)');
  await isolated.exec(setup);
  const state=async()=> (await isolated.query(`
    select (select count(*)::int from private.lab_play_batch_modes_v1) as modes,
      (select count(*)::int from public.games where game_slug='head_spinner') as games,
      has_function_privilege('anon','public.lab_record_play_start_batch_v1(uuid,text,date,bigint)','execute') as enabled,
      (select count(*)::int from private.lab_public_stats_snapshot_v1) as snapshots`)).rows[0];
  const closed={modes:0,games:0,enabled:false,snapshots:0};
  assert.deepEqual(await state(),closed);
  await assert.rejects(isolated.exec(setup),/Review current stats refresh|Existing batch intake/);
  await isolated.exec('rollback');
  assert.deepEqual(await state(),closed);
  await isolated.exec(`
    insert into public.games values ('head_spinner',true);
    insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) values('head_spinner',0);
    insert into private.lab_play_batch_modes_v1(game_slug,first_play_day) values('head_spinner','2025-01-01');
    grant execute on function public.lab_record_play_start_batch_v1(uuid,text,date,bigint),
      private.lab_record_play_start_batch_v1(uuid,text,date,bigint) to anon;
  `);
  const submit=async (slug='head_spinner')=>(await isolated.query(
    "select public.lab_record_play_start_batch_v1('12345678-1234-4567-89ab-0123456789ab',$1,'2025-01-01',1) as r",[slug])).rows[0].r;
  await isolated.exec('set role anon');
  assert.equal((await submit()).status,'disabled');
  await assert.rejects(isolated.query('select * from private.lab_play_batch_days_v1'),/permission denied/);
  await isolated.exec("reset role; update private.lab_play_batch_modes_v1 set accepting=true where game_slug='head_spinner'; set role anon");
  assert.equal((await submit('other')).status,'disabled');
  assert.equal((await submit()).accepted_total,1);
  assert.equal((await submit()).accepted_total,1);
  await assert.rejects(isolated.query("select public.lab_record_play_start_v1(gen_random_uuid(),'head_spinner')"),/spinner_batch_only/);
  await isolated.exec('reset role');
  assert.deepEqual((await isolated.query('select play_count from private.lab_play_batch_days_v1')).rows,[{play_count:1}]);
  console.log('Head Spinner private receiver, anonymous invocation and duplicate rejection PASS');
  console.log('Head Spinner closed setup, drift, collision, rollback and repeat PASS');
} finally {await isolated.close()}
