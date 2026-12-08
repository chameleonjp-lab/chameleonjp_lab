import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,access} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const fixture=async name=>readFile(new URL(name,import.meta.url),'utf8');
const staged=await access(new URL('./pinned-lab-start-receipt-jst-v1.sql',import.meta.url)).then(()=>true,()=>false);
function sql(name){
 const rel=staged?(name==='lab-start-receipt-jst-v1.sql'?'./pinned-lab-start-receipt-jst-v1.sql':
    ['junglegym-start-batch-v1.sql','junglegym-start-batch-diagnostics-v1.sql'].includes(name)?'./'+name:
    name==='junglegym-ranking-v1.sql'?'../original/'+name:
    ['chinchiro-start-batch-v1.sql','lab-play-start-batch-v1.sql'].includes(name)
     ?'../../../lab-candidate/docs/chameleonjp-lab/sql/'+name:'../../../server/'+name)
   :'../docs/chameleonjp-lab/sql/'+name;
 return fixture(rel);
}
const id=n=>'d172fcb2-0eba-4c90-81cf-'+String(n).padStart(12,'0');
test('original Jungle Gym SQL and batch atomic receipt/score ownership',async()=>{
 const db=await PGlite.create();
 const rows=async(q,a)=> (await db.query(q,a)).rows;
 const first=async(q,a)=> (await rows(q,a))[0];
 const status=async(mode,p,n,ids,names,days,player=id(8))=>(await first('select public.junglegym_start_batch_v1($1,$2,$3,$4,$5,$6,$7) result',[p,mode,n,ids,ids.map(()=>player),names,days])).result;
 const legacy=(run,mode,name)=>first('select public.junglegym_start_v1($1,$2,$3,$4) ok',[run,id(8),mode,name]).then(r=>r.ok);
 const finish=(run,n)=>first('select public.junglegym_finish_v1($1,$2,$3) ok',[run,id(8),n]).then(r=>r.ok);
 const day=(off)=>first("select ((now() at time zone 'Asia/Tokyo')::date+$1::integer)::text as play_day",[off]).then(r=>r.play_day);
 const count=()=>first("select total_play_count::int total from public.junglegym_stats_v1()").then(r=>r.total);
 try {
  let support=await fixture(staged?'../../../lab-candidate/scripts/fixtures/lab-batch-foundation.sql':'./fixtures/lab-batch-foundation.sql');
  support=support.replace('create table jungle_gym_ranking.runs(started_at timestamptz);','')
    .replace('create schema jungle_gym_ranking;','')
    .replace('create table jungle_gym_ranking.bests(display_name text);','')
    .replace(/create function public\.junglegym_stats_v1\(\) returns table\(total_play_count bigint\)\n *language sql as \$\$ select 0::bigint \$\$;/,'');
  await db.exec(support);
  await db.exec(`alter table public.games add column title text,add column game_url text,
    add column description text,add column share_text text,add column display_order integer,
    add column release_date date,add column submission_mode text,add column top_ranking_type text,
    add column score_order text,add column score_unit text,add column score_scale integer,
    add column score_decimals integer,add column score_label text,add column first_score_label text,
    add column best_score_label text,add column score_min integer,add column score_max integer`);
  await db.exec(await sql('junglegym-ranking-v1.sql'));
  for(const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql','chinchiro-start-batch-v1.sql','lab-start-receipt-jst-v1.sql'])
    await db.exec(await sql(name));
  await db.exec(await sql('junglegym-start-batch-v1.sql'));
  await db.exec(await sql('junglegym-start-batch-diagnostics-v1.sql'));
  await db.exec(await sql('junglegym-start-batch-diagnostics-v1.sql'));
  const prev=await day(-1),today=await day(0),tomorrow=await day(1);
  assert.equal((await status('normal',id(1),1,[id(10)],[null],[today])).status,'disabled');
  for(const mode of ['normal','hard','oni_hard'])
    assert.equal((await first('select jungle_gym_ranking.set_batch_accepting_v1($1,true) ok',[mode])).ok,true);
  await assert.rejects(db.exec(await sql('junglegym-start-batch-diagnostics-v1.sql')), /modes must be disabled/);
  await db.exec('ROLLBACK');
  await db.exec("update jungle_gym_ranking.batch_policy_v1 set first_play_day=(now() at time zone 'Asia/Tokyo')::date-2");
  for (const [slot,mode] of ['normal','hard','oni_hard'].entries()) {
    const newIds=[id(800+slot*3),id(801+slot*3),id(802+slot*3)];
    const tooOld=await day(-3);
    const whole=await status(mode,id(880+slot),1,newIds,[null,null,'named'],[prev,tooOld,today]);
    const other=await status(mode,id(890+slot),1,newIds,[null,null,'named'],[tooOld,prev,today]);
    assert.deepEqual(whole,{status:'invalid',reason:'before_rollout',accepted_through:0,
      rejected_slot:2,rejection_kind:'day_before_rollout'});
    assert.deepEqual(other,{...whole,rejected_slot:1});
    assert.equal((await first('select count(*)::int n from jungle_gym_ranking.runs where run_id = any($1::uuid[])',[newIds])).n,0);
  }
  // The diagnostic is an absolute stream position, including already accepted slices.
  await db.exec('BEGIN');
  for (const [i,mode] of ['normal','hard','oni_hard'].entries()) {
    const producer=id(900+i), good=id(910+i);
    assert.equal((await status(mode,producer,1,[good],['test'],[prev])).accepted_through,1);
    const tooOld=await day(-3);
    const held=await status(mode,producer,2,[id(920+i),id(930+i)],[null,null],[tooOld,tooOld]);
    assert.deepEqual(held,{status:'invalid',reason:'before_rollout',accepted_through:1,
      rejected_slot:2,rejection_kind:'day_before_rollout'});
    assert.equal((await status(mode,producer,1,[good],['test'],[prev])).accepted_through,1);
    const conflict=await status(mode,producer,1,[good],['different'],[prev]);
    assert.deepEqual(conflict,{status:'invalid',reason:'receipt_conflict',accepted_through:1});
  }
  await db.exec('ROLLBACK');
  assert.equal(await legacy(id(10),'normal','existing'),true);
  const old=await first("select started_at::text from jungle_gym_ranking.runs where run_id=$1",[id(10)]);
  assert.equal(await finish(id(11),300),false);
  assert.equal((await status('normal',id(1),2,[id(11)],[null],[prev])).reason,'missing_prefix');
  assert.equal((await status('normal',id(1),1,[id(10),id(11)],['existing','new'],[prev,prev])).accepted_through,2);
  assert.deepEqual(await first("select started_at::text from jungle_gym_ranking.runs where run_id=$1",[id(10)]),old);
  const dates=await first(`select (r.started_at at time zone 'Asia/Tokyo')::date::text accepted,
       d.play_day::text original from jungle_gym_ranking.runs r
       join jungle_gym_ranking.batch_start_days_v1 d using(run_id) where r.run_id=$1`,[id(11)]);
  assert.deepEqual(dates,{accepted:today,original:prev});
  assert.equal((await first("select count(*)::int n from jungle_gym_ranking.batch_start_days_v1 where run_id=$1",[id(10)])).n,0);
  const dayTotal=async(d,offset=1)=>Number((await first(`select play_count from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+$2::integer)::timestamp at time zone 'Asia/Tokyo') where game_slug='junglegym_onigokko'`,[d,offset]))?.play_count??0);
  assert.equal(await dayTotal(prev),1);
  assert.equal(await dayTotal(today),1);
  assert.equal(await dayTotal(prev,2),2);
  assert.equal(await dayTotal(prev,0),0);
  const subday=await first(`select play_count::int n from lab_ranking_private.game_plays_between(
    ($1::date::timestamp+interval '23 hours') at time zone 'Asia/Tokyo',
    ($1::date::timestamp+interval '23 hours 30 minutes') at time zone 'Asia/Tokyo') where game_slug='junglegym_onigokko'`,[prev]);
  assert.equal(subday.n,1); // Same whole-overlap rule as shared #122.
  // A matching UUID in another authority must never be excluded by the Jungle source.
  await db.exec("insert into public.games(game_slug,is_active) values('fixture_common',true); insert into private.lab_counted_start_modes_v1 values('fixture_common',0,now()-interval '7 day')");
  await rows("insert into private.lab_counted_starts_v1(play_id,game_slug) values($1,'fixture_common')",[id(11)]);
  assert.equal((await first(`select play_count::int n from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug='fixture_common'`,[today])).n,1);
  assert.equal(await finish(id(11),300),true);
  assert.equal(await finish(id(11),300),true);
  assert.equal(await finish(id(11),301),false);
  assert.equal((await status('normal',id(2),1,[id(11)],['new'],[prev])).accepted_through,1);
  assert.equal((await status('normal',id(1),2,[id(11)],['new'],[today])).reason,'receipt_conflict');
  assert.equal((await status('hard',id(1),1,[id(11)],['new'],[prev])).reason,'receipt_conflict');
  assert.equal((await status('hard',id(1),1,[id(12)],[null],[tomorrow])).reason,'future_day');
  assert.equal((await status('hard',id(1),1,[id(12)],[null],[today])).accepted_through,1);
  assert.equal(await finish(id(12),100),false);
  await db.exec("update jungle_gym_ranking.batch_policy_v1 set bucket_start=date_trunc('minute',statement_timestamp()),used=119 where mode='oni_hard'");
  assert.equal((await status('oni_hard',id(1),1,[id(13),id(14)],['a','b'],[today,today])).accepted_through,1);
  assert.equal(await count(),4);
  await db.exec('set role anon');
  try {
    await assert.rejects(rows("select * from jungle_gym_ranking.batch_slots_v1"),/permission denied/);
    await assert.rejects(rows("select * from private.lab_dedicated_receipt_jst_v1"),/permission denied/);
    assert.equal((await status('normal',id(1),1,[id(10),id(11)],['existing','new'],[prev,prev])).accepted_through,2);
  } finally {await db.exec('reset role');}
  await db.exec('begin');
  assert.equal((await status('normal',id(1),3,[id(15)],[null],[today])).accepted_through,3);
  await db.exec('rollback');
  assert.equal(await count(),4);
  assert.equal((await first("select count(*)::int n from jungle_gym_ranking.batch_start_days_v1 where run_id=$1",[id(15)])).n,0);
 } finally {await db.close();}
});
