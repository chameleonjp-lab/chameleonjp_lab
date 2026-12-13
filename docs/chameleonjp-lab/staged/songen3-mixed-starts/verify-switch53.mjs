// Local only. Node 24, PGlite 0.5.11 with pgcrypto. Run next to verify-sequential.mjs.
// Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c; Songen3 af688f28088d46b32a579eb70108068c1a3b1a88.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readPinnedSources} from './pinned.mjs';
const [lab,game]=process.argv.slice(2);
const sql=await readPinnedSources(lab,game);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(sql[0]),'4dd207ead060a25f1027813e6d8f6de471b256a09f595c3b47373e0b6fd52e1f');
for(const [file,sha] of Object.entries({
  "game/protocol.js": "c9d37a655311037a1044ec5a6c8112f6819c1e80e59561ebf75b50874abb173f",
  "game/rules.js": "c12b4dc074769050a71f4c2f65d2ca3a1b3bc88524151e905c97537c7acc22bd",
  "worker/clock.js": "c4b965a79f5b31770bc766ebd9cd0ceaef822a43fe7537de740dbca26732887d",
  "worker/index.js": "e0d2027e0c7db69a346af4b7517ab0659ecef5f3aec5cf4aab824e6543a17a87",
  "worker/ranking.js": "598c066f8c480e49a3d3ba733e39fa93c0d281692b131811d2ea2856d0e4770b",
  "worker/room-directory.js": "40632665e031659e55ef8728f2c22e6b39c013b017e3dd56c32da6ba0da84d4c",
  "worker/room.js": "e5e34ff7a798abb6753fb6e2eefc3385beeb5b4e9d2d5098b643b326cbc149be",
  "package.json": "29329040551286c324a65554bad8a93c7b01ceac2e6fa7681b4bb15826cb1c7b"
})){
 assert.equal(hash(await readFile(resolve(game,file))),sha,'unreviewed game file '+file);
}
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const {pgcrypto}=await import(process.env.PGCRYPTO_MODULE || '@electric-sql/pglite/contrib/pgcrypto');
const db=new PGlite({extensions:{pgcrypto}});
const token='a'.repeat(64),origin='https://room.invalid';
const q=async(s,v=[])=>(await db.query(s,v)).rows;
const stat=async()=>{const [r]=await q('select * from public.songen3_online_stats_v1()');return [Number(r.total_play_count),Number(r.player_count)]};
const board=async()=> (await q("select display_name,best_score,match_count from public.songen3_online_board_v1('best',0,10) order by display_name"))
 .map(r=>[r.display_name,r.best_score,Number(r.match_count)]);
