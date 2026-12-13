import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const load=p=>readFile(new URL(p,import.meta.url),'utf8');
const slug='otoshidama_chinchiro';
const uuid=n=>'83f1e99b-1546-4a6f-8870-'+String(n).padStart(12,'0');
const producer=uuid(1), p2=uuid(2);
const today="(statement_timestamp() at time zone 'Asia/Tokyo')::date";
const extra=`
alter table public.games add column title text,add column game_url text,
 add column description text,add column share_text text,add column release_date date,
 add column display_order integer,add column score_label text,add column best_score_label text,
 add column score_unit text,add column submission_mode text,add column score_min bigint,
 add column score_max bigint;
alter table private.game_play_sessions add column display_name text,add column client_version text,
 add column result_type text,add column finished_at timestamptz,add column updated_at timestamptz;
create table public.players(normalized_name text primary key,display_name text not null);
create table public.game_scores(normalized_name text,game_slug text,ranking_status text);
`;
test('Chinchiro real SQL: receipt-first batches compose with original finish and old-client writes',async()=>{
 const db=await PGlite.create();
 const get=async(q,args)=> (await db.query(q,args)).rows;
 const one=async(q,args)=> (await get(q,args))[0];
 const send=async(prod,first,ids,days)=>(await one(
   'select public.chinchiro_start_batch_v1($1::uuid,$2::bigint,$3::uuid[],$4::date[]) as data',
   [prod,first,ids,days])).data;
 const legacy=async id=>(await one('select public.chinchiro_start_v1($1) as ok',[id])).ok;
 const named=async id=>(await one("select public.chinchiro_finish_v1($1,'fixture',0,0,1,0,0,0,0) as ok",[id])).ok;
 const count=async()=>Number((await one('select total_play_count from public.get_game_play_stats($1)',[slug])).total_play_count);
 const jst=async offset=>(await one('select ('+today+' + $1::integer)::text as day',[offset])).day;
 try {
  await db.exec(await load('./fixtures/lab-batch-foundation.sql'));
  await db.exec(extra);
  for(const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
   '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])
   await db.exec(await load('../docs/chameleonjp-lab/sql/'+name));
  await db.exec(await load('../docs/chameleonjp-lab/sql/otoshidama-chinchiro-v1.sql'));
  await db.exec(await load('../docs/chameleonjp-lab/sql/chinchiro-start-batch-v1.sql'));
  const current=await jst(0), prev=await jst(-1), future=await jst(1);
  assert.equal((await send(producer,1,[uuid(10)],[current])).status,'disabled');
  assert.equal((await one("select private.set_chinchiro_batch_v1(true) as ok")).ok,false);
  await db.exec("update public.games set is_active=true where game_slug='otoshidama_chinchiro'");
  assert.equal((await one("select private.set_chinchiro_batch_v1(true) as ok")).ok,true);
  await db.exec("update private.chinchiro_batch_policy_v1 set first_play_day="+today+"-4");
  // Old-client accepted receipt, now replayed through the new outbox.
  assert.equal(await legacy(uuid(10)),true);
  assert.equal(await count(),1);
  assert.equal((await send(producer,2,[uuid(11)],[prev])).reason,'missing_prefix');
  assert.equal(await named(uuid(11)),false);
  const first=await send(producer,1,[uuid(10),uuid(11),uuid(12)],[prev,prev,current]);
  assert.equal(first.accepted_through,3);
  assert.equal(await count(),3);
  assert.equal(await named(uuid(11)),true);
  assert.equal(await named(uuid(11)),true);
  assert.equal(await count(),3);
  assert.equal(await legacy(uuid(11)),true);
  assert.equal((await send(producer,2,[uuid(11),uuid(12)],[prev,current])).accepted_through,3);
  assert.equal((await send(producer,2,[uuid(12)],[prev])).reason,'slot_conflict');
  // Different producer or later slot: the known first JST day must still match.
  const conflict=await send(p2,1,[uuid(15),uuid(11)],[current,current]);
  assert.deepEqual(conflict,{status:'invalid',reason:'receipt_conflict',accepted_through:0});
  assert.equal(await named(uuid(15)),false); // no earlier slot from that request committed
  assert.equal((await one('select count(*)::int as n from private.chinchiro_batch_slots_v1 where producer_id=$1',[p2])).n,0);
  assert.deepEqual(await send(producer,4,[uuid(11)],[current]),
    {status:'invalid',reason:'receipt_conflict',accepted_through:3});
  assert.equal((await send(p2,1,[uuid(11)],[prev])).accepted_through,1);
  assert.equal(await count(),3);
  assert.equal((await send(producer,4,[uuid(13)],[future])).reason,'future_day');
  assert.equal((await send(producer,4,[uuid(13),uuid(13)],[current,current])).reason,'invalid_input');
  const dayCount=async day=>Number((await one(
   "select play_count from lab_ranking_private.game_plays_between($1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo') where game_slug=$2",
   [day,slug]))?.play_count||0);
  assert.equal(await dayCount(prev),1);
  assert.equal(await dayCount(current),2);
  const dates=(await one("select (s.started_at at time zone 'Asia/Tokyo')::date::text as accepted, d.play_day::text as played from private.lab_counted_starts_v1 s join private.chinchiro_batch_start_days_v1 d using(play_id) where play_id=$1",[uuid(11)]));
  assert.deepEqual(dates,{accepted:current,played:prev});
  // Fill the exact established shared rolling-minute admission cap, never credit a retry twice.
  for(let i=0;i<117;i++)assert.equal(await legacy(uuid(1000+i)),true);
  assert.equal(await count(),120);
  assert.equal((await send(producer,4,[uuid(14)],[current])).accepted_through,3);
  await db.exec("update private.lab_counted_starts_v1 set started_at=now()-interval '2 minutes'");
  const part=await send(producer,4,[uuid(14)],[current]);
  assert.equal(part.accepted_through,4);
  assert.equal(await count(),121);
  await db.exec('set role anon');
  try {
    assert.equal((await send(producer,4,[uuid(14)],[current])).accepted_through,4);
    await assert.rejects(get('select * from private.chinchiro_batch_cursor_v1'), /permission denied/);
  } finally {await db.exec('reset role');}
  await db.exec('begin');
  assert.equal((await send(producer,5,[uuid(15)],[current])).accepted_through,5);
  await db.exec('rollback');
  assert.equal(await count(),121);
  assert.equal(await named(uuid(15)),false);
  assert.equal((await one("select private.set_chinchiro_batch_v1(false) as ok")).ok,true);
  assert.equal((await send(producer,5,[uuid(15)],[current])).status,'disabled');
  assert.equal(await count(),121);
 } finally {await db.close();}
});
