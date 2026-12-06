/** Fresh in-memory PGlite only. No TCP, secrets, or Supabase connection. */
import test from 'node:test';
import assert from 'node:assert/strict';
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
