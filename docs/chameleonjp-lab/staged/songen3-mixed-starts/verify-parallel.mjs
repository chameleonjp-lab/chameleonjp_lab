import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {readPinnedSources} from './pinned.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
const sql=await readPinnedSources(...process.argv.slice(2,4));
const {default:EmbeddedPostgres}=await import(process.env.EMBEDDED_POSTGRES_MODULE||'embedded-postgres');
const pServer=createServer();
await new Promise((ok,fail)=>pServer.once('error',fail).listen(0,'127.0.0.1',ok));
const {port}=pServer.address();
await new Promise(resolve=>pServer.close(resolve));
const dir=await mkdtemp(join(tmpdir(),'songen3-native-test-'));
const postgres=new EmbeddedPostgres({databaseDir:join(dir,'db'),port,user:'isolated',password:randomUUID(),
  persistent:true,autoRehydrateSymlinks:true,postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{}});
const token='a'.repeat(64), clients=[];
const q=(c,s,v=[])=>c.query(s,v).then(r=>r.rows[0]);
const stats=c=>q(c,'select * from public.songen3_online_stats_v1()').then(r=>Number(r.total_play_count));
const legacy=(c,event)=>q(c,'select public.submit_songen3_online_event($1::jsonb) as r',[JSON.stringify(event)]).then(v=>v.r);
const batch=(c,events)=>q(c,'select public.submit_songen3_online_starts_batch_v1($1::jsonb) as r',[JSON.stringify(events)]).then(v=>v.r);
let online=false;
try{
  await postgres.initialise();await postgres.start();online=true;
  const open=async()=>{const c=postgres.getPgClient('postgres','127.0.0.1');await c.connect();clients.push(c);return c;};
  const admin=await open();
  for(const source of sql) await admin.query(source);
  await q(admin,"insert into songen3_online_ranking.writer_credential(key_hash) values(extensions.digest($1::text,'sha256'))",[token]);
  const [a,b,c]=await Promise.all(Array.from({length:3},open));
  for(const client of [a,b,c]) {
    await client.query("set role anon; set statement_timeout='2s'");
    await q(client,"select set_config('request.headers',$1,false)",[JSON.stringify({'x-songen3-ranking-key':token})]);
  }
  assert.equal(new Set(await Promise.all([a,b,c].map(z=>q(z,'select pg_backend_pid() as pid').then(x=>x.pid)))).size,3);
  const event=(seat=0,id=randomUUID())=>({kind:'start',matchId:id,seat,playerId:null,displayName:null,
    startedAt:Date.parse('2026-11-30T14:59:59.900Z'),outcome:null,finishReason:null,score:null});
  const lane=key=>q(admin,"select ((hashtext($1)::bigint+2147483648)%8)::int as lane",[key]).then(x=>x.lane);
  const hot=event(), l=await lane(hot.matchId);
  let cool;
  for(let n=0;n<100;n++){const next=event();if(await lane(next.matchId)!==l){cool=next;break;}}
  assert.ok(cool,'distinct lane fixture');
  await a.query('begin');
  assert.deepEqual(await batch(a,[hot]),{items:{1:'accepted'}});
  const begin=performance.now();
  const hotRetry=assert.rejects(batch(b,[hot]),{code:'PT429'});
  const coolAck=batch(c,[cool]);
  await hotRetry;
  const waitMS=performance.now()-begin;
  assert.deepEqual(await coolAck,{items:{1:'accepted'}});
  await a.query('commit');
  assert.deepEqual(await batch(b,[hot]),{items:{1:'accepted'}});
  assert.equal(await stats(b),2);
  const l0=event(),l1=event(1,l0.matchId);
  await a.query('begin');
  assert.equal(await legacy(a,l0),true);
  const contentionAt=performance.now();
  assert.deepEqual(await batch(b,[l0,l1]),{items:{1:'retry',2:'accepted'}});
  const partialMs=performance.now()-contentionAt;
  assert.equal(await stats(c),3);
  await a.query('commit');
  assert.deepEqual(await batch(b,[l0]),{items:{1:'accepted'}});
  assert.equal(await legacy(c,l1),true);
  assert.equal(await stats(b),4);
  console.log(JSON.stringify({connections:3,occupiedLaneDeclined:true,otherLaneAccepted:true,partialRetryKeptOtherSeat:true,finalStarts:4,
   occupiedLaneRoundtripMs:+waitMS.toFixed(2),legacySeatPartialRoundtripMs:+partialMs.toFixed(2)}));
}finally{
  await Promise.allSettled(clients.map(c=>c.end()));
  if(online) await postgres.stop();
}
