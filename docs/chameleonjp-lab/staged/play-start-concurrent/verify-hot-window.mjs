import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as sleep} from 'node:timers/promises';

// Pin only the exact SQL and fixture used for this historical comparison.
const pinned={
  'fixture.sql':'5418b087eff5fa59404dc84ebcb3595a11a26399',
  '../../sql/lab-counted-starts-v1.sql':'fe85d382d7966a848dfd9dfa3b53445f1d87c7f2',
  '../../sql/20261128_lab_monthly_game_plays_v1.sql':'30fa5e6411e8e71c6b71be2d46d0cde249f26b52',
  '../../sql/20261130_lab_play_summary_v1.sql':'755db9b6a46ef605f496c1f012c26dd0a685e0a6',
  '../../sql/lab-play-start-batch-v1.sql':'f00dc3739314720fd798890154aa315ec813fdf9',
};
for(const [path,sha] of Object.entries(pinned)){
  const bytes=await readFile(new URL(path,import.meta.url));
  const digest=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(digest,sha,'benchmark fixture changed: '+path);
}
const args=process.argv.slice(2);
assert.ok(!args.length||(args.length===1&&args[0]==='--compare-locks'),'unknown verification option');
const {default:EmbeddedPostgres}=await import(process.env.EMBEDDED_POSTGRES_MODULE??'embedded-postgres');
const dir=await mkdtemp(join(tmpdir(),'lab-hot-window-'));
const reserved=createServer();
await new Promise((resolve,reject)=>reserved.once('error',reject).listen(0,'127.0.0.1',resolve));
const port=reserved.address().port;
await new Promise(resolve=>reserved.close(resolve));
const pg=new EmbeddedPostgres({databaseDir:join(dir,'db'),port,user:'isolated',password:randomUUID(),
  persistent:true,autoRehydrateSymlinks:true,postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{}});
