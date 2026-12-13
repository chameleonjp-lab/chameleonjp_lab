// Offline contract probe. Node 24+, local game checkout supplied as argv[2].
// Game mojisu_mahou main 8e7a9dd77affca8a98190a4558f3cee1bffb2de0 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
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
  "game/js/lab.js": "22cec93eb5832d8f73de3dc82a1d131bd5807ae31efd36270c46bbd21b80c990",
  "game/js/receipt-backup.js": "dcae98e3cf7894f523be088771c681b18ea5e944b723f0f6ee2db5e04b0e1c50",
  "game/js/receipt-batch.js": "426650c905d84b953539d2f1e7030f1d87d43c66e75daabc9efd387764e542d5",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "docs/chameleonjp-lab/sql/20260828015126_ranking_submission_contract_v1.sql": "47dd0a56623ff4c9a0168daa1385d166e9e6e8ea46ddcb00018c5813a099881b",
  "docs/chameleonjp-lab/sql/20260829065129_ranking_start_idempotency_v1.sql": "f3027af3dd6cb59bc7dcaa425c199724125b19befd49b7a945997946b8332f2c",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/chinchiro-start-batch-v1.sql": "8786864c6e9a49ebfed9f6be0414555ea5871b0299c728b731f2be970e9e7dfb",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095",
  "docs/chameleonjp-lab/sql/lab-start-receipt-jst-v1.sql": "b70bf6673403097cade7faed43ee656d5268c1d4e37732e9ec82733aa5fb49f4",
  "docs/chameleonjp-lab/sql/mojisu-mahou-lab-activate.sql": "2de40780ad903c73ce0bcc8f13e1038c0602c5074f54a07e8c10e79ccd2b1265",
  "docs/chameleonjp-lab/sql/mojisu-start-batch-v1.sql": "5dda4802356ac1e182c8771b07cf9236ab45abfe7aab29be7125c86204609c34"
};
assert.ok(process.argv[2], 'supply the local Mojisu root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}

const origin='https://mojisu.invalid',home=origin+'/mojisu_mahou/',api=origin+'/isolated/';
const flag='const enrollMojisuBatch = false;';
const source=files['game/js/lab.js'].replaceAll('https://chameleonjp-lab.github.io',origin)
 .replaceAll('https://chameleonjp.com',origin).replace(/^const host = .*,$/m,'const host = "'+api+'",')
 .replace(/^  apikey = .*;$/m,'  apikey = "isolated";');
assert.equal(source.split(flag).length,2);
const modules=new Map(['lab.js','receipt-backup.js','receipt-batch.js'].map(f=>[home+f,f==='lab.js'?source:files['game/js/'+f]]));
for(const text of modules.values())assert.doesNotMatch(text,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
const legacy='lab_record_play_start_v1',batch='mojisu_start_batch_v1',start='start_game_play_v1',
 finish='finish_game_play_v1',score='submit_score_idempotent_v1',slug='mojisu_mahou';
const calls=new Map([
 [legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_from p_play_ids p_play_days'],
 [start,'p_start_id p_display_name p_game_slug p_client_version'],
 [finish,'p_play_id p_display_name p_game_slug p_result_type p_reached_wave p_score p_client_version p_ranking_score'],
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
  return name===score?rows:Object.values(rows[0])[0];
 });
}
let browser;
try{
  const sql=name=>files['docs/chameleonjp-lab/sql/'+name];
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
    '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql','chinchiro-start-batch-v1.sql','lab-start-receipt-jst-v1.sql'])
    await db.exec(sql(p));
  await db.exec("insert into public.games(game_slug,is_active,display_order,game_url,submission_mode,top_ranking_type,score_order,score_min,score_max,score_scale,score_decimals) values ('mojisu_mahou',false,69,'https://chameleonjp-lab.github.io/mojisu_mahou/','shared','best','desc',0,16700,1,0),('unrelated',true,1,'https://localhost/unrelated/',null,null,'desc',0,100,1,0)");
  await db.exec(sql('mojisu-mahou-lab-activate.sql'));
  // Historical lookup periods must contain historical test launches.
  await db.exec("update private.lab_counted_start_modes_v1 set enabled_at=date '2025-01-01'");
  await db.exec(sql('mojisu-start-batch-v1.sql'));
  const day=await scalar("select (statement_timestamp() at time zone 'Asia/Tokyo')::date::text");
  const edge=Date.parse(day+'T00:00:00+09:00'),prior=new Date(edge-1).toISOString().slice(0,10);
  const total=()=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const board=()=>rows('select display_name,best_score,play_count::int from public.game_scores where game_slug=$1 order by display_name',[slug]);
  assert.equal(await total(),0);

  browser=await (engine==='chromium'?chromium:webkit).launch();
  const expected=[];
  for(const staged of [false,true]){
   if(staged){
    assert.equal(await scalar('select private.set_mojisu_batch_v1(true)'),true);
    await db.query('update private.mojisu_batch_policy_v1 set first_play_day=$1',[prior]);
   }
   const ctx=await browser.newContext({serviceWorkers:'block'});
   const events=[],errors=[],of=name=>events.filter(e=>e.name===name);
   let now=edge-2000,deny=true,optIn=staged;
   await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    try{
     if(req.method()==='GET'){
      if(url===home)return await route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><title>Offline</title>'});
      if(modules.has(url))return await route.fulfill({contentType:'text/javascript',body:optIn?
       modules.get(url).replace(flag,'const enrollMojisuBatch = true;'):modules.get(url)});
      if(url===api+'games?select=game_slug&is_active=eq.true&game_slug=eq.'+slug)
       return await route.fulfill({json:[{game_slug:slug}]});
     }
     const name=url.slice((api+'rpc/').length);
     assert.ok(req.method()==='POST'&&url===api+'rpc/'+name&&calls.has(name),'unexpected route '+url);
     const body=req.postDataJSON(),reply=await receive(name,body);
     events.push({name,body,reply});
     // Lose only the HTTP response; PostgreSQL has already committed.
     if((name===score||name===batch)&&of(name).length===1)return await route.abort();
     return await route.fulfill({json:reply});
    }catch(e){errors.push(String(e));await route.abort().catch(()=>{});}
   });
   const page=await ctx.newPage();
   page.on('pageerror',e=>errors.push(String(e)));
   const times=name=>page.evaluate(n=>JSON.parse(sessionStorage.getItem('dispatch')??'[]')
     .filter(e=>e.name===n).map(e=>e.at),name);
   async function open(){
    // A connected closing document is allowed to force its first batch early.
    // Simulate offline departure only; every new document reconnects online.
    if(page.url()===home)await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false}));
    await page.goto(home);
    // Import after pageshow so the adapter is connected explicitly, once.
    await page.evaluate(async({now,deny})=>{
     window.at=now;Date.now=()=>window.at;
     const fetchOriginal=window.fetch;
     window.fetch=function(...args){
      if(String(args[0]).includes('/isolated/rpc/')){
       const log=JSON.parse(sessionStorage.getItem('dispatch')??'[]');
       log.push({name:String(args[0]).split('/').at(-1),at:Date.now()});
       sessionStorage.setItem('dispatch',JSON.stringify(log));
      }
      return fetchOriginal.apply(this,args);
     };
     window.scans=[];
     for(const [method,store,mode] of [['getAll','events','readonly'],['get','meta','readwrite']]){
      const original=IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method]=function(...args){
       const tx=this.transaction;
       if(this.name===store&&tx.mode===mode)tx.addEventListener('complete',()=>scans.push(store));
       return original.apply(this,args);
      };
     }
     window.sent=[];addEventListener('mojisu-score-sent',e=>sent.push(e.detail));
     const set=Storage.prototype.setItem;
     Storage.prototype.setItem=function(k,v){
      if(!window.writable&&k.startsWith('mojisu-lab:'))throw Error('fixture quota');
      return set.call(this,k,v);
     };
     if(deny)Object.defineProperty(window,'indexedDB',{get(){throw Error('fixture denied')}});
     window.lab=await import('./lab.js');
     if(!deny){
      const {makeReceiptBackup}=await import('./receipt-backup.js');
      window.journal=makeReceiptBackup(indexedDB,(a,b)=>a===b);
      window.meta=()=>new Promise((resolve,reject)=>{
       const q=indexedDB.open('mojisu-counted-starts:v2',1);
       q.onerror=()=>reject(q.error);
       q.onsuccess=()=>{
        const db=q.result,r=db.transaction('meta').objectStore('meta').get('s');
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);db.close();
       };
      });
      await lab.connect();
     }
    },{now,deny});
   }
   await open();
   const guest=await page.evaluate(()=>lab.beginRun(''));
   const key='mojisu-lab:v1:start:'+guest.id;
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.equal(await page.evaluate(g=>lab.endRun(g,0,1,'retire'),guest),'local');
   now=edge+1000;
   const saved=await page.evaluate(({key,now})=>{
    window.at=now;window.writable=true;dispatchEvent(new PageTransitionEvent('pagehide'));
    return JSON.parse(localStorage.getItem(key));
   },{key,now});
   assert.deepEqual(saved,{kind:'start',...guest,batch:staged,startedAt:edge-2000});
   assert.deepEqual(events,[]);
   deny=false;await open();
   await page.waitForFunction(async k=>!localStorage.getItem(k)&&!(await journal.get(k)),key);
   const display_name=staged?'B':'A';
   const sessionReply=page.waitForResponse(api+'rpc/'+start);
   const run=await page.evaluate(n=>lab.beginRun(n),display_name);
   await sessionReply;
   await page.waitForFunction(async k=>!(await journal.get(k)),'mojisu-lab:v1:start:'+run.id);
   assert.notEqual(run.id,guest.id);
   // Real IndexedDB-only named run. The adapter itself sequences session and finish.
   assert.equal(await page.evaluate(r=>lab.endRun(r,1000,10,'clear'),run),'pending');
   const resultKey='mojisu-lab:v1:result:'+run.id;
   await page.waitForFunction(async k=>(await journal.get(k))?.failures===1,resultKey);
   const record=await page.evaluate(k=>journal.get(k),resultKey);
   assert.deepEqual(JSON.parse(record.job),{kind:'result',...run,score:1000,wave:10,outcome:'clear'});
   assert.equal(record.due,now+30000);
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   expected.push({display_name,best_score:1000,play_count:1});
   assert.deepEqual(await board(),expected);
   assert.equal(await total(),2,'stage-only named score must not increment the count');
   assert.deepEqual(of(legacy).map(x=>x.body.p_play_id),staged?[]:[guest.id,run.id]);
   assert.equal(of(batch).length,0);
   const firstScore=now;
   optIn=false;now=record.due-1;await open();
   await page.waitForFunction(()=>scans.includes('events')&&scans.includes('meta'));
   assert.deepEqual(await page.evaluate(k=>journal.get(k),resultKey),record);
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   assert.deepEqual(await times(start),[firstScore,firstScore]);
   for(const name of [finish,score])assert.deepEqual(await times(name),[firstScore]);
   assert.deepEqual(await times(batch),[]);
   now=record.due;await open();
   await page.waitForFunction(()=>sent.length>0);
   assert.deepEqual(await page.evaluate(()=>sent),[run.id]);
   assert.deepEqual(await page.evaluate(()=>journal.pending()),[]);
   assert.deepEqual(of(score).map(x=>x.reply[0].was_duplicate),[false,true]);
   assert.deepEqual(await times(start),[firstScore,firstScore,record.due]);
   for(const name of [finish,score])assert.deepEqual(await times(name),[firstScore,record.due]);
   const proof=of(start)[0].reply.play_id;
   assert.notEqual(proof,run.id);
   for(const e of of(start)){assert.equal(e.body.p_start_id,run.id);assert.equal(e.reply.play_id,proof)}
   assert.deepEqual(of(finish).map(e=>[e.body.p_play_id,e.reply.duplicate]),[[proof,false],[proof,true]]);
   for(const e of of(score)){assert.equal(e.body.p_play_id,proof);assert.equal(e.body.p_submission_id,run.submission)}
   if(staged){
    const initial=await page.evaluate(()=>meta());
    assert.equal(initial.due,saved.startedAt+60000);
    now=initial.due-1;await open();
    await page.waitForFunction(()=>scans.includes('meta'));
    assert.deepEqual(await page.evaluate(()=>meta()),initial);
    assert.deepEqual(await times(batch),[]);
    assert.equal(await total(),2);
    now=initial.due;await open();
    await page.waitForFunction(async()=>(await meta())?.failures===1);
    const held=await page.evaluate(()=>meta());
    assert.equal(held.ack,0);assert.ok(held.due>now);
    assert.equal(await total(),4);
    now=held.due-1;await open();
    await page.waitForFunction(()=>scans.includes('meta'));
    assert.deepEqual(await page.evaluate(()=>meta()),held);
    assert.deepEqual(await times(batch),[initial.due]);
    now=held.due;await open();
    await page.waitForFunction(async()=>(await meta())?.ack===2);
    assert.deepEqual(await times(batch),[initial.due,held.due]);
    const packet={p_producer_id:held.producer,p_from:1,p_play_ids:[guest.id,run.id],p_play_days:[prior,day]};
    assert.deepEqual(of(batch).map(x=>x.body),[packet,packet]);
    assert.equal(of(legacy).length,0);
    assert.deepEqual(await rows('select play_id,play_day::text from private.lab_start_receipt_jst_v1 order by play_day'),
      [{play_id:guest.id,play_day:prior},{play_id:run.id,play_day:day}]);
   }
   assert.deepEqual(await board(),expected);
   assert.deepEqual(of(legacy).map(x=>x.body.p_play_id),staged?[]:[guest.id,run.id]);
   assert.equal(await total(),staged?4:2);
   assert.deepEqual((await rows('select play_id from private.lab_counted_starts_v1 where play_id in ($1,$2)',[guest.id,run.id])).map(x=>x.play_id).sort(),[guest.id,run.id].sort());
   // A real limit: results, unlike starts, cannot be saved if BOTH stores stay denied.
   deny=true;await open();
   assert.equal(await page.evaluate(()=>lab.endRun(lab.beginRun('Denied'),1000,10,'clear')),'unavailable');
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log(engine,'Mojisu: 4 adapter starts, 2 named scores; both-store-denied result unavailable, not protected');
}finally{await browser?.close();await db.close()}

