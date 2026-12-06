import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import test from 'node:test';
const {PGlite} = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const here = new URL('.',import.meta.url);
const staged=await access(new URL('../pinned/',here)).then(()=>true,()=>false);
const repo=new URL(staged?'../pinned/':'../',here);
const sql=name=>readFile(new URL('docs/chameleonjp-lab/sql/'+name,repo),'utf8');
const testFile=name=>readFile(new URL(name,here),'utf8');
const uid=n=>'6d07a040-4760-4400-8f20-'+String(n).padStart(12,'0');
const slug='mojisu_mahou';
const version='mojisu-v1';

test('Mojisu exact starts, both legacy orders, JST and independent named ranking stay single-counted',async()=>{
 const db=await PGlite.create();
 const rows=async (q,p)=> (await db.query(q,p)).rows;
 const val=async (q,p)=>Object.values((await rows(q,p))[0])[0];
 const anon=async fn=>{await db.exec('set role anon');try{return await fn();}finally{await db.exec('reset role');}};
 const receipts=()=>val('select count(*)::int from private.lab_counted_starts_v1 where game_slug=$1',[slug]);
 const stats=()=>val('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
 const registry=()=>val('select player_count::int from public.get_game_play_stats($1)',[slug]);
 const day=delta=>val("select (((clock_timestamp() at time zone 'Asia/Tokyo')::date)+$1::integer)::text",[delta]);
 const period=(a,b)=>val(`select coalesce(sum(play_count),0)::int from lab_ranking_private.game_plays_between(
      $1::date::timestamp at time zone 'Asia/Tokyo',
      $2::date::timestamp at time zone 'Asia/Tokyo') where game_slug=$3`,[a,b,slug]);
 const procHash=name=>val('select md5(prosrc) from pg_proc where oid=$1::regprocedure',[name]);
 const legacy=id=>anon(()=>val('select public.lab_record_play_start_v1($1,$2)',[uid(id),slug]));
 const batch=(sender,n,items,days)=>anon(()=>val(
   'select public.mojisu_start_batch_v1($1,$2,$3::uuid[],$4::date[])',[uid(sender),n,items.map(uid),days]));
 const start=(id,name='fixture name')=>anon(()=>val('select public.start_game_play_v1($1,$2,$3,$4)',[uid(id),name,slug,version]));
 const finish=(id,name='fixture name')=>anon(()=>val("select public.finish_game_play_v1($1,$2,$3,'clear',10,1000,$4,null)",[id,name,slug,version]));
 const score=(id,submission)=>anon(async()=> (await rows(
   'select * from public.submit_score_idempotent_v1($1,$2,$3,$4,1000,$5)',[id,uid(submission),'fixture name',slug,version]))[0]);
 try{
  await db.exec(await readFile(new URL('scripts/fixtures/lab-batch-foundation.sql',repo),'utf8'));
  await db.exec(await testFile('./fixtures/mojisu-start-batch.sql'));
  const named=await sql('20260828015126_ranking_submission_contract_v1.sql');
  const first=named.indexOf('create or replace function public.start_game_play_v1(');
  const finishAt=named.indexOf('create or replace function public.finish_game_play_v1(');
  const grantsAt=named.indexOf('revoke all on function public.start_game_play_v1(text, text, text)');
  const afterResult=named.indexOf('$function$;',named.indexOf('create or replace function public.submit_score_idempotent_v1('));
  assert(first>0&&finishAt>first&&afterResult>finishAt&&grantsAt>afterResult);
  // Run the exact table/index DDL and real finish/score functions, not simulations of those functions.
  await db.exec(named.slice(0,first));
  await db.exec(named.slice(finishAt,afterResult+'$function$;'.length));
  await db.exec(await sql('20260829065129_ranking_start_idempotency_v1.sql'));
  await db.exec(named.split('\n').filter(x=>/^(revoke all|grant execute) on function public\.(finish_game_play_v1|submit_score_idempotent_v1)\(/.test(x)).join('\n'));
  for(const p of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
    '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql','chinchiro-start-batch-v1.sql','lab-start-receipt-jst-v1.sql'])
    await db.exec(await sql(p));
  await db.exec("insert into public.games(game_slug,is_active,display_order,game_url,submission_mode,top_ranking_type,score_order,score_min,score_max,score_scale,score_decimals) values ('mojisu_mahou',false,69,'https://chameleonjp-lab.github.io/mojisu_mahou/','shared','best','desc',0,16700,1,0),('unrelated',true,1,'https://localhost/unrelated/',null,null,'desc',0,100,1,0)");
  await db.exec(await sql('mojisu-mahou-lab-activate.sql'));
  // Historical lookup periods must contain historical test launches.
  await db.exec("update private.lab_counted_start_modes_v1 set enabled_at=date '2025-01-01'");
  const protectedFns=[
    'public.start_game_play_v1(uuid,text,text,text)','public.finish_game_play_v1(uuid,text,text,text,integer,integer,text,integer)',
    'public.submit_score_idempotent_v1(uuid,uuid,text,text,integer,text)','public.get_game_play_stats(text)',
    'lab_ranking_private.game_plays_between(timestamptz,timestamptz)'
  ];
  const original=await Promise.all(protectedFns.map(procHash));
  await db.exec(await testFile('../docs/chameleonjp-lab/sql/mojisu-start-batch-v1.sql'));
  assert.deepEqual(await Promise.all(protectedFns.map(procHash)),original);
  const jEarlier=await day(-2),jPrior=await day(-1),jToday=await day(0),jNext=await day(1);
  const accept=(s,n,ids,days=ids.map(()=>jPrior))=>batch(s,n,ids,days);
  assert.equal((await accept(300,1,[1])).status,'disabled');
  assert.equal(await receipts(),0);

  // Stage a previously received v1 event exactly at JST midnight. Later
  // retries cannot move the event to the prior JST day.
  assert.equal(await legacy(1),true);
  await db.query("update private.lab_counted_starts_v1 set started_at=$2::date::timestamp at time zone 'Asia/Tokyo' where play_id=$1",[uid(1),jToday]);
  assert.equal(await period(jPrior,jToday),0);
  assert.equal(await period(jToday,jNext),1);
  assert.equal(await stats(),1);
  assert.equal(await val('select private.set_mojisu_batch_v1(true)'),true);
  await db.query('update private.mojisu_batch_policy_v1 set first_play_day=$1',[jPrior]);
  assert.equal((await accept(300,1,[7],[jEarlier])).reason,'receipt_conflict_or_day_before_rollout');
  assert.equal((await accept(300,2,[7])).reason,'missing_prefix');
  assert.equal((await accept(300,1,[7],[jNext])).reason,'future_day');
  assert.equal((await accept(300,1,[7,7])).reason,'invalid_input');

  // The named ranking path may finish independently of queued v2 starts.
  // Shared start_id is the counted UUID, play_id is the separate ranking proof.
  const opened=await start(2);
  assert.equal(opened.start_id,uid(2)); assert.notEqual(opened.play_id,uid(2));
  assert.equal((await start(2)).play_id,opened.play_id);
  assert.equal((await start(2,'different')).reason,'start_id_conflict');
  assert.equal((await finish(uid(2))).reason,'play_not_found');
  assert.equal((await finish(opened.play_id,'different')).reason,'play_payload_mismatch');
  assert.equal((await finish(opened.play_id)).duplicate,false);
  assert.equal((await finish(opened.play_id)).duplicate,true);
  assert.equal((await score(opened.play_id,200)).result_play_id,opened.play_id);
  assert.equal((await score(opened.play_id,200)).was_duplicate,true);
  assert.equal(await registry(),1);
  assert.equal(await receipts(),1);assert.equal(await stats(),1);
  assert.equal(await period(jToday,jNext),1); // named score not a second start

  assert.equal((await accept(300,1,[1,2])).accepted_through,2);
  assert.equal((await accept(300,1,[1])).accepted_through,1);
  assert.equal((await accept(300,2,[2],[jToday])).reason,'slot_conflict');
  assert.equal((await accept(301,1,[2],[jToday])).reason,'receipt_conflict_or_day_before_rollout');
  assert.equal((await accept(301,1,[2])).accepted_through,1);
  assert.equal(await legacy(2),true);
  assert.equal((await accept(300,3,[3],[jToday])).accepted_through,3);
  assert.equal(await legacy(3),true);
  assert.equal(await val('select count(*)::int from private.lab_start_receipt_jst_v1 where play_id=$1',[uid(1)]),0);
  assert.equal(await val('select play_day::text from private.lab_start_receipt_jst_v1 where play_id=$1',[uid(2)]),jPrior);
  assert.equal(await val('select play_day::text from private.lab_start_receipt_jst_v1 where play_id=$1',[uid(3)]),jToday);
  assert.equal(await period(jPrior,jToday),1);
  assert.equal(await period(jToday,jNext),2);
  assert.equal(await period(jPrior,jNext),3);
  assert.equal(await stats(),3);assert.equal(await receipts(),3);assert.equal(await registry(),1);
  assert.equal(await period(jToday,jToday),0);

  const earlier=(n,k)=>Array.from({length:k},(_,i)=>n+i);
  await db.exec("update private.lab_counted_starts_v1 set started_at=statement_timestamp()-interval '2 minutes'");
  assert.equal((await accept(400,1,earlier(1000,30))).accepted_through,30);
  assert.equal((await accept(400,31,earlier(1030,30))).accepted_through,60);
  assert.equal((await accept(400,61,earlier(1060,29))).accepted_through,89);
  assert.equal((await accept(400,90,earlier(1089,4))).accepted_through,90);
  assert.equal((await accept(400,91,earlier(1090,3))).retry_after_seconds,60);
  assert.equal(await legacy(1300),true);
  assert.equal(await val('select private.set_mojisu_batch_v1(false)'),true);
  assert.equal((await accept(400,91,earlier(1090,3))).status,'disabled');
  assert.equal(await val("select private.set_lab_play_batch_v1('mojisu_mahou',true)"),true);
  assert.equal(await val('select private.set_mojisu_batch_v1(true)'),false);
  assert.equal(await val("select private.set_lab_play_batch_v1('mojisu_mahou',false)"),true);
  assert.equal(await val('select private.set_mojisu_batch_v1(true)'),true);
  assert.equal(await val('select first_play_day::text from private.mojisu_batch_policy_v1'),jPrior);
  await db.exec("update private.lab_counted_starts_v1 set started_at=statement_timestamp()-interval '2 minutes'");
  assert.equal((await accept(400,91,earlier(1090,3))).accepted_through,93);
  assert.equal((await accept(400,91,earlier(1090,3))).accepted_through,93);
  assert.equal(await stats(),97); // 3 preserved starts + 93 in batch + 1 direct.
  assert.equal(await receipts(),97);
  await assert.rejects(anon(()=>val('select private.set_mojisu_batch_v1(true)')),/permission denied/);
 }finally{await db.close();}
});
