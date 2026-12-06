import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import test from 'node:test';

const {PGlite} = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const here = new URL('./',import.meta.url);
const staged = await access(new URL('lab-start-receipt-jst-v1.sql',here)).then(()=>true,()=>false);
const repo = process.env.LAB_REPO_FIXTURE
  ? pathToFileURL(process.env.LAB_REPO_FIXTURE.replace(/\/?$/,'/'))
  : new URL(staged?'../../lab-candidate/':'../',here);
const sql = async path => {
  const file=new URL('docs/chameleonjp-lab/sql/'+path,repo);
  try { return await readFile(file,'utf8'); }
  catch (e) {
    if(!staged || e.code!=='ENOENT') throw e;
    return readFile(new URL('../'+path,here),'utf8');
  }
};
const overlay = () => staged ? readFile(new URL('lab-start-receipt-jst-v1.sql',here),'utf8') : sql('lab-start-receipt-jst-v1.sql');
const slug = 'tsunawataru';
const elevator = 'elevator_jump_normal_ej6_lift5';
const chin = 'otoshidama_chinchiro';
const legacy = 'fixture_unlinked_legacy';
const uuid = n => '3d1e67e4-b6e0-4ca5-af73-'+String(n).padStart(12,'0');

test('one JST overlay keeps first-owned receipt only across old and new paths',async()=>{
  const db=await PGlite.create();
  const rows=async(q,a)=> (await db.query(q,a)).rows;
  const own=async(n,s,day)=> await rows('select private.record_lab_start_receipt_jst_v1($1,$2,$3)',[uuid(n),s,day]);
  const seed=async(n,s,t)=>await rows('insert into private.lab_counted_starts_v1 values($1,$2,$3)',[uuid(n),s,t]);
  const report=async(a,b)=>Object.fromEntries((await rows('select * from lab_ranking_private.game_plays_between($1,$2)',[a,b])).map(r=>[r.game_slug,Number(r.play_count)]));
  const jst1='2026-12-06T15:00:00Z', jst2='2026-12-07T15:00:00Z', jst3='2026-12-08T15:00:00Z';
  try {
    await db.exec(await readFile(new URL('scripts/fixtures/lab-batch-foundation.sql',repo),'utf8'));
    for(const p of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])
      await db.exec(await sql(p));
    await db.exec("insert into public.games(game_slug,is_active) values('tsunawataru',true),('elevator_jump_normal_ej6_lift5',true),('otoshidama_chinchiro',true),('fixture_unlinked_legacy',true); insert into private.lab_counted_start_modes_v1 values('tsunawataru',0,'2026-12-01'),('elevator_jump_normal_ej6_lift5',0,'2026-12-01'),('otoshidama_chinchiro',0,'2026-12-01')");
    const migration=await sql('chinchiro-start-batch-v1.sql');
    await db.exec(migration);
    await seed(1,slug,jst2); // legacy, exactly next JST midnight
    await seed(2,slug,'2026-12-07T14:59:59.999Z'); // legacy, one ms earlier
    await seed(3,chin,jst2);
    await seed(4,chin,jst2);
    await rows('insert into public.score_runs(game_slug,normalized_name,created_at) values($1,$2,$3)',[legacy,'fixture',jst1]);
    await rows('insert into private.chinchiro_batch_start_days_v1 values($1,$2)',[uuid(3),'2026-12-07']);
    const before=[await report(jst1,jst2),await report(jst2,jst3)];
    assert.deepEqual(before,[{[chin]:1,[slug]:1,[legacy]:1},{[chin]:1,[slug]:1}]);
    await db.exec(await overlay());
    assert.deepEqual([await report(jst1,jst2),await report(jst2,jst3)],before);
    for(const [n,s] of [[5,slug],[6,elevator]]) {
      await db.transaction(async tx=>{
        await tx.query('insert into private.lab_counted_starts_v1 values($1,$2,$3)',[uuid(n),s,jst2]);
        await tx.query('select private.record_lab_start_receipt_jst_v1($1,$2,$3)',[uuid(n),s,'2026-12-07']);
      });
    }
    assert.deepEqual(await report(jst1,jst2),{[chin]:1,[slug]:2,[elevator]:1,[legacy]:1});
    assert.deepEqual(await report(jst2,jst3),{[chin]:1,[slug]:1});
    assert.deepEqual(await report(jst1,jst3),{[chin]:2,[slug]:3,[elevator]:1,[legacy]:1});
    assert.deepEqual(await report(jst2,jst2),{});
    await assert.rejects(own(7,slug,'2026-12-07'),/requires an owned canonical receipt/);
    await assert.rejects(own(5,elevator,'2026-12-07'),/requires an owned canonical receipt/);
    await assert.rejects(own(5,slug,'2026-12-08'),/duplicate key/);
    await assert.rejects(own(3,chin,'2026-12-08'),/check constraint/);
    await assert.rejects(db.transaction(async tx=>{
      await tx.query('insert into private.lab_counted_starts_v1 values($1,$2,$3)',[uuid(8),slug,jst2]);
      await tx.query('select private.record_lab_start_receipt_jst_v1($1,$2,$3)',[uuid(8),slug,'infinity']);
    }),/check constraint/);
    assert.equal((await rows('select count(*)::int n from private.lab_counted_starts_v1'))[0].n,6);
    await db.exec('set role anon');
    try {
      await assert.rejects(rows('select * from private.lab_start_receipt_jst_all_v1'),/permission denied/);
      await assert.rejects(own(5,slug,'2026-12-08'),/permission denied/);
    } finally {await db.exec('reset role');}
  } finally {await db.close();}
});

// Register the unified dedicated-reader regression in the existing suite.
await import('./test-lab-dedicated-start-receipts-v3.mjs');