const real={now:Date.now,random:Math.random,fetch:globalThis.fetch};
const errors=[];
try{
 for(const src of sql)await db.exec(src);
 await q("insert into songen3_online_ranking.writer_credential(key_hash) values(extensions.digest($1::text,'sha256'))",[token]);
 await db.exec('set role anon');
 const events=[],expected=[],audit=[];
 let now=0;
 Math.random=()=>0;
 Date.now=()=>now;
 globalThis.fetch=async(url,init)=>{
  try{
   const batch=url.pathname==='/rest/v1/rpc/submit_songen3_online_starts_batch_v1';
   assert.equal(url.href,origin+'/rest/v1/rpc/'+(batch?'submit_songen3_online_starts_batch_v1':'submit_songen3_online_event'));
   assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');
   const key=init.headers['X-Songen3-Ranking-Key'];
   assert.equal(key,token);
   const body=JSON.parse(init.body);
   assert.deepEqual(Object.keys(body),[batch?'p_events':'p_event']);
   const payload=batch?body.p_events:body.p_event;
   events.push({now,body});
   if(events.length===1)return new Response(null,{status:429,headers:{'retry-after':'120'}});
   await q("select set_config('request.headers',$1,false)",[JSON.stringify({'x-songen3-ranking-key':key})]);
   const [r]=await q(batch?'select public.submit_songen3_online_starts_batch_v1($1::jsonb) as reply':
    'select public.submit_songen3_online_event($1::jsonb) as reply',[JSON.stringify(payload)]);
   assert.deepEqual(r.reply,batch?{items:{1:'accepted',2:'accepted'}}:true);
   // Lose the second response AFTER commit; no HTTP status can undo this write.
   if(events.length===2)return new Response(null,{status:503,headers:{'retry-after':new Date(now+120000).toUTCString()}});
   return Response.json(r.reply);
  }catch(e){errors.push(String(e));throw e}
 };
 const {MatchRoom}=await import(pathToFileURL(resolve(game,'worker/index.js')));
 for(const batch of [false,true]){
  events.length=0;
  const offset=Number(batch),t=Date.parse('2026-12-11T14:59:59Z')+offset*2000;
  now=t-3000;
  const env={RANKINGS_PUBLIC:'true',RANKING_SUPABASE_URL:origin,RANKING_PUBLISHABLE_KEY:'sb_publishable_fixture',
   RANKING_INGEST_KEY:token,...batch?{RANKING_START_BATCH:'true'}:{}};
  const id='00000000-0000-4000-8000-00000000001'+offset;
  const name=batch?'B':'A',pid=(batch?'2':'1').repeat(64);
  let data=new Map(),alarm=null,room;
  // Only the durable storage boundary is emulated. No hand-inserted records.
  async function boot(){
   data=structuredClone(data);
   let ready;
   const storage={
    get:async k=>structuredClone(data.get(k)),
    put:async(k,v)=>{for(const [key,value] of typeof k==='string'?[[k,v]]:Object.entries(k))data.set(key,structuredClone(value))},
    delete:async k=>data.delete(k),
    list:async({prefix,startAfter,limit=Infinity})=>structuredClone(new Map([...data].sort(([a],[b])=>a<b?-1:a>b?1:0)
     .filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).slice(0,limit))),
    getAlarm:async()=>alarm,setAlarm:async value=>{alarm=value},deleteAlarm:async()=>{alarm=null},
   };
   room=new MatchRoom({storage,getWebSockets:()=>[],abort:e=>assert.fail(e),blockConcurrencyWhile:f=>{ready=f()}},env);
   await ready;
  }
  const pending=()=>[...data].filter(([k])=>k.startsWith('ranking:')).map(([,e])=>e);
  const status=()=>data.get('room').history[id].result.rankingStatus;
  const wake=async at=>{now=at;await room.alarm();assert.deepEqual(errors,[])};
  await boot();
  const s=room.session;
  s.register('create','0038',{hash:'host',name,faceId:0,playerId:pid},now);
  s.register('join','0038',{hash:'guest',name:'',faceId:0,playerId:null},now);
  const host=s.connect('host',null,now),guest=s.connect('guest',null,now);
  s.setReady(0,host.generation,true,now);s.setReady(1,guest.generation,true,now);
  assert.equal(s.start(id,t-1),false);assert.deepEqual(s.events,[]);
  now=t;assert.ok(s.start(id,now));await room.commit();
  const starts=pending();
  assert.deepEqual(starts.map(e=>[e.matchId,e.seat,e.kind,e.startedAt,e.displayName,e.playerId]),
   [[id,0,'start',t,name,pid],[id,1,'start',t,null,null]]);
  s.disconnect(1,guest.generation,now);s.connect('guest',id,now);s.advancePresence(now);
  assert.equal(s.start(id,now),false);assert.deepEqual(s.events,[]);
  assert.ok(s.finishOnce(id,'timeout',['draw','draw'],now));await room.commit();
  const ranked=pending().find(e=>e.kind==='result');
  assert.equal(ranked.seat,0);assert.equal(pending().length,3);
  await boot();
  const first=t+(batch?60000:0);
  assert.equal(alarm,first);
  if(batch){await wake(first-1);assert.deepEqual(events,[])}
  await wake(first);
  assert.equal(events.length,1);assert.equal(status(),'pending');
  assert.deepEqual(await stat(),[offset*2,offset]);assert.deepEqual(await board(),expected);
  audit.push(...starts,ranked);
  for(const [index,due] of [first+120000,first+240000].entries()){
   // Recreate on a different transport during the 429, then flip back
   // after the receiver commits but the HTTP receipt is lost (503).
   const useBatch=index===0?!batch:batch;
   env.RANKING_START_BATCH=String(useBatch);
   for(const at of [due-60000,due-1]){
    now=at;await boot();await wake(at);
    assert.equal(events.length,index+1,`early send via ${useBatch?'batch':'legacy'} during ${index?'503':'429'} at ${at}`);
   }
   assert.equal(alarm,due);
   assert.deepEqual(pending(),[...starts,ranked]);
   assert.equal(status(),'pending');
   await wake(due);
   if(index===0){
    assert.equal(events.length,2);
    assert.deepEqual(await stat(),[offset*2+(useBatch?2:1),offset+1]);
    assert.deepEqual(await board(),expected);
   }
  }
  const startRequest=mode=>mode?{p_events:starts}:{p_event:starts[0]};
  assert.deepEqual(events.map(e=>e.body),[startRequest(batch),startRequest(!batch),startRequest(batch),...batch?[]:[{p_event:starts[1]}],{p_event:ranked}]);
  assert.deepEqual(events.slice(0,3).map(e=>e.now),[first,first+120000,first+240000]);
  assert.deepEqual(pending(),[]);
  // At +300s history expires. The durable outbox must still deliver the score.
  if(batch)assert.equal(data.get('room').history[id],undefined);
  else assert.equal(status(),'sent');
  assert.deepEqual(await stat(),[offset*2+2,offset+1]);
  expected.push([name,ranked.score,1]);assert.deepEqual(await board(),expected);
  const n=events.length;
  await boot();await wake(now+1);assert.equal(events.length,n);
 }
 await db.exec('reset role');
 const rows=await q('select match_id,seat,kind,player_id,display_name,started_at_ms,score,outcome,finish_reason from songen3_online_ranking.events order by match_id,kind desc,seat');
 assert.deepEqual(rows.map(r=>[r.match_id,r.seat,r.kind,r.player_id,r.display_name,Number(r.started_at_ms),r.score,r.outcome,r.finish_reason]),
  audit.map(e=>[e.matchId,e.seat,e.kind,e.playerId,e.displayName,e.startedAt,e.score,e.outcome,e.finishReason]));
 for(const day of ['2026-12-11','2026-12-12']){
  const [r]=await q("select play_count from lab_ranking_private.game_plays_between($1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo') where game_slug='songen_wo_kakeyouka3_online'",[day]);
  assert.equal(Number(r.play_count),2);
 }
 console.log('Songen3: recreated rooms, 429 and lost ACK, V1↔batch↔V1 and batch↔V1↔batch, 4 starts, 2 named results.');
}finally{Date.now=real.now;Math.random=real.random;globalThis.fetch=real.fetch;await db.close()}

