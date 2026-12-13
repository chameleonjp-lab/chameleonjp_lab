// Offline contract probe. Node 24+, local game checkout supplied as argv[2].
// Game galaxy_shark setup/pages-base 09ff327cc2f9e871124a427febd89ca682ac76f6 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// No checkout, server, credentials, deploy, production RPC or release flag change.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.env.START_COUNT_ENGINE??'chromium';
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');

const pins={
  "game/ranking-client.js": "4b7fe586bc64750b0783da54e7fcb90bf9438f4d6080fdce7c3ce69c9754b944",
  "game/ranking-manifest.json": "437b95e101d3fb5e5668c8106fda31e75cff3bd6b5f9b7d4b21190378eb2370d",
  "play-start-backup.mjs": "68da1e20c8876856b939cdb010b097002be8e647f634bd0e343516c4392f3ef5",
  "play-start-batch.mjs": "fb9cfe96b46fdad6306b242e5701f0a28442cde437065783c5e64b5edf76d4aa",
  "play-start.js": "09e071c3a4531414871286fc531e19e44263128d77d72ac1582c86e7a90f0eba",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "docs/chameleonjp-lab/sql/20260828015126_ranking_submission_contract_v1.sql": "47dd0a56623ff4c9a0168daa1385d166e9e6e8ea46ddcb00018c5813a099881b",
  "docs/chameleonjp-lab/sql/20260829065129_ranking_start_idempotency_v1.sql": "f3027af3dd6cb59bc7dcaa425c199724125b19befd49b7a945997946b8332f2c",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/galaxy-shark-lab-activate.sql": "9ca624ed12e96199323d38334972b544415ce42b3ca9f75f943989b5ef0fc91e",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095"
};
assert.ok(process.argv[2], 'supply the local Galaxy Shark root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}

const origin='https://galaxy.invalid',home=origin+'/galaxy_shark/',api=origin+'/isolated/rpc/';
const modules=new Map();
for(const file of ['game/ranking-client.js','play-start.js','play-start-batch.mjs','play-start-backup.mjs']){
 const src=files[file].replaceAll('https://chameleonjp-lab.github.io',origin)
   .replaceAll('https://chameleonjp.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api)
   .replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
 assert.doesNotMatch(src,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
 modules.set(file.startsWith('game/')?home+'ranking-client.js':origin+'/chameleonjp_lab/'+file,src);
}
const gameOff='const GALAXY_BATCH_CANDIDATE = false',labOff='const BATCH_MODES = Object.freeze({});';
assert.equal(files['game/ranking-client.js'].split(gameOff).length,2);
assert.equal(files['play-start.js'].split(labOff).length,2);
const manifest=JSON.parse(files['game/ranking-manifest.json']);
const legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',start='start_game_play_v1',
 finish='finish_game_play_v1',score='submit_score_idempotent_v1',stats='get_game_play_stats',slug='galaxy_shark';
const calls=new Map([
 [stats,'p_game_slug'], [legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_game_slug p_play_day p_total'],
 [start,'p_start_id p_display_name p_game_slug p_client_version'],
 [finish,'p_play_id p_display_name p_game_slug p_result_type p_reached_wave p_score p_client_version'],
 [score,'p_play_id p_submission_id p_display_name p_game_slug p_score p_client_version'],
]);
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
  return name===score||name===stats?rows:Object.values(rows[0])[0];
 });
}
let browser;
try{
  const sql=name=>files['docs/chameleonjp-lab/sql/'+name];
  // Reuse only the empty shared-ranking schema, not any Mojisu receiver.
  for(const f of ['lab-batch-foundation','mojisu-start-batch'])await db.exec(files['scripts/fixtures/'+f+'.sql']);
  const named=sql('20260828015126_ranking_submission_contract_v1.sql');
  const first=named.indexOf('create or replace function public.start_game_play_v1(');
  const finishAt=named.indexOf('create or replace function public.finish_game_play_v1(');
  const grantsAt=named.indexOf('revoke all on function public.start_game_play_v1(text, text, text)');
  const afterResult=named.indexOf('$function$;',named.indexOf('create or replace function public.submit_score_idempotent_v1('));
  assert(first>0&&finishAt>first&&afterResult>finishAt&&grantsAt>afterResult);
  // Run the exact table/index DDL and real finish/score functions, not simulations of those functions.
  await db.exec(named.slice(0,first));
  await db.exec(named.slice(finishAt,afterResult+'$function$;'.length));
  await db.exec(sql('20260829065129_ranking_start_idempotency_v1.sql'));
  await db.exec(named.split('\n').filter(x=>/^(revoke all|grant execute) on function public\.(finish_game_play_v1|submit_score_idempotent_v1)\(/.test(x)).join('\n'));
  for(const p of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
    '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])
    await db.exec(sql(p));
  const [entry]=manifest.ranking_entries;
  assert.equal(entry.game_slug,slug);
  await db.query(`insert into public.games(game_slug,is_active,display_order,game_url,submission_mode,top_ranking_type,
    score_order,score_min,score_max,score_scale,score_decimals) values ($1,false,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [slug,entry.display_order,manifest.canonical_url,manifest.submission_mode,entry.top_ranking_type,entry.score_order,
     entry.score_min,entry.score_max,entry.score_scale,entry.score_decimals]);
  await db.exec(sql('galaxy-shark-lab-activate.sql'));
  const day=await scalar("select (statement_timestamp() at time zone 'Asia/Tokyo')::date::text");
  const edge=Date.parse(day+'T00:00:00+09:00');
  const total=()=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const board=()=>rows('select display_name,best_score,play_count::int from public.game_scores where game_slug=$1 order by display_name',[slug]);
  assert.equal(await total(),0);

  browser=await (engine==='chromium'?chromium:webkit).launch();
  const expected=[];
  for(const staged of [false,true]){
   if(staged)assert.equal(await scalar("select private.set_lab_play_batch_v1('galaxy_shark',true)"),true);
   const ctx=await browser.newContext({serviceWorkers:'block'});
   const events=[],errors=[],of=name=>events.filter(e=>e.name===name);
   let optIn=staged;
   await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    try{
     if(req.method()==='GET'){
      if(url===home)return await route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><script src="ranking-client.js"></script>'});
      if(modules.has(url)){
       const src=modules.get(url);
       return await route.fulfill({contentType:'text/javascript',body:optIn?
        src.replace(gameOff,'const GALAXY_BATCH_CANDIDATE = true')
         .replace(labOff,'const BATCH_MODES = Object.freeze({galaxy_shark:["default"]});'):src});
      }
     }
     const name=url.slice(api.length);
     assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
     const body=req.postDataJSON(),reply=await receive(name,body);
     events.push({name,body,reply});
     // Only the wire response is changed, after the real SQL transaction commits.
     if(name===score&&of(score).length===1)return await route.abort();
     if(name===score&&of(score).length===2)
      return await route.fulfill({json:[{...reply[0],result_submission_id:body.p_play_id}]});
     if(name===batch&&of(batch).length===1)
      return await route.fulfill({status:503,headers:{'retry-after':'90'},body:'lost ACK'});
     return await route.fulfill({json:reply});
    }catch(e){errors.push(String(e));await route.abort().catch(()=>{});}
   });
   const page=await ctx.newPage();
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(t=>{
    window.at=Number(sessionStorage.getItem('clock')??t);
    Date.now=()=>window.at;Math.random=()=>0;
    window.allRows=(dbName,store,keys=false)=>new Promise((yes,no)=>{
     const q=indexedDB.open(dbName);
     q.onupgradeneeded=()=>q.transaction.abort();
     q.onerror=()=>no(q.error);
     q.onsuccess=()=>{
      const db=q.result,s=db.transaction(store).objectStore(store);
      const r=keys?s.getAllKeys():s.getAll();
      r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error);db.close();
     };
    });
    window.buckets=()=>allRows('chameleonjp-lab-play-start-batch-v2','buckets');
    window.journal=()=>allRows('chameleonjp-lab-play-start-fallback-v1','receipts');
   },edge);
   await page.goto(home);
   const display_name=staged?'Shark-B':'Shark-A';
   const before=Number(staged);
   assert.equal(await page.evaluate(()=>GalaxyRanking.playCount()),before);
   const {run,receipt,key}=await page.evaluate(name=>{
    const {id,version,createdAt,start}=GalaxyRanking.begin(name);
    window.run={id,version,createdAt,name,start};
    const key=Object.keys(localStorage).find(k=>k.startsWith('chameleonjp-lab:pre-client-start:'));
    return {run:{id,version,createdAt},receipt:JSON.parse(localStorage.getItem(key)),key};
   },display_name);
   assert.equal(run.version,manifest.client_version);
   assert.equal(key,'chameleonjp-lab:pre-client-start:'+(staged?'v2':'v1')+':galaxy_shark:'+receipt.id);
   assert.deepEqual(receipt,{id:receipt.id,slug,startedAt:edge,...staged?{mode:'default'}:{}});
   const proof=await page.evaluate(()=>run.start);
   assert.ok(proof);assert.equal(new Set([proof,run.id,receipt.id]).size,3);
   const resultKey='gs_ranking_result_v1:'+run.id;
   const read=()=>page.evaluate(k=>localStorage.getItem(k),resultKey);
   const send=()=>page.evaluate(async()=>{
    try{await submit();return 'sent'}catch(e){return e.message}
   });
   await page.evaluate(()=>{window.submit=GalaxyRanking.finish(run,'clear',5,1000)});
   const original=await read();
   assert.deepEqual(JSON.parse(original),{...run,name:display_name,type:'clear',phase:5,score:1000});
   assert.notEqual(await send(),'sent');
   assert.equal(await read(),original);
   assert.equal(await send(),'Score was not accepted');
   assert.equal(await read(),original);
   expected.push({display_name,best_score:1000,play_count:1});
   assert.deepEqual(await board(),expected);
   assert.equal(await total(),before,'the named ranking is not a counted start');
   await page.waitForFunction(k=>localStorage.getItem(k)===null,key);
   // Acknowledging the game means a fallback transaction, not final ownership.
   // Writable V1 promotes it into the retained primary; V2's early use marker
   // alone does not prove that the outbox append actually completed.
   const retained='chameleonjp-lab:play-start-retained:v2:'+receipt.id;
   await page.waitForFunction(async id=>!(await journal()).some(r=>r.id===id),receipt.id,{timeout:10000});
   if(staged){
    assert.equal(await page.evaluate(()=>localStorage.getItem('chameleonjp-lab:play-start-batch-used:v2')),'1');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),retained),null);
    assert.deepEqual(await page.evaluate(()=>allRows('chameleonjp-lab-play-start-batch-v2','starts',true)),[receipt.id]);
    const [pending]=await page.evaluate(()=>buckets());
    assert.deepEqual([pending.slug,pending.mode,pending.day,pending.total,pending.ack,pending.due],
      [slug,'default',day,1,0,edge+60000]);
   }else{
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),retained),
      JSON.stringify({id:receipt.id,slug,mode:'default',time:edge}));
   }
   assert.equal(of(batch).length+of(legacy).length,0);
   // Depart offline to exclude permitted close-time flush. Both clients reopen OFF.
   optIn=false;
   await page.evaluate(t=>{
    Object.defineProperty(navigator,'onLine',{value:false});
    sessionStorage.setItem('clock',String(t));
   },edge+60000);
   const countReply=page.waitForResponse(api+(staged?batch:legacy));
   await page.reload();
   await countReply;
   await page.waitForFunction(k=>localStorage.getItem(k)===null,resultKey);
   assert.deepEqual(of(start).map(e=>[e.body.p_start_id,e.reply.play_id]),[[run.id,proof],[run.id,proof]]);
   assert.deepEqual(of(finish).map(e=>e.reply.duplicate),[false,true,true]);
   assert.deepEqual(of(score).map(e=>e.reply[0].was_duplicate),[false,true,true]);
   for(const e of of(finish)){
    assert.deepEqual(e.body,{p_game_slug:slug,p_play_id:proof,p_display_name:display_name,p_client_version:run.version,
     p_score:1000,p_result_type:'clear',p_reached_wave:5});
   }
   for(const e of of(score)){
    assert.equal(e.body.p_submission_id,run.id);assert.equal(e.body.p_play_id,proof);
    assert.equal(e.reply[0].result_submission_id,run.id);assert.equal(e.reply[0].result_play_id,proof);
   }
   assert.equal(await total(),before+1);
   if(staged){
    await page.waitForFunction(async()=>(await buckets())[0]?.attempts===1);
    const [held]=await page.evaluate(()=>buckets());
    assert.equal(held.ack,0);assert.equal(held.due,edge+150000);
    await page.evaluate(t=>{window.at=t;dispatchEvent(new Event('online'))},held.due);
    await page.waitForFunction(async()=>(await buckets())[0]?.ack===1);
    const packet={p_producer_id:held.producer,p_game_slug:slug,p_play_day:day,p_total:1};
    assert.deepEqual(of(batch).map(e=>e.body),[packet,packet]);
    assert.equal(of(legacy).length,0);
   }else{
    await page.waitForFunction(k=>localStorage.getItem(k)===null,retained,{timeout:10000});
    assert.equal(await page.evaluate(async id=>(await journal()).some(r=>r.id===id),receipt.id),false);
    assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:receipt.id,p_game_slug:slug}]);
    assert.equal(of(batch).length,0);
   }
   assert.deepEqual(await board(),expected);
   assert.equal(await page.evaluate(()=>GalaxyRanking.playCount()),before+1);
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log(engine,'Galaxy: 2 independent counted starts, 2 named scores; lost and mismatched responses replayed');
}finally{await browser?.close();await db.close()}

