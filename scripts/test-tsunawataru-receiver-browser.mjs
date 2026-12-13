// Offline contract probe. Node 24+, local game checkout supplied as argv[2].
// Game 5c60f260594f3778cdc9a51d5658e2525d0b7556 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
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
  "game/src/guest-count-batch.ts": "c3458bd8864825a1869a324038e448eb9a8770be2ba8b9596eea0a5f68ec7b9a",
  "game/src/progress.ts": "1bc1728671a90704e28f823ca5912f5fbd0a511bc223292e41a9b9077a98b572",
  "game/src/ranking.ts": "119a4fb1abf1d407fb9daffb555f6056f74448702fa1d32ade9a530f392f273d",
  "scripts/fixtures/tsunawataru-start-batch.sql": "cd23918e6d6e1dbe51f2775a1b1d326f3487ffdf1e048fc24f09ca4092fdbf18",
  "docs/chameleonjp-lab/sql/lab-start-receipt-jst-v1.sql": "b70bf6673403097cade7faed43ee656d5268c1d4e37732e9ec82733aa5fb49f4",
  "docs/chameleonjp-lab/sql/tsunawataru-ranking-v1.sql": "bcb6f6606fae61484df1b277fa3ce4be97e28e47d8bbd551f540d295cb840e08",
  "docs/chameleonjp-lab/sql/tsunawataru-start-batch-v1-diagnostics.sql": "af53f7e58ea785c74966ddff78286e0c7cd2d32769403f549a736bfcd905d8d4",
  "docs/chameleonjp-lab/sql/tsunawataru-start-batch-v1.sql": "129241d2df5a493f0cc116591821e34d2868658377d49697a6f67e4cb1e30b12"
};
assert.ok(process.argv[2], 'supply the local Tsunawataru root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}
const app='https://tsunawataru.invalid', home=app+'/tsunawataru/', rpc=app+'/rest/v1/rpc/';
const flag='const guestBatchEnabled = false;';
const rank=files['game/src/ranking.ts']
 .replace(/^const api = .*;$/m,'const api = "'+rpc+'";')
 .replace(/^const key = .*;$/m,'const key = "local-only";');
const progress=files['game/src/progress.ts'].replace(/^export const gameURL = .*;$/m,'export const gameURL = "'+home+'";');
assert.equal(rank.split(flag).length,2);
const modules={
 [app+'/ranking']:stripTypeScriptTypes(rank),
 [app+'/candidate']:stripTypeScriptTypes(rank.replace(flag,'const guestBatchEnabled = true;')),
 [app+'/progress']:stripTypeScriptTypes(progress),
 [app+'/guest-count-batch']:stripTypeScriptTypes(files['game/src/guest-count-batch.ts']),
};
assert.ok(!Object.values(modules).some(x=>/supabase\.co|sb_publishable_/.test(x)));
const db=await PGlite.create();
const sql=name=>files['docs/chameleonjp-lab/sql/'+name+'.sql'];
const rows=async(q,v)=>(await db.query(q,v)).rows;
const scalar=async(q,v)=>Object.values((await rows(q,v))[0])[0];
const start='tsunawataru_start_v1',finish='tsunawataru_finish_v1',batch='tsunawataru_start_batch_v1';
const calls=new Map([
 [start,['p_play_id p_player_id p_name p_version','select public.tsunawataru_start_v1($1,$2,$3,$4)']],
 [finish,['p_play_id p_player_id p_distance_cm p_version','select public.tsunawataru_finish_v1($1,$2,$3,$4)']],
 [batch,['p_producer_id p_from p_play_ids p_play_days','select public.tsunawataru_start_batch_v1($1,$2,$3::uuid[],$4::date[])']],
]);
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
 await db.exec(files['scripts/fixtures/tsunawataru-start-batch.sql']);
 const v1=sql('tsunawataru-ranking-v1'),jst=sql('lab-start-receipt-jst-v1');
 const end=v1.indexOf('-- Keep the other game readers');
 const from=jst.indexOf('create table private.lab_start_receipt_jst_v1'),to=jst.indexOf('create or replace function lab_ranking_private.game_plays_between');
 assert.ok(end>0&&from>0&&to>from);
 await db.exec(v1.slice(0,end)+'commit;');
 await db.exec(jst.slice(from,to));
 await db.exec(sql('tsunawataru-start-batch-v1'));
 await db.exec(sql('tsunawataru-start-batch-v1-diagnostics'));
 const day=await scalar("select (statement_timestamp() at time zone 'Asia/Tokyo')::date::text");
 const midnight=Date.parse(day+'T00:00:00+09:00');
 const prior=new Date(midnight-86400000+9*3600000).toISOString().slice(0,10);
 const canary={p_producer_id:randomUUID(),p_from:1,p_play_ids:[randomUUID()],p_play_days:[day]};
 assert.equal((await receive(batch,canary)).status,'disabled');
 const count=()=>scalar("select count(*)::int from private.lab_counted_starts_v1 where game_slug='tsunawataru'");
 assert.equal(await count(),0);
 browser=await (engine==='chromium'?chromium:webkit).launch();
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const events=[],errors=[];
 let candidate=false;
 const drop=new Set([finish,batch]);
 await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected WebSocket');ws.close();});
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  try{
   if(method==='GET'&&url===home)return await route.fulfill({contentType:'text/html',body:
    `<link rel="icon" href="data:,"><script type="module">
      import {createRanking} from "/${candidate?'candidate':'ranking'}";
      window.log=[];window.rank=createRanking((...a)=>log.push(a));
    </script>`});
   if(method==='GET'&&Object.hasOwn(modules,url))return await route.fulfill({contentType:'text/javascript',body:modules[url]});
   const name=url.slice(rpc.length);
   assert.ok(method==='POST'&&url.startsWith(rpc)&&calls.has(name),'unexpected request: '+method+' '+url);
   const data=req.postDataJSON(),result=await receive(name,data);
   events.push({name,data,result});
   // The transaction is committed before transport loss, never before SQL.
   if(drop.delete(name))return await route.abort('failed');
   return await route.fulfill({json:result});
  }catch(e){errors.push(String(e));await route.abort('blockedbyclient').catch(()=>{});}
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(({t,url})=>{
  Date.now=()=>window.now??(Number(sessionStorage.getItem('clock'))||t);
  const send=window.fetch;
  window.fetch=function(input,...rest){
   if((input instanceof Request?input.url:String(input))===url){
    const stamps=JSON.parse(sessionStorage.getItem('batchDispatch')||'[]');
    sessionStorage.setItem('batchDispatch',JSON.stringify([...stamps,Date.now()]));
   }
   return send.call(this,input,...rest);
  };
  // Wait for a real claim transaction, not the test's readonly snapshot or a sleep.
  const transaction=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(...args){
   const tx=transaction.apply(this,args);
   if(this.name==='tsunawataru-guest-start-v2'&&tx.mode==='readwrite'){
    const at=Date.now();
    tx.addEventListener('complete',()=>{window.lastGuestTx=at;},{once:true});
   }
   return tx;
  };
 },{t:midnight-1,url:rpc+batch});
 const dispatches=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('batchDispatch')||'[]'));
 const open=async()=>{await page.goto(home);await page.waitForFunction(()=>window.rank!==undefined);};
 await open();
 const named=await page.evaluate(()=>rank.begin('Rope'));
 const prefix='tsunawataru.v1.queue.'+named.id;
 await page.waitForFunction(k=>!localStorage.getItem(k),prefix+'.start');
 assert.equal(await count(),1);
 await page.evaluate(p=>rank.finish(p,420),named);
 await page.waitForFunction(()=>log.some(x=>x[1]==='failed'));
 const score=()=>rows('select play_id,player_id,display_name,distance_cm,started_at::text,finished_at::text from private.tsunawataru_named_runs_v1');
 const before=await score();
 assert.equal(before.length,1);
 assert.deepEqual(before[0],{...before[0],play_id:named.id,player_id:named.player,display_name:'Rope',distance_cm:420});
 assert.ok(before[0].finished_at);
 await page.reload();await page.waitForFunction(()=>window.log?.some(x=>x[1]==='saved'));
 await page.waitForFunction(k=>!localStorage.getItem(k),prefix+'.result');
 assert.deepEqual(events.map(x=>x.name),[start,start,finish,start,finish]);
 assert.ok(events.every(x=>x.result===true));
 assert.deepEqual(events[0],events[1]);assert.deepEqual(events[1],events[3]);assert.deepEqual(events[2],events[4]);
 assert.deepEqual(await score(),before);assert.equal(await count(),1);
 // Only the disposable server and the in-memory browser module change.
 assert.equal(await scalar('select private.set_tsunawataru_batch_v1(true)'),true);
 await db.query('update private.tsunawataru_batch_policy_v1 set first_play_day=$1',[prior]);
 candidate=true;await open();
 const guests=await page.evaluate(t=>{
  const a=rank.begin('');window.now=t;return [a,rank.begin('')];
 },midnight);
 const ids=guests.map(x=>x.id);
 assert.equal(new Set([...ids,named.id]).size,3);
 const state=async()=>page.evaluate(()=>new Promise((ok,fail)=>{
  const req=indexedDB.open('tsunawataru-guest-start-v2');
  req.onupgradeneeded=()=>req.transaction.abort();
  req.onerror=()=>ok(null);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction(['state','receipts']);
   const a=tx.objectStore('state').get('current'),b=tx.objectStore('receipts').getAll();
   tx.oncomplete=()=>{db.close();ok({s:a.result,records:b.result});};tx.onabort=()=>fail(tx.error);
  };
 }));
 async function until(predicate){
  const limit=Date.now()+12000;
  do{
   assert.deepEqual(errors,[]);
   const v=await state();
   if(v?.s&&predicate(v.s))return v;
   await new Promise(r=>setTimeout(r,25));
  }while(Date.now()<limit);
  assert.fail('missing IDB transition: '+JSON.stringify(await state()));
 }
 const saved=await until(s=>s.last===2);
 assert.deepEqual(saved.records,ids.map((id,i)=>({seq:i+1,id,time:midnight-1+i,day:[prior,day][i]})));
 assert.equal(saved.s.ack,0);assert.equal(saved.s.due,midnight+59999);assert.equal(events.length,5);
 const wake=time=>page.evaluate(t=>{window.now=t;sessionStorage.setItem('clock',String(t));window.dispatchEvent(new Event('online'));},time);
 await wake(saved.s.due);
 const lost=await until(s=>s.failures===1&&!s.leaseUntil);
 assert.equal(lost.s.ack,0);assert.deepEqual(lost.records,saved.records);assert.ok(lost.s.due>saved.s.due);
 const slots=()=>rows('select producer_id,slot::int,play_id,play_day::text from private.tsunawataru_batch_slots_v1 order by slot');
 const expected=ids.map((id,i)=>({producer_id:saved.s.producer,slot:i+1,play_id:id,play_day:[prior,day][i]}));
 assert.deepEqual(await slots(),expected);assert.equal(await count(),3);
 // Reload the shipped OFF variant: queued V2 records must remain recoverable.
 candidate=false;await page.reload();await page.waitForFunction(()=>window.rank!==undefined);
 assert.deepEqual((await state()).records,saved.records);
 const due=Math.ceil(lost.s.due);
 await wake(due-1);
 await page.waitForFunction(t=>window.lastGuestTx===t,due-1);
 const early=await state();
 assert.deepEqual(early,lost);
 assert.deepEqual(await dispatches(),[saved.s.due]);
 await wake(due);
 const acked=await until(s=>s.ack===2&&!s.leaseUntil);
 assert.deepEqual(await dispatches(),[saved.s.due,due]);
 assert.equal(acked.s.last,2);assert.equal(acked.s.failures,0);
 assert.deepEqual(events.slice(5).map(e=>e.name),[batch,batch]);
 assert.deepEqual(events[5].data,events[6].data);
 assert.equal(events[5].result.accepted_through,2);assert.equal(events[6].result.accepted_through,2);
 assert.deepEqual(events[5].data,{p_producer_id:saved.s.producer,p_from:1,p_play_ids:ids,p_play_days:[prior,day]});
 assert.equal((await receive(batch,{...events[5].data,p_play_days:[day,day]})).reason,'slot_conflict');
 assert.deepEqual(await slots(),expected);
 assert.deepEqual(await rows('select play_id,play_day::text from private.lab_start_receipt_jst_v1 order by play_day'),ids.map((play_id,i)=>({play_id,play_day:[prior,day][i]})));
 assert.deepEqual(await score(),before);assert.equal(await count(),3);
 await ctx.close();assert.deepEqual(errors,[]);
 console.log('PASS: 1 named result + 2 guest starts; both lost ACKs replayed once; JST, IDs, slots and score preserved. Isolated module test only.');
}finally{await browser?.close();await db.close();}
