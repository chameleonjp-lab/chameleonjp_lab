import assert from 'node:assert/strict';
import {readPinnedSources} from './pinned.mjs';
const sql=await readPinnedSources(...process.argv.slice(2,4));
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const {pgcrypto}=await import(process.env.PGCRYPTO_MODULE||'@electric-sql/pglite/contrib/pgcrypto');
const db=new PGlite({extensions:{pgcrypto}});
const token='a'.repeat(64);
const q=(s,values=[])=>db.query(s,values).then(r=>r.rows[0]);
try{
  for(const source of sql) await db.exec(source);
  await q("insert into songen3_online_ranking.writer_credential(key_hash) values(extensions.digest($1::text,'sha256'))",[token]);
  await db.exec('set role anon');
  await q("select set_config('request.headers',$1,false)",[JSON.stringify({'x-songen3-ranking-key':token})]);
  const old=(event)=>q('select public.submit_songen3_online_event($1::jsonb) as r',[JSON.stringify(event)]).then(v=>v.r);
  const next=(events)=>q('select public.submit_songen3_online_starts_batch_v1($1::jsonb) as r',[JSON.stringify(events)]).then(v=>v.r);
  const stat=()=>q('select * from public.songen3_online_stats_v1()').then(r=>[Number(r.total_play_count),Number(r.player_count)]);
  const game='songen_wo_kakeyouka3_online';
  const period=(d1,d2)=>q("select play_count from lab_ranking_private.game_plays_between(($1::date::timestamp at time zone 'Asia/Tokyo'),($2::date::timestamp at time zone 'Asia/Tokyo')) where game_slug=$3",[d1,d2,game]).then(r=>Number(r?.play_count??0));
  const mk=(end,seat,date)=>({matchId:'00000000-0000-4000-8000-'+String(end).padStart(12,'0'),seat,kind:'start',
    playerId:seat===0?'1'.repeat(64):null,displayName:seat===0?'Fixture':null,startedAt:Date.parse(date),outcome:null,finishReason:null,score:null});
  const p=mk(51,0,'2026-11-30T14:59:59.900Z'),g=mk(51,1,'2026-11-30T14:59:59.900Z');
  const result={...p,kind:'result',outcome:'win',finishReason:'heart',score:444};
  assert.deepEqual(await stat(),[0,0]);
  assert.deepEqual(await next([p,g]),{items:{1:'accepted',2:'accepted'}});
  assert.deepEqual(await stat(),[2,1]);
  assert.equal(await old(g),true); assert.equal(await old(p),true);
  assert.deepEqual(await next([g,p]),{items:{1:'accepted',2:'accepted'}});
  assert.deepEqual(await stat(),[2,1]);
  assert.equal(await old(result),true); assert.equal(await old(result),true);
  const score=await q("select display_name,best_score,match_count from public.songen3_online_board_v1('best',0,10)");
  assert.deepEqual([score.display_name,Number(score.best_score),Number(score.match_count)],['Fixture',444,1]);
  const p2=mk(52,0,'2026-11-30T15:00:00.100Z'),g2=mk(52,1,'2026-11-30T15:00:00.100Z');
  assert.equal(await old(p2),true);
  assert.deepEqual(await next([g2,p2]),{items:{1:'accepted',2:'accepted'}});
  assert.deepEqual(await stat(),[4,1]);
  const currentMonth=await q('select play_count from public.lab_monthly_game_plays_v1() where game_slug=$1',[game]);
  await db.exec('reset role'); // Historical range helper remains private; inspect it as the fixture owner.
  const rawRolling=await q("select count(*) as n from songen3_online_ranking.events where kind='start' and to_timestamp(started_at_ms/1000.0)>=((now() at time zone 'Asia/Tokyo') - interval '1 month') at time zone 'Asia/Tokyo' and to_timestamp(started_at_ms/1000.0)<now()");
  assert.equal(Number(currentMonth?.play_count??0),Number(rawRolling.n));
  const separate=[await period('2026-11-30','2026-12-01'),await period('2026-12-01','2026-12-02')];
  assert.deepEqual(separate,[2,2]);
  assert.equal(await period('2026-11-01','2026-12-01'),2);
  assert.equal(await period('2026-12-01','2027-01-01'),2);
  console.log(JSON.stringify({mixedBatchLegacyStarts:4,uniqueRankedNames:1,uniqueMatchResults:1,separate,rollingMonth:Number(currentMonth?.play_count??0),wrongRows:0}));
}finally{await db.close();}
