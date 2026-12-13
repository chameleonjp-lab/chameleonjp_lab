// Node 24: node scripts/test-ironarabe-start-identity.mjs <original-game-root> <candidate-game-root>
// Candidate Ironarabe 3bf7d50c4cb0ef0d2ea5807980675975d97ff667
// Game claude/ironarabe-new-game-wlys30 88c68d110e2fed7bfbb67ff9263a4d68bb1bdf02
// Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c. No network, enrollment or browser.
// Counterexample: a named ranking receipt cannot identify which common start it covers.
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
const pins={
  "game/index.html": "f5069a3f762ec53e3311932ed04c7a2e0c6de311fa36de0ffaff9b267c3e53e3",
  "game/js/guest-plays.js": "97fd3530cc2b5fdd20bb5ab78775e455e3d12b3ebec2de2ceb0300412d6a7337",
  "game/js/score-queue.js": "53cc8ef9e1f2005e6bb277137e281f9f2c258dc95f41c263f20300806e0c06cb",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "scripts/fixtures/common-score-receipt.sql": "f0cfcde61998026bb5e304d8414b34b5165ac52f9189eed7db3663b4bbcf891c",
  "docs/chameleonjp-lab/sql/common-score-receipt-v1.sql": "c315fbeb7f10ade05737cdd69f0b9d90dd59c2bf8552f0992365e02d1cbcb949",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/ironarabe-guest-play-count.sql": "b1e4e8231407d7f1249f3bae9b3b824982f132dc0588f9bbc4c2fc1918190fef"
};
assert.ok(process.argv[2], 'supply the local Ironarabe root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const original=files['game/index.html'];
assert.ok(process.argv[3], 'supply the local Ironarabe candidate root');
const updated=await readFile(resolve(process.argv[3],'index.html'),'utf8');
assert.equal(createHash('sha256').update(updated).digest('hex'),'e83ce9b929413fda5a9e3da809a48bb54fb4974b9b26bee4ec688c136bcb436c');
function build(html){
const section=(a,b)=>{
  const i=html.indexOf(a),j=html.indexOf(b,i+1);
  assert.ok(i>=0&&j>i,a);
  return html.slice(i,j);
};
const one=name=>section('  function '+name+'(', '\n');
return [
  files['game/js/guest-plays.js'], files['game/js/score-queue.js'],
  section('  const GAME_SLUG=', '\n'),
  ...['preparePlay','currentClientVersion','replay','retire','elapsedMsToScore','isValidScore'].map(one),
  section('  let playCounter;', '  function loadPlayCounter('),
  section('  function armLabStorageRetry(', '  async function restorePendingPlayStarts('),
  section('  function beginPlaying(', '  function startCountdown('),
  section('  function submitScoreForCurrentPlay(', '  function setRankingState('),
  '({preparePlay,beginPlaying,replay,retire,submitScoreForCurrentPlay,IronarabeGuests,CommonScoreQueue})'
].join('\n');
}
let game=build(original);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const starts='chameleonjp-lab:play-start:v1:';
const clone=x=>JSON.parse(JSON.stringify(x));
function tab(time,ids,disk=new Map()){
  const frame=[],noop=()=>{},state={playId:0,rankingRequestId:0,phase:'home'};
  const storage={get length(){return disk.size;},key:i=>[...disk.keys()][i],
    getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)};
  // UI, clock, selection and storage are doubles. No import/fetch. Common records are observed BEFORE handoff.
  const ctx={state,location:{origin:'https://chameleonjp.com'},navigator:{onLine:false},localStorage:storage,
    crypto:{randomUUID:()=>ids.shift()},performance:{now:()=>0},Date:{now:()=>time},
    requestAnimationFrame:fn=>frame.push(fn),tick:noop,renderBoard:noop,setPhase:p=>state.phase=p,
    document:{getElementById:()=>({})},el:{retireBtn:{},board:{},operationDisplay:{},timeDisplay:{}},
    sound:{stop:noop},stopTimer:noop,clearPendingTimers:noop,hideCompletion:noop,initFixedSet:noop,
    chooseNextStage:()=>state.stage={id:'ocean-r0'},buildTiles:noop,shuffledBoard:()=>({}),
    formatNumber:noop,resetNameRecord:noop,updateRankingStatus:noop,isRankingConfigured:()=>true,
    clearReplayCachePreserveName:noop,returnHome:()=>state.phase='home',clearClearTimer:noop,clearSwapTimer:noop};
  const api=runInNewContext(game,ctx);
  const scores=[];
  ctx.guestCounter=api.IronarabeGuests.createGuestPlayCounter({storage,host:{navigator:ctx.navigator},
    send:async()=>{throw Error('offline');}});
  ctx.scoreQueue=api.CommonScoreQueue.createScoreQueue({gameSlug:'ironarabe',storage,
    send:async p=>{scores.push(clone(p));throw Error('offline');}});
  const journals=()=>[...disk].filter(([k])=>k.startsWith(starts)).map(([,v])=>JSON.parse(v));
  function begin(name){
    state.playerName=name;
    const before=journals(),play=api.preparePlay();
    api.beginPlaying(play-1);api.beginPlaying(play);
    assert.deepEqual(journals(),before);
    frame.shift()();
    assert.equal(frame.shift(),ctx.tick); // consume the scheduled timer tick, not a new play
    assert.equal(frame.length,0);
    assert.equal(state.phase,'playing');
    assert.equal(journals().length,before.length+1);
    return journals().at(-1);
  }
  return {ctx,api,begin,disk,journals,storage,scores};
}

