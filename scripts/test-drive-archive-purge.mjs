import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const migration=await readFile(new URL('../docs/chameleonjp-lab/sql/lab-drive-archive-ledger-v1.sql',import.meta.url),'utf8');
test('verified unchanged final records alone are cleared; active work, changed records and replay stay safe',async()=>{
 const db=await PGlite.create();
 try{
  await db.exec(`create role anon; create role authenticated; create schema private; create schema cron;
   create table private.kamereoru_results(play_id uuid primary key,body jsonb,received_at timestamptz,status text,verified_at timestamptz,details_purged_at timestamptz);
   create table private.kamereoru_jobs(play_id uuid);
   create table private.kamereoru_config(detail_retention interval);
   insert into private.kamereoru_config values(interval '30 days');
   create table cron.job_run_details(runid bigint primary key,status text,end_time timestamptz);
   insert into private.kamereoru_results
   select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'{"score":1}',now()-interval '31 days','official',now()-interval '9 days',null from generate_series(1,7) i;
   update private.kamereoru_results set received_at=now()-interval '15 days' where play_id::text like '%002';
   update private.kamereoru_results set status='rejected' where play_id::text like '%003';
   insert into private.kamereoru_jobs select play_id from private.kamereoru_results where play_id::text like '%004';
   update private.kamereoru_results set verified_at=null where play_id::text like '%005';
   update private.kamereoru_results set status='no_rank' where play_id::text like '%007';
   insert into cron.job_run_details values(1,'succeeded',now()-interval '31 days'),(2,'failed',now()-interval '8 days'),(3,'failed',now()-interval '31 days'),(4,'running',null),(5,'succeeded',now());`);
  const rows=(await db.query("select play_id,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') row_sha256 from private.kamereoru_results r")).rows;
  const cron=(await db.query("select runid::text,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') row_sha256 from cron.job_run_details r")).rows;
  await db.exec(migration);
  await db.exec(`update private.kamereoru_results set body='{"score":2}' where play_id::text like '%006';
   insert into private.lab_drive_archive_files_v1(archive_key,source_schema,source_table,drive_file_id,container_sha256,cipher_sha256,plain_sha256,record_count,verified_at)
   values('results','private','kamereoru_results','verified-test',repeat('a',64),repeat('b',64),repeat('c',64),7,now()),
   ('cron','cron','job_run_details','verified-test',repeat('a',64),repeat('b',64),repeat('c',64),5,now());`);
  const purge=async(id,proof)=>Number((await db.query('select private.purge_drive_archived_kamereoru_v1($1,$2::jsonb) n',[id,JSON.stringify(proof)])).rows[0].n);
  await assert.rejects(purge(999,rows),/verified archive missing/);
  await assert.rejects(purge(1,[rows[0],rows[0]]),/duplicate archive receipts/);
  assert.equal(await purge(1,rows),2);
  assert.equal(await purge(1,rows),0);
  const remaining=(await db.query('select count(*)::integer n from private.kamereoru_results where body is not null')).rows[0].n;
  assert.equal(remaining,5);
  assert.equal((await db.query('select purged_count from private.lab_drive_archive_files_v1 where id=1')).rows[0].purged_count,2);
  assert.equal((await db.query('select private.purge_drive_archived_cron_v1(2,$1::jsonb) n',[JSON.stringify(cron)])).rows[0].n,2);
  assert.deepEqual((await db.query('select runid::integer from cron.job_run_details order by runid')).rows,[{runid:2},{runid:4},{runid:5}]);
  await db.exec('set role anon');
  await assert.rejects(purge(1,rows),/permission denied/);
  await assert.rejects(db.query('select * from private.lab_drive_archive_files_v1'),/permission denied/);
 }finally{await db.close();}
});
