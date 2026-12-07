import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE??'@electric-sql/pglite');
const src=n=>readFile(new URL(n,import.meta.url),'utf8');
const lab='../../sql/';
const fixture=await src('../../../../scripts/fixtures/lab-batch-foundation.sql');
const install=await src('receiver-only.sql');
const original=await src(lab+'lab-play-start-batch-v1.sql');
const inventorySQL=`select n.nspname,p.proname,md5(p.prosrc) as body,p.proconfig,
p.proowner,p.proacl, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p join pg_namespace n on p.pronamespace=n.oid
where p.proname in ('get_game_play_stats','game_plays_between','lab_monthly_game_plays_v1','lab_play_summary_v1','play_summary_v1')
order by 1,2,7`;
const sender='b2222222-2222-4222-8222-222222222222';
async function prep(){
 const db=await PGlite.create();
 await db.exec(fixture);
 for(const p of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql'])await db.exec(await src(lab+p));
 await db.exec("insert into public.games values ('fixture',true); insert into private.named_fixture values ('fixture','player',4); select private.enable_lab_counted_starts_v1('fixture');");
 return db;
}
const q=(db,s,p)=>(db.query(s,p)).then(r=>r.rows);
const value=(db,s,p)=>q(db,s,p).then(r=>r[0].v);
const stats=db=>q(db,"select * from public.lab_play_summary_v1()");
const receiver=db=>value(db,"select md5(prosrc) as v from pg_proc where oid='public.lab_record_play_start_batch_v1(uuid,text,date,bigint)'::regprocedure");
export async function verifyFreshClosedReceiver(){
const fresh=await prep();
try {
 const [priorReader,priorTotals]=await Promise.all([q(fresh,inventorySQL),stats(fresh)]);
 await fresh.exec(install);
 assert.deepEqual(await q(fresh,inventorySQL),priorReader);assert.deepEqual(await stats(fresh),priorTotals);
 const acl=await q(fresh,`select r,
 has_function_privilege(r,'public.lab_record_play_start_batch_v1(uuid,text,date,bigint)','execute') as receive,
 has_table_privilege(r,'private.lab_play_batch_modes_v1','select') as policy
 from unnest(array['anon','authenticated','service_role']) r`);
 assert(acl.every(r=>!r.receive&&!r.policy));
 assert.equal(await value(fresh,"select to_regprocedure('private.set_lab_play_batch_v1(text,boolean)') is null as v"),true);
 assert.equal(await value(fresh,"select count(*)::int as v from private.lab_play_batch_modes_v1"),0);
 const functionHash=await receiver(fresh);
 const unarmed=await value(fresh,"select public.lab_record_play_start_batch_v1($1,'fixture',(now() at time zone 'Asia/Tokyo')::date,1) as v",[sender]);
 assert.equal(unarmed.status,'disabled');
 await assert.rejects(fresh.exec(install),/Existing batch intake/);await fresh.exec('rollback');
 assert.equal(await receiver(fresh),functionHash);assert.deepEqual(await q(fresh,inventorySQL),priorReader);
} finally {await fresh.close();}
const existing=await prep();
try {
 await existing.exec(original);
 await existing.exec("select private.set_lab_play_batch_v1('fixture',true)");
 await value(existing,"select public.lab_record_play_start_batch_v1($1,'fixture',(now() at time zone 'Asia/Tokyo')::date,3) as v",[sender]);
 const [saved,liveReaders]=await Promise.all([q(existing,"select accepted_total,game_slug,play_day,producer_id from private.lab_play_batch_highwater_v1"),q(existing,inventorySQL)]);
 assert.equal(saved[0].accepted_total,3);
 await assert.rejects(existing.exec(install),/Existing batch intake/);await existing.exec('rollback');
 assert.deepEqual(await q(existing,"select accepted_total,game_slug,play_day,producer_id from private.lab_play_batch_highwater_v1"),saved);
 assert.deepEqual(await q(existing,inventorySQL),liveReaders);
 console.log('PASS staged phase: fresh reader hashes/ACL/totals unchanged; no callable public receiver or switch; repeat and populated existing V2 refuse without writes.');
}finally{await existing.close();}
}