const clients=[];
let started=false;
const modes=['hot_fixture','cold_fixture'];
try{
  await pg.initialise();await pg.start();started=true;
  const open=async()=>{const c=pg.getPgClient('postgres','127.0.0.1');await c.connect();clients.push(c);return c;};
  const admin=await open();
  assert.match((await admin.query('show server_version')).rows[0].server_version,/^17\./);
  await admin.query(await readFile(new URL('fixture.sql',import.meta.url),'utf8'));
  for(const f of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql']) {
    await admin.query(await readFile(new URL('../../sql/'+f,import.meta.url),'utf8'));
  }
  for(const slug of modes){
    await admin.query('insert into public.games values ($1,true)',[slug]);
    assert.equal((await admin.query('select private.enable_lab_counted_starts_v1($1) ok',[slug])).rows[0].ok,true);
    assert.equal((await admin.query('select private.set_lab_play_batch_v1($1,true) ok',[slug])).rows[0].ok,true);
  }
  const hot=await open(),cold=await open();
  for(const c of [hot,cold])await c.query("set role anon; set statement_timeout='2s'");
  const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
  const query=async(c,id,slug,total)=>(await c.query('select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as result',[id,slug,day,total])).rows[0].result;
  const total=async slug=>Number((await admin.query('select total_play_count from public.get_game_play_stats($1)',[slug])).rows[0].total_play_count);
  if(args.length){
    const oldId=randomUUID(),newId=randomUUID(),otherId=randomUUID();
    await hot.query("set statement_timeout='250ms'");
    const oldStart=()=>hot.query('select public.lab_record_play_start_v1($1,$2) as result',[oldId,modes[0]]);
    let oldElapsed,newElapsed;
    await admin.query('begin');
    try{
      await admin.query('select game_slug from private.lab_counted_start_modes_v1 where game_slug=$1 for update',[modes[0]]);
      await admin.query("select pg_advisory_xact_lock(hashtextextended('lab-play-batch-v1:hot_fixture',0))");
      const oldAt=performance.now();
      await assert.rejects(oldStart,err=>err.code==='57014');
      oldElapsed=performance.now()-oldAt;
      const newAt=performance.now();
      const [newReply, otherReply]=await Promise.all([query(hot,newId,modes[0],1),query(cold,otherId,modes[1],1)]);
      newElapsed=performance.now()-newAt;
      assert.equal(newReply.status,'retry');
      assert.equal(newReply.retry_after_seconds,2);
      assert.equal(otherReply.status,'accepted');assert.equal(otherReply.accepted_total,1);
    }finally{await admin.query('rollback');}
    assert.equal(await total(modes[0]),0);assert.equal(await total(modes[1]),1);
    assert.equal((await oldStart()).rows[0].result,true);assert.equal((await oldStart()).rows[0].result,true);
    assert.equal((await query(hot,newId,modes[0],1)).accepted_total,1);
    assert.equal((await query(hot,newId,modes[0],1)).accepted_total,1);
    assert.equal(await total(modes[0]),2);
    console.log(JSON.stringify({fixture:'held-lock',oldDeadlineMs:250,oldTimeoutSqlstate:'57014',
      oldRoundtripMs:+oldElapsed.toFixed(3),newAndIndependentRoundtripMs:+newElapsed.toFixed(3),
      newRetryAfterSeconds:2,unrelatedWhileLocked:1,afterReplayHotTotal:2}));
  }else{
    const producers=Array.from({length:10},(_,i)=>({id:randomUUID(),sent:i<5?28:27,ack:0}));
    const coldId=randomUUID();
    const records=[];
    let retries=0,partials=0;
    const wake=60_075; // honor the RPC budget's 60-second retry hint against real wall time
    for(let step=0;step<3;step++){
      if(step){const waiting=performance.now();await sleep(wake);assert.ok(performance.now()-waiting>=60_000);}
      // Avoid starting a verification wave just before a wall-clock minute changes.
      const left=60_000-(Date.now()%60_000);
      if(left<4500) await sleep(left+175);
      for(const row of producers){
        if(row.ack===row.sent)continue;
        const answer=await query(hot,row.id,modes[0],row.sent);
        if(answer.status==='retry'){
          assert.equal(answer.retry_after_seconds,60);
          assert.equal(Number(answer.accepted_total),row.ack);
          retries++;
          continue;
        }
        assert.equal(answer.status,'accepted');
        assert.ok(answer.accepted_total>row.ack && answer.accepted_total<=row.sent);
        row.ack=answer.accepted_total;
        if(row.ack<row.sent){
          assert.equal(answer.retry_after_seconds,60);
          partials++;
        }
      }
      const expected=[120,240,275][step];
      assert.equal(await total(modes[0]),expected);
      assert.equal(producers.reduce((sum,row)=>sum+row.ack,0),expected);
      // Pretend the sender did not receive its previous response. Replaying an
      // equal or older total must not add to the public count even under load.
      const prior=producers[0];
      for(const n of [prior.ack,prior.ack-1]){
        const r=await query(hot,prior.id,modes[0],n);
        assert.equal(r.status,'accepted');assert.equal(r.accepted_total,prior.ack);
      }
      assert.equal(await total(modes[0]),expected);
      let coldElapsed;
      await admin.query('begin');
      try{
        await admin.query("select pg_advisory_xact_lock(hashtextextended('lab-play-batch-v1:hot_fixture',0))");
        const future=step<2?producers.find(row=>row.sent>row.ack):null;
        const coldTime=performance.now();
        const colder=query(cold,coldId,modes[1],step+1).then(a=>{coldElapsed=performance.now()-coldTime;return a;});
        if(future){
          const r=await query(hot,future.id,modes[0],future.sent);
          assert.equal(r.status,'retry');assert.equal(r.retry_after_seconds,2);
        }
        const c=await colder;assert.equal(c.status,'accepted');assert.equal(c.accepted_total,step+1);
      }finally{await admin.query('rollback');}
      const coldTotal=await total(modes[1]);
      assert.equal(coldTotal,step+1);assert.equal(await total(modes[0]),expected);
      records.push({window:step+1,requested:275,credited:expected,stillQueued:275-expected,
        unrelatedTotal:coldTotal,coldRoundtripMs:+coldElapsed.toFixed(3)});
      console.log(JSON.stringify(records.at(-1)));
    }
    assert.ok(retries>0&&partials>0);
    const {rows:[row]}=await admin.query("select play_day::text as day,play_count from private.lab_play_batch_days_v1 where game_slug='hot_fixture'");
    assert.equal(row.day,day);assert.equal(Number(row.play_count),275);
    console.log(JSON.stringify({retries,partials,lostOrOldAckReplays:6,realWaitMsAtLeast:120000,acknowledged:275}));
  }
}finally{
  await Promise.allSettled(clients.map(c=>c.end()));
  if(started)await pg.stop();
}