const slug='ironarabe',legacy='lab_record_play_start_v1',guest='start_ironarabe_guest_play_v1',score='submit_score_once_shared_v1';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[guest,'p_start_id p_game_slug p_client_version'],
  [score,'p_submission_id p_display_name p_game_slug p_score p_client_version']]);
const db=await PGlite.create();
const rows=async(q,v)=>(await db.query(q,v)).rows;
const scalar=async(q,v)=>Object.values((await rows(q,v))[0])[0];
async function receive(name,body){
 const keys=calls.get(name).split(' ');
 assert.deepEqual(Object.keys(body).sort(),[...keys].sort());
 const args=keys.map((k,i)=>k+' => $'+(i+1)).join(',');
 return db.transaction(async tx=>{
  await tx.exec('set local role anon');
  const {rows}=await tx.query('select * from public.'+name+'('+args+')',keys.map(k=>body[k]));
  return name===score?rows:Object.values(rows[0])[0];
 });
}

try{
  const sql=name=>files['docs/chameleonjp-lab/sql/'+name];
  // Reuse only the empty shared-ranking schema, not any Mojisu receiver.
  for(const f of ['lab-batch-foundation','mojisu-start-batch'])await db.exec(files['scripts/fixtures/'+f+'.sql'].replace('drop table private.game_play_sessions;',''));
  const fixture=files['scripts/fixtures/common-score-receipt.sql'];
  const pos=fixture.indexOf('CREATE OR REPLACE FUNCTION public.submit_score_unverified');
  assert.ok(pos>0);
  await db.exec(fixture.slice(pos));
  // Install only the guest table, RPC and privileges. The current aggregate comes from counted-starts.
  const source=sql('ironarabe-guest-play-count.sql');
  const start=source.indexOf('CREATE TABLE private.ironarabe_guest_plays_v1'), end=source.indexOf('-- Check again immediately');
  assert.ok(start>0&&end>start);
  await db.exec('alter table private.game_play_sessions add start_id uuid; drop table private.ironarabe_guest_plays_v1;');
  await db.exec(source.slice(start,end));
  await db.exec(sql('common-score-receipt-v1.sql'));
  await db.exec(sql('lab-counted-starts-v1.sql'));
  const [{today,yesterday}]=await rows("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) a");
  const edge=Date.parse(today+'T00:00:00+09:00');
  await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','asc')",[slug]);

  // Separate lifecycle control. The real replay handler returns home; only the
  // next prepared board's frame appends another identity. UI effects are stubbed.
  const repeat=tab(edge,[id(10),id(11),id(12),id(13)]);
  repeat.begin('same');
  repeat.ctx.state.phase='result';
  repeat.api.replay();
  assert.equal(repeat.ctx.state.phase,'home');
  assert.equal(repeat.journals().length,1);
  repeat.begin('same');
  assert.deepEqual(repeat.journals().map(r=>r.id),[id(11),id(13)]);
  // Two independent users can start on opposite sides of midnight. Hold the UUID
  // draws fixed per observable role. In the second world the other player clears.
  // Same stage + score, both scores delivered later; network order is not proof.
  async function world(winner){
    const clients=[0,1].map(i=>tab(edge-1000+i*2000,[i===winner?id(5):id(6),id(i+1)]));
    const records=clients.map(c=>c.begin('same'));
    const loser=clients[1-winner],win=clients[winner];
    loser.api.retire();
    assert.equal(loser.ctx.state.phase,'home');
    assert.equal(loser.scores.length,0);
    for(let i=0;i<2;i++)win.api.submitScoreForCurrentPlay(win.ctx.state.playId,'same',20000);
    await win.ctx.scoreQueue.drain();
    assert.equal(win.scores.length,1);
    assert.equal(win.scores[0].p_submission_id,id(5));
    assert.equal(win.scores[0].p_score,2000);
    win.ctx.state.phase='result';
    const before=win.journals();
    win.api.replay(); // Home, not another playable start.
    assert.deepEqual(win.journals(),before);
    return {records,payload:win.scores[0],covered:records[winner].id,disk:win.disk};
  }
  const a=await world(0),b=await world(1);
  assert.deepEqual(a.records,b.records);
  assert.deepEqual(a.payload,b.payload);
  assert.notEqual(a.covered,b.covered);
  assert.deepEqual(a.records,[{id:id(1),slug,time:edge-1000},{id:id(2),slug,time:edge+1000}]);
  assert.ok(a.records.every(r=>r.id!==a.payload.p_submission_id));
  game=build(updated);
  const again=tab(edge,[id(10),id(11)]);
  again.begin('same');
  again.ctx.state.phase='result';again.api.replay();
  assert.equal(again.journals().length,1);
  again.begin('same');
  assert.deepEqual(again.journals().map(r=>r.id),[id(10),id(11)]);
  const c=await world(0),d=await world(1);
  assert.deepEqual(c.payload,a.payload);
  assert.deepEqual(d.payload,a.payload);
  assert.deepEqual(c.records,[{id:id(5),slug,time:edge-1000},{id:id(6),slug,time:edge+1000}]);
  assert.deepEqual(d.records,[{id:id(6),slug,time:edge-1000},{id:id(5),slug,time:edge+1000}]);
  assert.equal(c.covered,c.payload.p_submission_id);
  assert.equal(d.covered,d.payload.p_submission_id);
  const stats=()=>rows('select total_play_count::int, player_count::int from public.get_game_play_stats($1)',[slug]);
  for(const r of a.records)assert.equal(await receive(legacy,{p_play_id:r.id,p_game_slug:slug}),false);
  const reloaded=tab(edge+30000,[],c.disk);
  const run=(send)=>reloaded.api.CommonScoreQueue.createScoreQueue({gameSlug:slug,storage:reloaded.storage,send});
  const attempts=[];
  for(const lost of [true,false]){
    const q=run(async p=>{
      attempts.push(clone(p));
      const result=await receive(score,p);
      assert.equal(result[0].was_duplicate,!lost);
      if(lost)throw Error('lost committed receipt');
      return result;
    });
    await q.drain();
    assert.equal(q.get(id(5)).state,lost?'pending':'submitted');
  }
  assert.deepEqual(attempts,[a.payload,a.payload]);
  assert.deepEqual(await stats(),[{total_play_count:1,player_count:1}]);

  // Compare archived original journals with the actual stored named receipt. Read-only proof:
  // old split identity cannot become a join simply by restoring the old score.
  const linked=async records=>rows(`select j.id::text, (to_timestamp(j.time/1000) at time zone 'Asia/Tokyo')::date::text as day
    from jsonb_to_recordset($1::jsonb) j(id uuid,slug text,time bigint)
    join private.common_score_receipts_v1 r on r.submission_id=j.id and r.request_payload->>'game_slug'=j.slug
    where r.response_payload->>'accepted'='true'`,[JSON.stringify(records)]);
  assert.deepEqual(await linked(a.records),[]);
  assert.deepEqual(await linked(c.records),[{id:id(5),day:yesterday}]);
  assert.deepEqual(await linked(d.records),[{id:id(5),day:today}]);
  const oldRound=tab(edge+60000,[],a.disk);
  const oldOnly=oldRound.api.CommonScoreQueue.createScoreQueue({gameSlug:slug,storage:oldRound.storage,
    send:async p=>{assert.deepEqual(clone(p),a.payload);return receive(score,p);}});
  await oldOnly.drain();
  assert.equal(oldOnly.get(id(5)).state,'submitted');
  assert.deepEqual(oldRound.journals(),[a.records[0]]);
  assert.deepEqual(await stats(),[{total_play_count:1,player_count:1}]);
  // A fresh guest shares the start UUID, but only its common journal carries the day.
  // The dedicated request is sent after reopening; its SQL dates the receipt, not the start.
  const guestTab=tab(edge-500,[id(3)]);
  const journal=guestTab.begin('');
  assert.deepEqual(journal,{id:id(3),slug,time:edge-500});
  const storage=guestTab.storage,key='ironarabe.guestPlay.v1.'+journal.id;
  const old=storage.getItem(key),version='ironarabe-web-1.4.1-stagepack001-v2-ocean-r0';
  assert.deepEqual(JSON.parse(old),{startId:id(3),clientVersion:version});
  const guestSends=[],acks=[];
  for(const lost of [true,false]){
    const restored=tab(edge+40000,[],guestTab.disk);
    const counter=restored.api.IronarabeGuests.createGuestPlayCounter({storage:restored.storage,send:async p=>{
      guestSends.push(clone(p));
      const result=await receive(guest,p);
      acks.push(result);
      if(lost)throw Error('lost committed receipt');
      return result;
    }});
    await counter.retry();
    assert.equal(storage.getItem(key),lost?old:null);
  }
  assert.deepEqual(guestSends,[0,1].map(()=>({p_start_id:id(3),p_game_slug:slug,p_client_version:version})));
  assert.deepEqual(acks.map(r=>r.duplicate),[false,true]);
  assert.equal(acks[0].play_id,acks[1].play_id);
  assert.notEqual(acks[0].play_id,journal.id);
  assert.deepEqual(guestTab.journals(),[journal]);
  const accepted=await rows("select start_id::text,(started_at at time zone 'Asia/Tokyo')::date::text as day from private.ironarabe_guest_plays_v1");
  assert.deepEqual(accepted,[{start_id:journal.id,day:today}]);
  assert.equal(new Date(journal.time+9*3600000).toISOString().slice(0,10),yesterday);
  assert.deepEqual(await stats(),[{total_play_count:2,player_count:1}]);
  assert.equal(await scalar('select count(*)::int from private.lab_counted_start_modes_v1'),0);
  console.log('OFF: named clear + named retirement + guest = 3 playable starts; legacy total 2, players 1. Legacy join 0. Candidate exact UUID+slug join 1 in each world (opposite JST dates). Guest previous JST day accepted today. Both replays deduplicated.');
}finally{await db.close();}
