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
const dbs=[], agents=[], metrics=new Map(), simulateLostAck=new Set();
let started=false,web;
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
const sqlRoot=new URL('../../sql/',import.meta.url);
const stat=(slug)=>metrics.get(slug);
const average=(items)=>items.reduce((a,b)=>a+b,0);
const percentile=(items)=>[...items].sort((a,b)=>a-b)[Math.ceil(items.length*.95)-1];
function makeBody(slug,batch,k,i,ids){
  return batch ? {p_producer_id:ids[k],p_game_slug:slug,p_play_day:today,p_total:5}
    : {p_play_id:ids[k*5+i],p_game_slug:slug};
}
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
      const faultKey=slug+':'+req.headers['x-fixture-client'];
      const accepted=batch ? answer.v?.status==='accepted' && answer.v.accepted_total===body.p_total : answer.v===true;
      const forget=accepted && !simulateLostAck.has(faultKey);
      if(forget) {simulateLostAck.add(faultKey);metric.lostAcks++;}
      const output=JSON.stringify(forget?{fixture:'accepted response lost'}:answer.v);
      res.writeHead(forget?503:200,{'content-type':'application/json','content-length':Buffer.byteLength(output)}).end(output);
    }catch(error){
      const output=JSON.stringify({fixtureError:error.code??error.message});
      res.writeHead(500,{'content-type':'application/json','content-length':Buffer.byteLength(output)}).end(output);
    }
  });
  await new Promise((resolve,reject)=>web.once('error',reject).listen(0,'127.0.0.1',resolve));
  const httpPort=web.address().port;
  for(let turn=1;turn<=3;turn++){
    for(const batch of turn%2?[false,true]:[true,false]){
      const slug=(batch?'bench_batch_':'bench_old_')+turn;
      await admin.query('insert into public.games values ($1,true)',[slug]);
      await admin.query('select private.enable_lab_counted_starts_v1($1)',[slug]);
      await admin.query('select private.set_lab_play_batch_v1($1,true)',[slug]);
      metrics.set(slug,{requests:0,lostAcks:0,admissionRetries:0,sentWire:0,receivedWire:0,sentBody:0,receivedBody:0,dbRoundtrips:[]});
      const ids=Array.from({length:batch?16:80},randomUUID);
      const path=batch?'/rpc/lab_record_play_start_batch_v1':'/rpc/lab_record_play_start_v1';
      await Promise.all(agents.map(async (agent,k)=>{
        for(let i=0;i<(batch?1:5);i++){
          const payload=makeBody(slug,batch,k,i,ids);
          let delivered=false;
          for(let attempt=0;attempt<20;attempt++){
            const result=await post(agent,path,payload,k,httpPort);
            assert.ok(result.status!==500,JSON.stringify(result.data));
            if(result.status===200 && (batch?result.data.status==='accepted'&&result.data.accepted_total===5:result.data===true)){
              delivered=true;break;
            }
            assert.ok(result.status===503||result.data.status==='retry',JSON.stringify(result.data));
            if(result.status===200)stat(slug).admissionRetries++;
            // Accelerated only for the isolated fixture; these are not client retry intervals.
            await new Promise(resolve=>setTimeout(resolve,7+(attempt*19+k*11)%33));
          }
          assert.ok(delivered,'all 80 synthetic starts must be acknowledged');
        }
      }));
      const val=stat(slug);
      assert.equal(val.lostAcks,16);
      assert.equal(val.requests,(batch?16:80)+val.lostAcks+val.admissionRetries);
      assert.ok(val.sentWire>val.sentBody && val.receivedWire>val.receivedBody,'measured bytes must include both HTTP headers');
      const {rows:[row]}=await admin.query('select total_play_count from public.get_game_play_stats($1)',[slug]);
      assert.equal(Number(row.total_play_count),80);
      const {dbRoundtrips,...m}=val;
      console.log(JSON.stringify({turn,batch,starts:80,...m,dbRoundtripP95Ms:+percentile(dbRoundtrips).toFixed(3),dbRoundtripSumMs:+average(dbRoundtrips).toFixed(3)}));
    }
  }
}finally{
  for(const a of agents)a.destroy();
  if(web?.listening)await new Promise(resolve=>web.close(resolve));
  await Promise.allSettled(dbs.map(c=>c.end()));
  if(started)await pg.stop();
}
