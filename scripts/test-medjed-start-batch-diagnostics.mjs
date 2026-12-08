import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');

// MEDJED_BASE_SQL points to the pinned game's supabase/medjed-ranking-v1.sql.
test('Medjed rejection diagnostics preserve acknowledgement and named result proof', async () => {
  const sql=name=>readFile(new URL('../docs/chameleonjp-lab/sql/'+name,import.meta.url),'utf8');
  assert.ok(process.env.MEDJED_BASE_SQL, 'Set MEDJED_BASE_SQL to the pinned 4a23c0e Medjed SQL file');
  const legacySQL=await readFile(process.env.MEDJED_BASE_SQL,'utf8');
  assert.equal(createHash('sha256').update(legacySQL).digest('hex'),'cfb57d0bfb4851a7e8ccfc296f1902b92defe10cc10ddb73964e054ec1384cb8');
  const uuid=n=>'903b30ac-d0b2-43c2-b05f-'+String(n).padStart(12,'0');
  const cv='medjedshin_ha_mamotteru-20261126-01';
  const db=new PGlite();
  try {
   await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
   await db.exec(legacySQL);
   await db.exec(await sql('medjed-start-batch-intake-v1.sql'));
   const functionContract=async()=> (await db.query(`
     SELECT oid::regprocedure::text AS signature, proowner, proacl, prosecdef, proconfig
     FROM pg_proc WHERE oid IN (
       'public.medjed_start_batch_v1(uuid,bigint,jsonb)'::regprocedure,
       'medjed_ranking_private.accept_batch_v1(uuid,bigint,jsonb)'::regprocedure,
       'public.medjed_finish_v1(uuid,uuid,integer,integer,boolean)'::regprocedure
     ) ORDER BY signature`)).rows;
   const baselineContract=await functionContract();
   await db.exec(await sql('medjed-start-batch-diagnostics-v1.sql'));
   await db.exec(await sql('medjed-start-batch-diagnostics-v1.sql'));
   assert.deepEqual(await functionContract(),baselineContract);
   await db.exec("UPDATE medjed_ranking_private.batch_policy_v1 SET accepting=true,first_day=DATE '2026-12-06'");
   await assert.rejects(db.exec(await sql('medjed-start-batch-diagnostics-v1.sql')),/must be disabled/);
   await db.exec('ROLLBACK;');
   const row=(n,day,player=99)=>({run_id:uuid(n),player_id:uuid(player),display_name:'fixture',client_version:cv,play_day:day});
   const batch=async(n,from,rows)=>(await db.query('SELECT public.medjed_start_batch_v1($1::uuid,$2::bigint,$3::jsonb) AS ans',[uuid(n),from,JSON.stringify(rows)])).rows[0].ans;
   const before=row(1,'2026-12-05'), good=row(2,'2026-12-06'), named=row(3,'2026-12-07');
   const first=await batch(100,1,[before,good,named]), shifted=await batch(101,1,[good,before,named]);
   assert.equal(first.rejected_slot,1);
   assert.equal(first.rejection_kind,'day_before_rollout');
   assert.equal(shifted.rejected_slot,2);
   assert.equal(shifted.rejection_kind,'day_before_rollout');
   assert.equal(shifted.accepted_through,0);
   assert.equal(first.status,'invalid');
   assert.equal(first.accepted_through,0);
   assert.equal(Number((await db.query('SELECT total FROM medjed_ranking_private.starts')).rows[0].total),0);
   const legacy=await db.query('SELECT public.medjed_start_v1($1::uuid,$2::uuid,$3,$4) AS ack',[uuid(4),uuid(99),'fixture',cv]);
   assert.equal(legacy.rows[0].ack,'accepted');
   const clash=await batch(102,1,[good,row(4,'2026-12-07',98),named]);
   assert.equal(clash.reason,'receipt_conflict');
   assert.equal(clash.accepted_through,1);
   assert.equal(clash.rejected_slot,2);
   assert.equal(clash.rejection_kind,'receipt_conflict');
   const ids=(await db.query('SELECT id FROM medjed_ranking_private.runs ORDER BY id')).rows.map(x=>x.id);
   assert.deepEqual(ids,[uuid(2),uuid(4)]);
   const healthy=await batch(103,1,[named]);
   assert.equal(healthy.accepted_through,1);
   assert.equal((await batch(103,1,[named])).accepted_through,1);
   const finish=await db.query('SELECT public.medjed_finish_v1($1::uuid,$2::uuid,10,1,false) AS ok',[uuid(3),uuid(99)]);
   assert.equal(finish.rows[0].ok,true);
   const repeat=await db.query('SELECT public.medjed_finish_v1($1::uuid,$2::uuid,10,1,false) AS ok',[uuid(3),uuid(99)]);
   assert.equal(repeat.rows[0].ok,true);
   const tally=(await db.query('SELECT count(*)::int AS n FROM medjed_ranking_private.bests')).rows[0].n;
   assert.equal(tally,1);
   assert.equal(Number((await db.query('SELECT total FROM medjed_ranking_private.starts')).rows[0].total),3);
  } finally { await db.close(); }
});
