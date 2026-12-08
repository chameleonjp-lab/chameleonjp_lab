import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const load=p=>readFile(new URL(p,import.meta.url),'utf8');
const docs=p=>load('../docs/chameleonjp-lab/sql/'+p);
const uid=n=>'6dbd905b-0720-4d7d-8c3c-'+String(n).padStart(12,'0');
const slug='tsunawataru';
test('Tsunawataru guest RPC keeps v1, dedups canonical reception and reserves legacy capacity',async()=>{
 const db=await PGlite.create();
 const scalar=async(q,args)=>Object.values((await db.query(q,args)).rows[0])[0];
 const fixture=await load('./fixtures/tsunawataru-start-batch.sql');
 const v1=await docs('tsunawataru-ranking-v1.sql');
 const overlay=await docs('lab-start-receipt-jst-v1.sql');
 try{
  await db.exec(fixture);
  // Existing v1 functions executed verbatim, including historic checks and start timestamp;
  // unrelated ranking views are omitted from this deliberately minimal fixture.
  const unchangedReaders = v1.indexOf('-- Keep the other game readers');
  assert.ok(unchangedReaders>0 && v1.slice(0,unchangedReaders).includes('create function public.tsunawataru_finish_v1('),
    'fixture boundary changed; review existing v1 migration before slicing its compatibility section');
  await db.exec(v1.slice(0,unchangedReaders)+'commit;');
  const metadataStart=overlay.indexOf('create table private.lab_start_receipt_jst_v1');
  const metadataEnd=overlay.indexOf('create or replace function lab_ranking_private.game_plays_between');
  assert.ok(metadataStart>0 && metadataEnd>metadataStart &&
    overlay.slice(metadataStart,metadataEnd).includes('create function private.record_lab_start_receipt_jst_v1('),
    'fixture boundary changed; review overlay migration before slicing writer and permissions');
  await db.exec(overlay.slice(metadataStart,metadataEnd));
  const body=q=>scalar("select md5(prosrc) from pg_proc where oid=$1::regprocedure",[q]);
  const startSig='lab_ranking_private.tsunawataru_start_v1(uuid,uuid,text,text)';
  const finishSig='lab_ranking_private.tsunawataru_finish_v1(uuid,uuid,integer,text)';
  const original=[await body(startSig),await body(finishSig)];
  await db.exec(await docs('tsunawataru-start-batch-v1.sql'));
  const diagnostics=await docs('tsunawataru-start-batch-v1-diagnostics.sql');
  await db.exec(diagnostics);
  await db.exec(diagnostics); // Reapplying the same version leaves all data/roles intact.
  assert.deepEqual([await body(startSig),await body(finishSig)],original);
  const day=await scalar("select ((statement_timestamp() at time zone 'Asia/Tokyo')::date)::text");
  const yesterday=await scalar("select (((statement_timestamp() at time zone 'Asia/Tokyo')::date)-1)::text");
  const tomorrow=await scalar("select (((statement_timestamp() at time zone 'Asia/Tokyo')::date)+1)::text");
  const role=async (name,fn)=>{
    await db.exec('set role '+name);
    try{return await fn()} finally{await db.exec('reset role')}
  };
  const bulk=(producer,n,items,dates=items.map(()=>day))=>role('anon',()=>scalar(
   'select public.tsunawataru_start_batch_v1($1,$2,$3::uuid[],$4::date[])',[uid(producer),n,items.map(uid),dates]));
  const start=(id,player,name)=>role('anon',()=>scalar(
   "select public.tsunawataru_start_v1($1,$2,$3,'rope-1')",[uid(id),player===null?null:uid(player),name]));
  const finish=(id,player,cm)=>role('anon',()=>scalar(
   "select public.tsunawataru_finish_v1($1,$2,$3,'rope-1')",[uid(id),uid(player),cm]));
  const count=(table)=>scalar('select count(*)::int from private.'+table);
  assert.equal((await bulk(700,1,[1])).status,'disabled');
  assert.equal(await count('lab_counted_starts_v1'),0);
  await scalar('select private.set_tsunawataru_batch_v1(true)');
  await assert.rejects(db.exec(diagnostics), /must be disabled/);
  await db.exec('rollback');
  assert.equal(await scalar('select accepting from private.tsunawataru_batch_policy_v1'),true);
  // Use the preceding day as a rollout boundary to verify delayed historical ownership.
  await db.query('update private.tsunawataru_batch_policy_v1 set first_play_day=$1',[yesterday]);
  assert.equal((await bulk(700,2,[2])).reason,'missing_prefix');
  assert.equal((await bulk(700,1,[1,1])).reason,'invalid_input');
  assert.equal((await bulk(700,1,[1],[tomorrow])).reason,'future_day');
  assert.equal(await start(20,null,null),true);
  assert.equal(await start(21,31,'named player'),true);
  const readNamed=()=>scalar('select started_at::text from private.tsunawataru_named_runs_v1 where play_id=$1',[uid(21)]);
  const startTime=await readNamed();
  assert.deepEqual(await bulk(700,1,[21]), {status:'invalid',reason:'receipt_conflict_or_day_before_rollout',
   rejection_kind:'receipt_conflict',rejected_slot:1,accepted_through:0});
  assert.deepEqual(await bulk(700,1,[97,98],[day,'2000-01-01']), {status:'invalid',reason:'receipt_conflict_or_day_before_rollout',
   rejection_kind:'day_before_rollout',rejected_slot:2,accepted_through:0});
  assert.equal(await scalar('select count(*)::int from private.lab_counted_starts_v1 where play_id=$1',[uid(97)]),0);
  assert.equal(await finish(21,32,0),false);
  assert.equal(await finish(21,31,100000000),false);
  assert.equal(await finish(21,31,0),true);
  assert.equal(await readNamed(),startTime);
  assert.equal((await bulk(700,1,[20,1],[yesterday,yesterday])).accepted_through,2);
  assert.equal((await bulk(700,1,[20],[yesterday])).accepted_through,1);
  assert.equal((await bulk(700,2,[1],[day])).reason,'slot_conflict');
  assert.equal((await bulk(701,1,[1],[day])).rejection_kind,'receipt_conflict');
  assert.equal((await bulk(701,1,[1],[yesterday])).accepted_through,1);
  assert.equal(await count('lab_counted_starts_v1'),3);
  assert.equal(await count('lab_start_receipt_jst_v1'),1);
  await db.query("insert into private.lab_counted_starts_v1(play_id,game_slug) values($1,'another_registered_fixture')",[uid(99)]);
  assert.equal((await bulk(702,1,[99])).reason,'receipt_conflict_or_day_before_rollout');
  assert.equal(await scalar('select count(*)::int from private.lab_start_receipt_jst_v1 where play_id=$1',[uid(99)]),0);
  assert.equal(await scalar('select play_day::text from private.lab_start_receipt_jst_v1 where play_id=$1',[uid(1)]),yesterday);
  assert.equal(await start(1,null,null),true);
  assert.equal(await start(1,31,'named player'),false);
  assert.equal(await finish(1,31,0),false);
  const rows=(s,n)=>Array.from({length:n},(_,i)=>s+i);
  assert.equal((await bulk(800,1,rows(101,30))).accepted_through,30);
  assert.equal((await bulk(800,31,rows(131,30))).accepted_through,60);
  assert.equal((await bulk(800,61,rows(161,30))).accepted_through,87);
  assert.equal((await bulk(800,88,rows(188,3))).retry_after_seconds,60);
  assert.equal(await scalar("select count(*)::int from private.lab_counted_starts_v1 where game_slug='tsunawataru'"),90);
  assert.equal(await start(900,31,'still allowed'),true);
  assert.equal(await scalar("select count(*)::int from private.lab_counted_starts_v1 where game_slug='tsunawataru'"),91);
  assert.equal(await scalar('select private.set_tsunawataru_batch_v1(false)'),true);
  assert.equal((await bulk(800,88,rows(188,3))).status,'disabled');
  assert.equal(await scalar('select private.set_tsunawataru_batch_v1(true)'),true);
  assert.equal(await scalar('select first_play_day::text from private.tsunawataru_batch_policy_v1'),yesterday);
  // Advance the isolated canonical receipt window without altering any named timing proof.
  await db.exec(`update private.lab_counted_starts_v1 set started_at=statement_timestamp()-interval '61 seconds'
    where game_slug='tsunawataru'`);
  assert.equal((await bulk(800,88,rows(188,3))).accepted_through,90);
  assert.equal((await bulk(800,88,rows(188,3))).accepted_through,90);
  assert.equal(await scalar("select count(*)::int from private.lab_counted_starts_v1 where game_slug='tsunawataru'"),94);
  assert.equal(await readNamed(),startTime);
  await assert.rejects(role('anon',()=>scalar('select private.set_tsunawataru_batch_v1(false)')),/permission denied/);
  await assert.rejects(role('anon',()=>count('tsunawataru_batch_slots_v1')),/permission denied/);
 }finally{await db.close();}
});
