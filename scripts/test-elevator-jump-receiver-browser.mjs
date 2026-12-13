// Offline contract probe. Node 24+, local game checkout supplied as argv[2].
// Game elevator_jump docs/bootstrap 4fbc632005bc7ac48bd925a07ea973b8cb05a84d / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// No checkout, server, credentials, deploy, production RPC or release flag change.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.env.START_COUNT_ENGINE??'chromium';
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');

const pins={
  "game/src/integration/lab.ts": "b934fa71fad7d2c2eb5e791da20f3d07f64badc2e140ef7333d007bb3cbba92b",
  "game/src/integration/start-batch.mjs": "3f91af0040ef1e7c4d28e8cb851c2b48d2409606de53a015921bf4a513599ea2",
  "game/src/integration/receipt-backup.mjs": "cc68e564b204cab0913582111fc29f4b9940698ab4444b463421e55e653bd135",
  "game/src/game/run.ts": "b762a83c579c7fbf8b918ba49ab7e3bf9688aba1d7cc87fad7807b986ec5ecd3",
  "game/src/physics/calibration.ts": "32d34578e3253ad7e2d7283f0ef2c4c7be10b263fc1d329537c0de7fa8cd7fef",
  "game/ranking-manifest.json": "c7735f09ac794f5854bb608e11b72432f009ec20b0968d6a041efcde2300bebe",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/elevator-jump-start-batch.sql": "35563c434f190a4874944f08865bcd2587b1bbb40f1554cb2b74c47542c68f1d",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095",
  "docs/chameleonjp-lab/sql/chinchiro-start-batch-v1.sql": "8786864c6e9a49ebfed9f6be0414555ea5871b0299c728b731f2be970e9e7dfb",
  "docs/chameleonjp-lab/sql/lab-start-receipt-jst-v1.sql": "b70bf6673403097cade7faed43ee656d5268c1d4e37732e9ec82733aa5fb49f4",
  "docs/chameleonjp-lab/sql/elevator-jump-rankings-v1.sql": "727b0da16a711e87a09b674e7f996bd0cbd2290acc940c04e8d69d4490c927f1",
  "docs/chameleonjp-lab/sql/elevator-jump-start-batch-v1.sql": "82b895b634891551e13ebb1f0494df1c21877ba518bff44d597783436d5c3b6e"
};
assert.ok(process.argv[2], 'supply the local Elevator Jump root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}
const app='https://elevator-jump.invalid', home=app+'/elevator_jump/', rpc=app+'/rest/v1/rpc/';
const manifest=JSON.parse(files['game/ranking-manifest.json']);
manifest.canonical_url=home;
const normal='elevator_jump_normal_ej6_lift5',hard='elevator_jump_hard_ej6_lift5';
const start='lab_record_play_start_v1',finish='elevator_jump_finish_v1',batch='elevator_jump_start_batch_v1';
const version='ej-6/lift-5';
const run=files['game/src/game/run.ts'];
const bounds=run.slice(run.indexOf('export const RULESET'),run.indexOf('export const FAILURE_PENALTY'));
const physics=files['game/src/physics/calibration.ts'].match(/^export const physicsVersion = .*;$/m)[0];
assert.ok(bounds.includes('export const maxScore'));
const adapter=files['game/src/integration/lab.ts']
 .replace('import manifest from "../../ranking-manifest.json";','const manifest='+JSON.stringify(manifest)+';')
 .replace(/^const projectUrl = .*;$/m,'const projectUrl = "'+app+'";')
 .replaceAll('import.meta.env.VITE_LAB_PUBLISHABLE_KEY','"sb_publishable_LOCAL_ONLY"');
const flag='import.meta.env.VITE_ELEVATOR_START_BATCH';
assert.equal(adapter.split(flag).length,3);
const modules={
 '/integration/release':stripTypeScriptTypes(adapter.replaceAll(flag,'undefined')),
 '/integration/staged':stripTypeScriptTypes(adapter.replaceAll(flag,'"1"')),
 '/integration/receipt-backup.mjs':files['game/src/integration/receipt-backup.mjs'],
 '/integration/start-batch.mjs':files['game/src/integration/start-batch.mjs'],
 '/game/run':stripTypeScriptTypes(bounds+'\n'+physics.replace('physicsVersion','PHYSICS')),
};
assert.ok(!Object.values(modules).some(m=>/supabase\.co|import\.meta\.env/.test(m)));
const calls=new Map([
 [start,['p_play_id p_game_slug','select public.lab_record_play_start_v1($1,$2)']],
 [finish,['p_play_id p_display_name p_game_slug p_client_version p_score p_cleared_stages p_result_type','select public.elevator_jump_finish_v1($1,$2,$3,$4,$5,$6,$7)']],
 [batch,['p_producer_id p_from p_play_ids p_play_days p_game_slug p_client_version','select public.elevator_jump_start_batch_v1($1,$2,$3::uuid[],$4::date[],$5,$6)']],
]);
const db=await PGlite.create();
const rows=async(q,v)=>(await db.query(q,v)).rows;
const scalar=async(q,v)=>Object.values((await rows(q,v))[0])[0];
async function receive(name,body){
 const [fields,q]=calls.get(name),keys=fields.split(' ');
 assert.deepEqual(Object.keys(body).sort(),[...keys].sort());
 return db.transaction(async tx=>{
   await tx.exec('set local role anon');
   return Object.values((await tx.query(q,keys.map(k=>body[k]))).rows[0])[0];
 });
}
let browser;
try{
 for(const f of ['lab-batch-foundation','elevator-jump-start-batch'])
  await db.exec(files['scripts/fixtures/'+f+'.sql']);
 const migration=f=>db.exec(files['docs/chameleonjp-lab/sql/'+f+'.sql']);
 for(const m of ['lab-counted-starts-v1','20261128_lab_monthly_game_plays_v1','20261130_lab_play_summary_v1',
  'lab-play-start-batch-v1','chinchiro-start-batch-v1','lab-start-receipt-jst-v1','elevator-jump-rankings-v1'])await migration(m);
 await db.exec("update private.lab_counted_start_modes_v1 set enabled_at=date '2025-01-01'");
 await migration('elevator-jump-start-batch-v1');
 const day=await scalar("select (statement_timestamp() at time zone 'Asia/Tokyo')::date::text");
 const edge=Date.parse(day+'T00:00:00+09:00'),prior=new Date(edge-1).toISOString().slice(0,10);
 const canary={p_producer_id:randomUUID(),p_from:1,p_play_ids:[randomUUID()],p_play_days:[day],p_game_slug:normal,p_client_version:version};
 assert.equal((await receive(batch,canary)).status,'disabled');
 const totals=()=>Promise.all([normal,hard].map(slug=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug])));
 assert.deepEqual(await totals(),[0,0]);
 browser=await (engine==='chromium'?chromium:webkit).launch();
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const events=[],errors=[];
 let staged=false,blockNormal=true,blockHard=true,drop=true;
 await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close();});
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url();
  try{
   if(req.method()==='GET'&&url===home)return await route.fulfill({contentType:'text/html',body:
    `<link rel="icon" href="data:,"><script type="module">
    import * as lab from '/integration/${staged?'staged':'release'}';window.lab=lab;
    </script>`});
   if(req.method()==='GET'&&url.startsWith(app+'/')&&Object.hasOwn(modules,url.slice(app.length)))
    return await route.fulfill({contentType:'text/javascript',body:modules[url.slice(app.length)]});
   const name=url.slice(rpc.length);
   assert.ok(req.method()==='POST'&&url.startsWith(rpc)&&calls.has(name),'unexpected '+url);
   const data=req.postDataJSON(),slug=data.p_game_slug;
   assert.ok(slug===normal||slug===hard);
   events.push({name,data});
   if(name===start&&slug===normal&&blockNormal){
    blockNormal=false;
    return await route.fulfill({status:429,headers:{'retry-after':'90'},body:''});
   }
   if(name===batch&&slug===hard&&blockHard){
    blockHard=false;
    return await route.fulfill({status:503,headers:{'retry-after':new Date(edge+120000).toUTCString()},body:''});
   }
   const result=await receive(name,data);
   if(name===start)assert.equal(result,true);
   if(name===batch)assert.equal(result.accepted_through,2);
   if(name===finish)assert.deepEqual(result,{accepted:true,play_id:data.p_play_id});
   if(name===finish&&slug===hard&&drop){drop=false;return await route.abort('failed');}
   return await route.fulfill({json:result});
  }catch(e){errors.push(String(e));await route.abort('blockedbyclient').catch(()=>{});}
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{Date.now=()=>Number(sessionStorage.getItem('clock'));});
 const open=async()=>{await page.goto(home);await page.waitForFunction(()=>window.lab!==undefined);};
 const clock=t=>page.evaluate(t=>sessionStorage.setItem('clock',String(t)),t);
 // Only the integration boundary is exercised; no physics or production E2E.
 const make=(mode,name='')=>({id:randomUUID(),mode,name,endReason:null});
 const begin=r=>page.evaluate(async r=>(await lab.recordRunStart(r)).status,r);
 const end=(r,score)=>page.evaluate(async r=>(await lab.submitRunResult(r)).status,{...r,endReason:'retired',clears:1,score});
 const retry=async()=>{await page.evaluate(()=>lab.retryPending());assert.deepEqual(errors,[]);};
 const eventNames=()=>events.map(e=>e.name);
 await open();await clock(edge-120000);
 assert.equal(await begin(make('experiment')),'ineligible');
 const n0=make('normal'),h0=make('hard');
 assert.equal(await begin(n0),'pending_retry');
 assert.equal(await begin(h0),'accepted');
 assert.deepEqual(await totals(),[0,1]);
 const key='elevator-jump:lab:1:start-retry-until:normal';
 assert.equal(await page.evaluate(k=>Number(localStorage.getItem(k)),key),edge-30000);
 // Lose the primary wait marker only, not the pending run: IDB must protect it.
 await page.evaluate(k=>localStorage.removeItem(k),key);
 await open();await clock(edge-30001);await retry();
 assert.deepEqual(eventNames(),[start,start]);
 await clock(edge-30000);await retry();
 assert.deepEqual(eventNames(),[start,start,start]);assert.deepEqual(events[0],events[2]);
 assert.deepEqual(await totals(),[1,1]);
 assert.equal(await scalar('select private.set_elevator_jump_batch_v1(true)'),true);
 await db.query('update private.elevator_jump_batch_policy_v1 set first_play_day=$1',[prior]);
 staged=true;await open();await clock(edge-1);
 const n1=make('normal'),h1=make('hard'),n2=make('normal','Lift'),h2=make('hard','Lift');
 for(const r of [n1,h1])assert.equal(await begin(r),'pending_retry');
 await clock(edge);
 for(const r of [n2,h2])assert.equal(await begin(r),'pending_retry');
 assert.equal(events.length,3);
 assert.equal(await end(h2,600),'pending_retry');
 assert.equal(await end(n2,500),'accepted');
 assert.deepEqual(eventNames(),[start,start,start,batch,batch,finish]);
 assert.deepEqual(await totals(),[3,1]);
 const snapshot=mode=>page.evaluate(mode=>new Promise((resolve,reject)=>{
  const q=indexedDB.open('elevator-jump-start-receipts:v2:'+mode);
  q.onupgradeneeded=()=>q.transaction.abort();q.onerror=()=>reject(q.error);
  q.onsuccess=()=>{
   const db=q.result,tx=db.transaction(['meta','entries']);
   const s=tx.objectStore('meta').get('s'),e=tx.objectStore('entries').getAll();
   tx.oncomplete=()=>{db.close();resolve({s:s.result,e:e.result});};tx.onabort=()=>reject(tx.error);
  };
 }),mode);
 const hardWait=await snapshot('hard'),normalDone=await snapshot('normal');
 assert.equal(hardWait.s.due,edge+120000);assert.equal(hardWait.s.ack,0);assert.equal(normalDone.s.ack,2);
 assert.notEqual(hardWait.s.producer,normalDone.s.producer);
 for(const [i,slug,snap,a,b] of [[3,hard,hardWait,h1,h2],[4,normal,normalDone,n1,n2]]){
  assert.deepEqual(snap.e,[{seq:1,id:a.id,day:prior},{seq:2,id:b.id,day}]);
  assert.deepEqual(events[i].data,{p_game_slug:slug,p_client_version:version,p_producer_id:snap.s.producer,p_from:1,p_play_ids:[a.id,b.id],p_play_days:[prior,day]});
 }
 staged=false;await open();await clock(edge+119999);await retry();
 assert.deepEqual(await snapshot('hard'),hardWait);assert.equal(events.length,6);
 await clock(edge+120000);await retry();
 assert.deepEqual(events[6],events[3]);assert.equal(drop,false);
 assert.equal((await snapshot('hard')).s.ack,2);
 assert.deepEqual(await totals(),[3,3]);
 const board=()=>rows('select game_slug,display_name,first_score,best_score,play_count,updated_at::text from private.elevator_jump_bests_v1 order by game_slug');
 const first=await board();
 assert.deepEqual(first.map(x=>Object.values(x).slice(0,5)),[[hard,'Lift',600,600,1],[normal,'Lift',500,500,1]]);
 await open();await retry();await retry();
 assert.deepEqual(eventNames(),[start,start,start,batch,batch,finish,batch,finish,finish]);
 assert.deepEqual(events[7],events[8]);assert.deepEqual(await board(),first);
 assert.equal((await receive(finish,{...events[7].data,p_game_slug:normal})).accepted,false);
 await assert.rejects(receive(finish,{...events[7].data,p_score:500}),/play result already recorded/);
 assert.deepEqual(await board(),first);assert.deepEqual(await totals(),[3,3]);
 assert.equal(await scalar('select count(*)::int from private.elevator_jump_receipts_v1'),2);
 for(const [slug,snap] of [[hard,hardWait],[normal,normalDone]]){
  assert.deepEqual(await rows('select play_id as id,play_day::text as day,slot::int as seq from private.elevator_jump_batch_slots_v1 where game_slug=$1 and producer_id=$2 order by slot',[slug,snap.s.producer]),snap.e);
  assert.deepEqual(await rows('select play_id as id,play_day::text as day from private.lab_start_receipt_jst_v1 where game_slug=$1 order by play_day',[slug]),snap.e.map(({id,day})=>({id,day})));
 }
 await ctx.close();assert.deepEqual(errors,[]);
 console.log('PASS',engine,'isolated receiver: per-mode waits, flag rollback, JST, 3+3 starts, two named receipts');
}finally{await browser?.close();await db.close();}

