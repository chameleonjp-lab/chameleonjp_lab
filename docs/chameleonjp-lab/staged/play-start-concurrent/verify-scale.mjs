import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import http from 'node:http';
import {createServer} from 'node:net';

const {default:EmbeddedPostgres}=await import(process.env.EMBEDDED_POSTGRES_MODULE??'embedded-postgres');
const dir=await mkdtemp(join(tmpdir(),'lab-http-measurement-'));
const reserved=createServer();
await new Promise((resolve,reject)=>reserved.once('error',reject).listen(0,'127.0.0.1',resolve));
const dbPort=reserved.address().port;
await new Promise(resolve=>reserved.close(resolve));
const pg=new EmbeddedPostgres({databaseDir:join(dir,'db'),port:dbPort,user:'isolated',
  password:randomUUID(),persistent:true,autoRehydrateSymlinks:true,
  postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{}});
const dbs=[], agents=[], metrics=new Map();
let started=false,web;
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
const sqlRoot=new URL('../../sql/',import.meta.url);
const stat=(slug)=>metrics.get(slug);
const average=(items)=>items.reduce((a,b)=>a+b,0);
const percentile=(items)=>[...items].sort((a,b)=>a-b)[Math.ceil(items.length*.95)-1];
function post(agent,path,body,sender,httpPort){
  return new Promise((resolve,reject)=>{
    const bytes=Buffer.from(JSON.stringify(body));
    const req=http.request({host:'127.0.0.1',port:httpPort,agent,path,method:'POST',headers:{
      'content-type':'application/json','content-length':bytes.length,apikey:'fixture-not-production','x-fixture-client':sender,
    },timeout:5000},res=>{
      res.on('error',reject);
      const received=[];
      res.on('data',chunk=>received.push(chunk));
      res.on('end',()=>{
        try {
          const metric=stat(body.p_game_slug);
          metric.sentWire+=socket.bytesWritten-sentBefore;
          metric.receivedWire+=socket.bytesRead-readBefore;
          metric.sentBody+=bytes.length;
          metric.receivedBody+=received.reduce((sum,chunk)=>sum+chunk.length,0);
          metric.requests++;
          resolve({status:res.statusCode,data:JSON.parse(Buffer.concat(received).toString('utf8'))});
        } catch (error) {reject(error);}
      });
    });
    let socket,sentBefore,readBefore;
    req.on('socket',s=>{socket=s;sentBefore=s.bytesWritten;readBefore=s.bytesRead;});
    req.on('timeout',()=>req.destroy(new Error('loopback deadline')));
    req.on('error',reject);
    req.end(bytes);
  });
}
try{
  await pg.initialise();await pg.start();started=true;
  const open=async()=>{const client=pg.getPgClient('postgres','127.0.0.1');await client.connect();dbs.push(client);return client;};
  const admin=await open();
  await admin.query(await readFile(new URL('fixture.sql',import.meta.url),'utf8'));
  for(const file of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql']){
    await admin.query(await readFile(new URL(file,sqlRoot),'utf8'));
  }
  const clients=[];
  for(let k=0;k<16;k++){
    const conn=await open();await conn.query("set role anon; set statement_timeout='2s'");clients.push(conn);
    agents.push(new http.Agent({keepAlive:true,maxSockets:1}));
  }
  web=http.createServer(async (req,res)=>{
    try{
      const chunks=[];
      for await(const chunk of req)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const batch=req.url==='/rpc/lab_record_play_start_batch_v1';
      assert.ok(batch||req.url==='/rpc/lab_record_play_start_v1');
      const slug=body.p_game_slug;
      const client=clients[Number(req.headers['x-fixture-client'])];
      const metric=stat(slug);
      const startedAt=performance.now();
      const {rows:[answer]}=batch
        ? await client.query('select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as v',[body.p_producer_id,slug,body.p_play_day,body.p_total])
        : await client.query('select public.lab_record_play_start_v1($1,$2) as v',[body.p_play_id,slug]);
      metric.dbRoundtrips.push(performance.now()-startedAt);
      const output=JSON.stringify(answer.v);
      res.writeHead(200,{'content-type':'application/json','content-length':Buffer.byteLength(output)}).end(output);
    }catch(error){
      const output=JSON.stringify({fixtureError:error.code??error.message});
      res.writeHead(500,{'content-type':'application/json','content-length':Buffer.byteLength(output)}).end(output);
    }
  });
  await new Promise((resolve,reject)=>web.once('error',reject).listen(0,'127.0.0.1',resolve));
  const httpPort=web.address().port;
  assert.equal(Number((await admin.query('show server_version_num')).rows[0].server_version_num)/10000|0,17);
  const streamCount=5480, startCount=36384, windows=53*10;
  const streams=Array.from({length:streamCount},(_,i)=>({i,bucket:i%windows,
    count:6+(i<startCount-streamCount*6?1:0), producer:randomUUID()}));
  const expected=Array(windows).fill(0);
  for(const stream of streams)expected[stream.bucket]+=stream.count;
  assert.equal(average(expected),startCount);
  if(process.env.BATCH_FIRST!==undefined)assert.ok(['0','1'].includes(process.env.BATCH_FIRST));
  for(const batch of process.env.BATCH_FIRST==='1'?[true,false]:[false,true]){
    const prefix=batch?'scale_new_':'scale_old_';
    const names=expected.map((_,i)=>prefix+String(i).padStart(3,'0'));
    await admin.query('insert into public.games select unnest($1::text[]),true',[names]);
    for(const slug of names){
      assert.ok((await admin.query('select private.enable_lab_counted_starts_v1($1) ok',[slug])).rows[0].ok);
      assert.ok((await admin.query('select private.set_lab_play_batch_v1($1,true) ok',[slug])).rows[0].ok);
      metrics.set(slug,{requests:0,admissionRetries:0,sentWire:0,receivedWire:0,sentBody:0,receivedBody:0,dbRoundtrips:[]});
    }
    const path=batch?'/rpc/lab_record_play_start_batch_v1':'/rpc/lab_record_play_start_v1';
    const wall=performance.now();
    await Promise.all(agents.map(async (agent,k)=>{
      for(let j=k;j<streams.length;j+=agents.length){
        const stream=streams[j],slug=names[stream.bucket];
        for(let i=0;i<(batch?1:stream.count);i++){
          const payload=batch?{p_producer_id:stream.producer,p_game_slug:slug,p_play_day:today,p_total:stream.count}
            :{p_game_slug:slug,p_play_id:randomUUID()};
          let delivered=false;
          for(let attempt=0;attempt<20;attempt++){
            const result=await post(agent,path,payload,k,httpPort);
            assert.equal(result.status,200,JSON.stringify(result.data));
            if(batch?result.data.status==='accepted'&&result.data.accepted_total===stream.count:result.data===true){
              delivered=true;break;
            }
            assert.ok(batch&&result.data.status==='retry',JSON.stringify(result.data));
            stat(slug).admissionRetries++;
            await new Promise(resolve=>setTimeout(resolve,7+(attempt*19+k*11)%33));
          }
          assert.ok(delivered,'each synthetic receipt must be acknowledged');
        }
      }
    }));
    const elapsed=performance.now()-wall;
    const resulting=await admin.query(
      'select g.game_slug,s.total_play_count from public.games g cross join lateral public.get_game_play_stats(g.game_slug) s where g.game_slug = any($1::text[]) order by g.game_slug',[names]);
    assert.deepEqual(resulting.rows.map(row=>Number(row.total_play_count)),expected);
    const sum={requests:0,admissionRetries:0,sentWire:0,receivedWire:0,sentBody:0,receivedBody:0};
    const all=[];
    for(const slug of names){
      const m=stat(slug);
      for(const key in sum)sum[key]+=m[key];
      all.push(...m.dbRoundtrips);
    }
    assert.equal(sum.requests,(batch?streamCount:startCount)+sum.admissionRetries);
    assert.equal(all.length,sum.requests);
    assert.ok(sum.sentWire>sum.sentBody && sum.receivedWire>sum.receivedBody);
    console.log(JSON.stringify({batch,streams:streamCount,windows,starts:startCount,maxStartsPerWindow:Math.max(...expected),...sum,timeouts:0,
      wallMs:+elapsed.toFixed(3),dbRoundtripP95Ms:+percentile(all).toFixed(3),dbRoundtripSumMs:+average(all).toFixed(3)}));
  }
}finally{
  for(const a of agents)a.destroy();
  if(web?.listening)await new Promise(resolve=>web.close(resolve));
  await Promise.allSettled(dbs.map(c=>c.end()));
  if(started)await pg.stop();
}
