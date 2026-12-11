import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as sleep} from 'node:timers/promises';
const {default:EmbeddedPostgres}=await import(process.env.EMBEDDED_POSTGRES_MODULE ?? 'embedded-postgres');

const sqlRoot=new URL('../../sql/',import.meta.url);
const dir=await mkdtemp(join(tmpdir(),'lab-native-db-'));
const reservation=createServer();
await new Promise((ok,fail)=>reservation.once('error',fail).listen(0,'127.0.0.1',ok));
const {port}=reservation.address();
await new Promise(resolve=>reservation.close(resolve));
const logs=[];let started=false;
const pg=new EmbeddedPostgres({databaseDir:join(dir,'db'),port,user:'isolated',password:randomUUID(),
  persistent:true,autoRehydrateSymlinks:true,postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:msg=>{logs.push(msg);if(logs.length>8)logs.shift();}});
const clients=[];
const senders=[];
const samples=[];
const bytes=x=>Buffer.byteLength(JSON.stringify(x));
const p95=arr=>[...arr].sort((a,b)=>a-b)[Math.ceil(arr.length*.95)-1];
const stamp=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
const callOld='select public.lab_record_play_start_v1($1,$2) as value';
const callNew='select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as value';
try {
 await pg.initialise();
 try {await pg.start();started=true;} catch(error){throw new Error('Private local cluster failed to start: '+logs.join(''),{cause:error});}
 const open=async()=>{const c=pg.getPgClient('postgres','127.0.0.1');await c.connect();clients.push(c);return c;};
 const admin=await open();
 await admin.query(await readFile(new URL('./fixture.sql',import.meta.url),'utf8'));
 for(const f of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])
   await admin.query(await readFile(new URL(f,sqlRoot),'utf8'));
 const runs=[1,2,3];
 const modes=[...runs.flatMap(i=>['legacy_'+i,'batch__'+i]),'race','hot','cold','budget'];
 for(const m of modes) {
  await admin.query('insert into public.games values ($1,true)',[m]);
  await admin.query('select private.enable_lab_counted_starts_v1($1)',[m]);
  await admin.query('select private.set_lab_play_batch_v1($1,true)',[m]);
 }
 for(let i=0;i<16;i++){const c=await open();await c.query('set role anon');senders.push(c);}
 let timeout=0;
 const run=async(c,sql,args,body,stats)=>{
   const start=performance.now();stats.up+=bytes(body);stats.n++;
   try {
    const x=(await c.query(sql,args)).rows[0].value;stats.down+=bytes(x);
    return x;
   }catch(e){if(e.code==='55P03'||e.code==='57014')timeout++;throw e;}
   finally{stats.elapsed.push(performance.now()-start);}
 };
 const metrics=()=>({n:0,up:0,down:0,retry:0,elapsed:[]});
 const summary=x=>({n:x.n,bytes:x.up+x.down,retries:x.retry,
   p95Ms:+p95(x.elapsed).toFixed(3),totalMs:+x.elapsed.reduce((a,b)=>a+b,0).toFixed(3)});
 const count=async mode=>Number((await admin.query('select total_play_count from public.get_game_play_stats($1)',[mode])).rows[0].total_play_count);
 const day=stamp();
 for(const i of runs){
  const legacy='legacy_'+i,batch='batch__'+i,old=metrics(),next=metrics();
  const oldWave=()=>Promise.all(senders.map(async c=>{
    for(let j=0;j<5;j++){const id=randomUUID(),args=[id,legacy];assert.equal(await run(c,callOld,args,{p_play_id:id,p_game_slug:legacy},old),true);}
  }));
  const batchWave=()=>Promise.all(senders.map(async (c,k)=>{
    const id=randomUUID(),args=[id,batch,day,5],body={p_producer_id:id,p_game_slug:batch,p_play_day:day,p_total:5};
    for(let attempt=0;attempt<18;attempt++){
      const got=await run(c,callNew,args,body,next);
      if(got.status==='accepted'&&Number(got.accepted_total)===5)return;
      assert.equal(got.status,'retry');
      next.retry++;
      // Accelerated retries only in this isolated test; do not emulate product pacing.
      await sleep(9+((attempt*53+k*17)%41));
    }
    assert.fail('did not recover all starts');
  }));
  if(i%2===1){await oldWave();await batchWave();}else{await batchWave();await oldWave();}
  assert.deepEqual([await count(legacy),await count(batch)],[80,80]);
  samples.push({old:summary(old),batch:summary(next)});
 }
 // Two connections, one producer, out-of-order cumulative totals and replay.
 const pid=randomUUID(), query=(c,mode,total,id=pid)=>c.query(callNew,[id,mode,day,total]).then(r=>r.rows[0].value);
 await Promise.all([query(senders[0],'race',22),query(senders[1],'race',18)]);
 assert.equal((await query(senders[0],'race',22)).accepted_total,22);
 assert.equal((await query(senders[1],'race',18)).accepted_total,22);
 assert.equal(await count('race'),22);
 await admin.query('begin');
 try {
  await admin.query("select pg_advisory_xact_lock(hashtextextended('lab-play-batch-v1:hot',0))");
  const [h,c]=await Promise.all([query(senders[0],'hot',1),query(senders[1],'cold',1)]);
  assert.equal(h.status,'retry');assert.equal(c.status,'accepted');
 } finally {await admin.query('rollback');}
 assert.equal(await count('hot'),0);assert.equal(await count('cold'),1);
 assert.equal((await query(senders[0],'hot',1)).status,'accepted');
 assert.equal(await count('hot'),1);
 // Check the per-game per-minute budget and conservation after backoff.
 // Keep a real wall-clock boundary from splitting the intentionally short burst.
 const second=new Date().getUTCSeconds();
 if(second>=54)await sleep((61-second)*1000);
 const budgetIds=Array.from({length:6},()=>randomUUID());
 await Promise.all(budgetIds.map((id,i)=>query(senders[i],'budget',25,id)));
 for(let i=0;i<budgetIds.length;i++)await query(senders[i],'budget',25,budgetIds[i]);
 assert.equal(await count('budget'),120);
 const water=await admin.query("select producer_id, accepted_total from private.lab_play_batch_highwater_v1 where game_slug='budget'");
 const capped=new Map(water.rows.map(row=>[row.producer_id,Number(row.accepted_total)]));
 const pending=budgetIds.find(id=>(capped.get(id)??0)<25);
 assert.ok(pending);
 const pendingReply=await query(senders[0],'budget',25,pending);
 assert.equal(pendingReply.status,'retry');
 assert.equal(pendingReply.retry_after_seconds,60);
 // Advance only the disposable limiter state; keep accepted totals unchanged.
 await admin.query("update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())-interval '1 minute' where game_slug='budget'");
 for(let i=0;i<budgetIds.length;i++){
   assert.equal((await query(senders[i],'budget',25,budgetIds[i])).accepted_total,25);
 }
 assert.equal(await count('budget'),150);
 for(let i=0;i<budgetIds.length;i++)await query(senders[i],'budget',25,budgetIds[i]);
 assert.equal(await count('budget'),150);
 console.log(JSON.stringify({samples,timeout,expectedPerMode:80,concurrentConnections:16,staleAndReplayCount:22,otherGameWhileLocked:1,budgetFirstMinute:120,budgetAfterRetry:150,server:(await admin.query('show server_version')).rows[0].server_version},null,2));
} finally {
 await Promise.allSettled(clients.map(c=>c.end()));
 if(started)await pg.stop();
}
