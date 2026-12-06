import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import test from 'node:test';
const {PGlite} = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const here = new URL('.',import.meta.url);
const staged = await access(new URL('../pinned/', here)).then(()=>true,()=>false);
const repo = new URL(staged?'../pinned/':'../',here);
const sql=name=>readFile(new URL('docs/chameleonjp-lab/sql/'+name,repo),'utf8');
const fixture=name=>readFile(new URL(name,here),'utf8');
const uid=n=>'7a7a8a6a-1234-4321-8401-'+String(n).padStart(12,'0');
const normal='elevator_jump_normal_ej6_lift5';
const hard='elevator_jump_hard_ej6_lift5';
const release='ej-6/lift-5';

test('Elevator receipts preserve both ranked modes, prior history and original verified finish',async()=>{
  const db=await PGlite.create();
  const rows=async (s,p)=> (await db.query(s,p)).rows;
  const value=async (s,p)=>Object.values((await rows(s,p))[0])[0];
  const body=name=>value('select md5(prosrc) from pg_proc where oid=$1::regprocedure',[name]);
  const anon=async f=>{await db.exec('set role anon'); try{return await f()}finally{await db.exec('reset role')}};
  const stats=slug=>value('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const date=(n=0)=>value("select (((clock_timestamp() at time zone 'Asia/Tokyo')::date)+$1::integer)::text",[n]);
  const period=async (a,b)=>
    Object.fromEntries((await rows(`select game_slug,play_count::int from lab_ranking_private.game_plays_between(
      $1::date::timestamp at time zone 'Asia/Tokyo', $2::date::timestamp at time zone 'Asia/Tokyo')`,[a,b])).map(r=>[r.game_slug,r.play_count]));
  try {
    await db.exec(await readFile(new URL('scripts/fixtures/lab-batch-foundation.sql',repo),'utf8'));
    await db.exec(await fixture('fixtures/elevator-jump-start-batch.sql'));
    for(const f of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
      '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql','chinchiro-start-batch-v1.sql',
      'lab-start-receipt-jst-v1.sql','elevator-jump-rankings-v1.sql']) await db.exec(await sql(f));
    await db.exec("update private.lab_counted_start_modes_v1 set enabled_at=date '2025-01-01'");
    const protectedFns=[
      'lab_ranking_private.game_plays_between(timestamptz,timestamptz)',
      'public.get_game_play_stats(text)','public.lab_record_play_start_v1(uuid,text)',
      'lab_ranking_private.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text)',
    ];
    const originals=await Promise.all(protectedFns.map(body));
    await db.exec(await fixture('../docs/chameleonjp-lab/sql/elevator-jump-start-batch-v1.sql'));
    assert.deepEqual(await Promise.all(protectedFns.map(body)),originals);
    const today=await date(), yesterday=await date(-1), tomorrow=await date(1);
    const batch=(owner,from,ids,days=ids.map(()=>yesterday),slug=normal,version=release)=>anon(()=>
      value('select public.elevator_jump_start_batch_v1($1,$2,$3::uuid[],$4::date[],$5,$6)',
      [uid(owner),from,ids.map(uid),days,slug,version]));
    const legacy=(n,slug)=>anon(()=>value('select public.lab_record_play_start_v1($1,$2)',[uid(n),slug]));
    const finish=(n,slug,version=release,score=500,stage=1,kind='retire')=>anon(()=>value(
      'select public.elevator_jump_finish_v1($1,$2,$3,$4,$5,$6,$7)',[uid(n),'固定の名前',slug,version,score,stage,kind]));

    assert.equal((await batch(100,1,[1])).status,'disabled');
    assert.equal((await finish(1,normal)).accepted,false); // no dedicated receipt -> no score
    assert.equal(await value('select private.set_elevator_jump_batch_v1(true)'),true);
    await db.query('update private.elevator_jump_batch_policy_v1 set first_play_day=$1',[yesterday]);
    assert.equal((await batch(100,1,[1],[yesterday],'elevator_jump_experiment_ej6_lift5')).reason,'invalid_input');
    assert.equal((await batch(100,1,[1],[yesterday],normal,'ej-6/not-lift')).reason,'invalid_input');
    assert.equal((await batch(100,1,[1,1])).reason,'invalid_input');
    assert.equal((await batch(100,2,[1])).reason,'missing_prefix');
    assert.equal((await batch(100,1,[1],[tomorrow])).reason,'future_day');

    assert.equal(await legacy(2,normal),true);
    await db.query(`update private.lab_counted_starts_v1 set started_at=$1::date::timestamp at time zone 'Asia/Tokyo'
      where play_id=$2`,[today,uid(2)]); // legacy received exactly at the next Tokyo midnight
    assert.deepEqual(await period(yesterday,today),{});
    assert.deepEqual(await period(today,tomorrow),{[normal]:1});
    assert.equal((await batch(100,1,[1,2])).accepted_through,2);
    assert.equal((await batch(100,1,[1])).accepted_through,1); // limited to the submitted range
    assert.equal((await batch(100,1,[1],[today])).reason,'slot_conflict');
    assert.equal((await batch(101,1,[1],[today])).reason,'receipt_conflict_or_day_before_rollout');
    assert.equal((await batch(101,1,[1])).accepted_through,1);
    assert.equal((await batch(100,1,[1],[yesterday],hard)).reason,'receipt_conflict_or_day_before_rollout');
    assert.equal((await batch(100,1,[3],[yesterday],hard)).accepted_through,1); // independent mode cursor
    assert.equal(await legacy(1,normal),true);
    assert.equal(await legacy(1,hard),false);
    assert.equal(await stats(normal),2); assert.equal(await stats(hard),1);
    assert.deepEqual(await period(yesterday,today),{[normal]:1,[hard]:1});
    assert.deepEqual(await period(today,tomorrow),{[normal]:1});
    assert.deepEqual(await period(yesterday,tomorrow),{[normal]:2,[hard]:1});
    assert.deepEqual(await period(today,today),{});
    assert.equal(await value('select count(*)::int from private.lab_start_receipt_jst_v1 where play_id=$1',[uid(2)]),0);

    assert.equal((await finish(1,hard)).accepted,false);
    assert.equal((await finish(1,normal,'ej-6/lift-4')).accepted,false);
    assert.equal((await finish(1,normal,release,701)).accepted,false);
    assert.equal((await finish(1,normal)).play_id,uid(1));
    assert.equal((await finish(1,normal)).play_id,uid(1));
    await assert.rejects(finish(1,normal,release,600),/play result already recorded/);
    assert.equal((await finish(3,hard)).play_id,uid(3));
    assert.equal(await value('select sum(play_count)::int from private.elevator_jump_bests_v1'),2);
    assert.equal(await stats(normal),2); // named finish does not add another start

    const make=(start,n)=>Array.from({length:n},(_,i)=>start+i);
    // Reset only isolated receipt time, not metadata or ranking evidence. Grants remain unchanged.
    await db.exec("update private.lab_counted_starts_v1 set started_at=statement_timestamp()-interval '2 minutes'");
    assert.equal((await batch(777,1,make(1000,30))).accepted_through,30);
    assert.equal((await batch(777,31,make(1030,30))).accepted_through,60);
    assert.equal((await batch(777,61,make(1060,29))).accepted_through,89);
    assert.equal((await batch(777,90,make(1089,3))).accepted_through,90);
    assert.equal((await batch(777,91,make(1090,2))).retry_after_seconds,60);
    assert.equal(await legacy(1300,normal),true);
    assert.equal((await batch(778,1,[1400],[yesterday],hard)).accepted_through,1);

    assert.equal(await value('select private.set_elevator_jump_batch_v1(false)'),true);
    assert.equal((await batch(777,91,make(1090,2))).status,'disabled');
    assert.equal(await value('select private.set_elevator_jump_batch_v1(true)'),true);
    assert.equal(await value('select first_play_day::text from private.elevator_jump_batch_policy_v1'),yesterday);
    await db.exec("update private.lab_counted_starts_v1 set started_at=statement_timestamp()-interval '2 minutes'");
    assert.equal((await batch(777,91,make(1090,2))).accepted_through,92);
    assert.equal((await batch(777,91,make(1090,2))).accepted_through,92);
    await assert.rejects(anon(()=>value('select private.set_elevator_jump_batch_v1(false)')),/permission denied/);
    await assert.rejects(anon(()=>value('select count(*) from private.elevator_jump_batch_slots_v1')),/permission denied/);
  } finally {await db.close();}
});
