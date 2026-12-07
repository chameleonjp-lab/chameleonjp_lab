/** Fresh in-memory PGlite only. No TCP, secrets, or Supabase connection. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {loadInuboSql} from './inubo-start-fixture.mjs';

test('inubo batch preserves ranked proof, occurrence days, overlap and high-water', async () => {
  const db = await PGlite.create();
  try {
    const iso = (await db.query(`select inet_server_addr() is null as local,
      current_database() as name, current_setting('server_version_num')::int/10000 as major`)).rows[0];
    assert.equal(iso.local,true);
    assert.equal(iso.major,17);
    assert.match(iso.name,/^[a-z_][a-z0-9_]*$/);
    const files = loadInuboSql();
    await db.exec('create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit;');
    await db.exec(files.named);
    await db.exec(files.guest);
    await db.exec(files.candidate);
    // Keep the complete native test assertions; only the expected fresh
    // in-memory DB name differs from the disposable native fixture.
    await db.exec(files.regression.replace("current_database()<>'inubo_batch_fixture'", `current_database()<>'${iso.name}'`));
    const acl = (await db.query(`select
      has_function_privilege('anon','public.inubo_record_guest_batch_v1(uuid,date,bigint,bigint,uuid[])','EXECUTE') as ingress,
      has_function_privilege('anon','inubo_ranking_private.play_days_v1()','EXECUTE') as reader,
      has_table_privilege('anon','inubo_ranking_private.guest_batch_receipts_v1','INSERT') as receipts`)).rows[0];
    assert.deepEqual(acl,{ingress:true,reader:false,receipts:false});
    // Exercise the security-definer route as anon, under rollback/disabled state.
    await db.exec('set role anon');
    const {rows} = await db.query(`select public.inubo_record_guest_batch_v1(
      '00ba7c00-0000-4000-8000-000000000099',(statement_timestamp() at time zone 'Asia/Tokyo')::date,
      1,1,array['00ba7c00-0000-4000-8000-000000000098'::uuid]) as r`);
    assert.equal(rows[0].r.status,'disabled');
    await db.exec('reset role');
  } finally {
    await db.close();
  }
});

test('Inubo preserves a valid guest receipt across JST midnight with the same identity',async()=>{
 const db=await PGlite.create();
 const fix=loadInuboSql();
 try{
  await db.exec('create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit;');
  await db.exec(fix.named);
  await db.exec(fix.guest);
  await db.exec(fix.candidate);
  const fn=fix.candidate.match(/CREATE FUNCTION public\.inubo_record_guest_batch_v1\([\s\S]*?\$body\$;/i);
  assert.ok(fn);
  const guarded=await readFile(new URL('../docs/chameleonjp-lab/staged/common-start-midnight/upgrade-inubo-existing.sql',import.meta.url),'utf8');
  const sig='public.inubo_record_guest_batch_v1(uuid,date,bigint,bigint,uuid[])';
  const acl=async()=> (await db.query("select proacl,proowner,proconfig from pg_proc where oid='"+sig+"'::regprocedure")).rows[0];
  const saved=await acl();
  await db.exec(guarded);
  assert.deepEqual(await acl(),saved);
  await db.exec("alter function "+sig+" set lock_timeout='2s'");
  await assert.rejects(db.exec(guarded),/differs from the reviewed version/);
  await db.exec('rollback');
  await db.exec("alter function "+sig+" set lock_timeout='100ms';");

  const simulated=fn[0].replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')
    .replaceAll('statement_timestamp()',"(current_setting('fixture.inubo_now')::timestamptz)");
  await db.exec(simulated);
  await db.exec("select inubo_ranking_private.set_guest_batch_v1(true); update inubo_ranking_private.guest_batch_control_v1 set first_play_day='2026-12-06';");
  const clock=t=>db.query("select set_config('fixture.inubo_now',$1,false)",[t]);
  const producer='00ba7c00-0000-4000-8000-000000001599';
  const receipt='00ba7c00-0000-4000-8000-000000001598';
  const push=async day=>(await db.query('select public.inubo_record_guest_batch_v1($1,$2,1,1,array[$3::uuid]) as r',[producer,day,receipt])).rows[0].r;
  await clock('2026-12-06 14:59:58+00');
  assert.deepEqual(await push('2026-12-07'),{status:'retry',reason:'day_pending',accepted_total:0,retry_after_seconds:2});
  assert.equal((await push('2026-12-08')).reason,'clock_skew');
  assert.equal((await push('2026-12-05')).reason,'day_before_rollout');
  assert.equal((await db.query('select count(*)::int n from inubo_ranking_private.guest_starts')).rows[0].n,0);
  await clock('2026-12-06 15:00:01+00');
  assert.equal((await push('2026-12-07')).accepted_total,1);
  assert.equal((await push('2026-12-07')).accepted_total,1);
  const verified=await db.query('select run_id,play_day::text from inubo_ranking_private.guest_batch_start_days_v1');
  assert.deepEqual(verified.rows,[{run_id:receipt,play_day:'2026-12-07'}]);
  assert.equal((await db.query('select count(*)::int n from inubo_ranking_private.guest_starts')).rows[0].n,1);
 }finally{await db.close()}
});
