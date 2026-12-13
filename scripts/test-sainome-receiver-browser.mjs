// Node 24: node scripts/test-sainome-receiver-browser.mjs <local-sainome> chromium|webkit
// Sainome #104 746ae8a1b0d5f19ce4593cb08d86e4944b95be8a / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Direct adapter calls in lieu of starting a game. Release flag OFF. Local disposable DB only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
const pins={
  "game/js/player-name-unicode-15-1.js": "ae0bde56a1a53bea29bfc354e1bf675b18966773c2e82a1959f35a2cb779cc68",
  "game/js/start-receipt-outbox-v2.js": "19f212ecbf964fcd4f8ab9ea396f3cdbb5f9848333b29f8d09a7e5b953f818bc",
  "game/js/start-accounting-v2.js": "13c3d85aca5a1e265141ee794851b6caca250897987f9c7af05842b51748ebf3",
  "game/js/ranking-client.js": "31001189f2ff4bb41a52888033c3ea2280463af97aa6a405caf496cbf53ca66b",
  "game/js/rollout-recovery-decision.js": "3a31c527ff9a1d33c8346b513678984030f4197e208640b11cd1cb9be8fb0b62",
  "game/js/game-modes.js": "9b962f77ab94ae7fdb09585dff610ebdc78fe40db255d7eaab2350edc3729100",
  "game/js/player-profile.js": "1923b5109b6ff903f51b455fe7df08edd9adf3fc53f0d02b9d7529df7fb32a82",
  "game/js/receipt-owner-v2.js": "037c9256cb860a28becf4ba52c8e975b968ef85f64eaa947ef4739b165c52b9a",
  "scripts/test-sainome-start-finish-v2.mjs": "cb1535bb9e9e43a598222b439c2cf39bd4192df42d0b2a41d43c84e42707c3ee",
  "scripts/fixtures/legacy-sainome-functions-fixture.sql": "6bb83fcfcac3e7e8035df6629291c4d4892ae5b75214db8ca56aeb952e27fe05",
  "docs/chameleonjp-lab/sql/sainome-start-finish-v2.sql": "e9dc683b2f0b2c30e47826dad9e1191527304a0c69bfaa64ededdb19a1019ed4",
  "docs/chameleonjp-lab/sql/junglegym-start-batch-v1.sql": "629580e0d8df9890597eb5374533b825f697286d92afdda20969367e51a7f708",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095",
  "docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql": "6007b99617d8e460dcbbc69744093dc9ec53711a383530e33f94f1ff959bb545"
};
assert.ok(process.argv[2], 'supply the local Sainome root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}


const origin='https://sainome.invalid',home=origin+'/sainome/',api=origin+'/rest/v1/rpc/';
const modules=new Map([[home+'i18n.js','export const t=s=>s;']]); // untranslated validation errors only
for(const [path,raw] of Object.entries(files)){
  if(!path.startsWith('game/js/'))continue;
  // Restrict the endpoint validator to this exact fake origin, not a production-shaped host.
  const js=raw.replace(String.raw`!/^https:\/\/[^/]+\.supabase\.co\/?$/u.test(url)`,`url!=='${origin}'`);
  if(path.endsWith('ranking-client.js'))assert.notEqual(js,raw);
  modules.set(home+path.slice(8),js);
}
const start='sainome_start_batch_v2',finish='sainome_finish_receipt_v2',legacy='record_game_play';
const calls=new Map([[start,'p_producer_id p_from p_ids p_names p_days'],
  [finish,'p_producer_id p_play_id p_submission_id p_score'],
  [legacy,'p_display_name p_game_slug p_result_type p_client_version']]);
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
  return Object.values(rows[0])[0];
 });
}
let browser;
try{

  const schema=files['scripts/test-sainome-start-finish-v2.mjs'].split('const pg=`')[1].split('`;')[0];
  const sql=name=>files['docs/chameleonjp-lab/sql/'+name+'.sql'];
  await db.exec(schema);
  await db.exec(files['scripts/fixtures/legacy-sainome-functions-fixture.sql']);
  await db.exec(sql('sainome-start-finish-v2'));
  const policy=on=>scalar('select private.set_sainome_start_accepting_v2($1)',[on]);
  assert.equal(await policy(true),false);
  const j=sql('junglegym-start-batch-v1'),g=sql('lab-play-start-batch-v1');
  const sig='create or replace function lab_ranking_private.game_plays_between';
  await db.exec(j.slice(j.indexOf(sig),j.indexOf('notify pgrst')));
  await db.exec(g.slice(g.indexOf('create or replace function public.get_game_play_stats'),g.indexOf(sig)));
  await db.exec(sql('sainome-lab-date-reader-v2'));
  const [{today,yesterday}]=await rows("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) a");
  const edge=Date.parse(today+'T00:00:00+09:00');
  const range=async day=>scalar(`select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug='sainome_300_seconds'`,[day]);
  assert.equal(await policy(true),true);
  await db.query('update private.sainome_start_policy_v2 set first_play_day=$1::date-2',[today]);
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async route=>{
    try{
      const req=route.request(),url=req.url();
      if(req.method()==='GET'){
        if(url===home)return await route.fulfill({contentType:'text/html',body:'<!doctype html><title>isolated</title>'});
        if(modules.has(url))return await route.fulfill({contentType:'text/javascript',body:modules.get(url)});
      }
      const name=url.slice(api.length);
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});
      // Disconnect only after committed start and first committed finish.
      if((name===start||name===finish)&&of(name).length===1)
        return await route.fulfill({status:503,json:{message:'lost ACK'}});
      // Alter only the second finish on the wire, never its committed SQL reply.
      if(name===finish&&of(finish).length===2)
        return await route.fulfill({status:200,json:{...reply,accepted:false}});
      return await route.fulfill({json:reply});
    }catch(e){errors.push(String(e));await route.abort().catch(()=>{});}
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  const boot=async time=>page.evaluate(async t=>{
    const base=location.origin+'/sainome/';
    const {RankingClient}=await import(base+'ranking-client.js');
    const {createReceiptResultQueue,normalizeReceiptOwner}=await import(base+'receipt-owner-v2.js');
    const {createSainomeStartAccountingV2,START_RECEIPT_BATCH_V2}=await import(base+'start-accounting-v2.js');
    if(START_RECEIPT_BATCH_V2!==false)throw Error('expected default OFF');
    window.at=t;Math.random=()=>0.5;
    window.fired=[];window.warnings=[];
    window.ranking=new RankingClient({url:location.origin,publishableKey:'disposable-fixture-only',
      fetchImpl:(url,options)=>{fired.push([url.split('/').pop(),at]);return fetch(url,options)}});
    const now=()=>window.at,uuid=()=>crypto.randomUUID();
    window.owner=name=>normalizeReceiptOwner({kind:'receipt-v2',id:uuid(),startedAt:now(),
      displayName:name,submissionId:name===null?null:uuid()});
    window.adapter=createSainomeStartAccountingV2({indexedDB,keyRange:IDBKeyRange,storage:localStorage,now,uuid,
      rpc:(method,args)=>ranking.sendStartReceiptV2(method,args),report:e=>warnings.push(e.message)});
    window.queue=createReceiptResultQueue({storage:localStorage,now,finish:args=>adapter.finish(args),
      report:e=>warnings.push(e.status??e.message)});
    window.meta=()=>new Promise((yes,no)=>{
      const r=indexedDB.open('sainome-start-receipts:v2');
      r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>no(r.error);
      r.onsuccess=()=>{
        const db=r.result,q=db.transaction('meta').objectStore('meta').get('s');
        q.onsuccess=()=>yes(q.result);q.onerror=()=>no(q.error);db.close();
      };
    });
  },time);
  await page.goto(home);await boot(edge-1);
  const pair=await page.evaluate(async edge=>{
    await ranking.startPlay({displayName:'Same',modeId:'300-seconds'});
    const a=owner('Same');
    if(!await adapter.journal(a))throw Error('named start not retained');
    window.at=edge;
    const b=owner(null);
    if(!await adapter.journal(b))throw Error('guest start not retained');
    if(!queue.preserve(a,500)||!queue.preserve(b,0))throw Error('queue failure');
    window.at=edge+59998;
    await adapter.drain(false);
    return [a,b];
  },edge);
  const [{id:player,submissionId:submission},{id:guest}]=pair;
  assert.deepEqual(log.map(e=>e.name),[legacy]);
  const old=of(legacy)[0].reply;
  assert.deepEqual(await page.evaluate(()=>queue.counts()),{ready:1,terminal:0});
  const first=edge+59999,due=first+30000;
  await page.evaluate(async t=>{window.at=t;await adapter.drain(false)},first);
  const body=of(start)[0].body;
  const producer=body.p_producer_id;
  assert.deepEqual(body,{p_producer_id:producer,p_from:1,p_ids:[player,guest],p_names:['Same',null],p_days:[yesterday,today]});
  assert.equal(of(start)[0].reply.accepted_through,2);
  const m=await page.evaluate(()=>meta());
  assert.deepEqual([m.ack,m.last,m.due,m.failures],[0,2,due,1]);
  await page.reload();await boot(due-1);
  await page.evaluate(async()=>{await adapter.drain(true);await queue.drain()});
  assert.deepEqual(await page.evaluate(()=>fired),[]);
  assert.deepEqual(await page.evaluate(()=>queue.counts()),{ready:1,terminal:0});
  await page.evaluate(async t=>{window.at=t;await adapter.drain(false)},due);
  assert.deepEqual(await page.evaluate(()=>fired),[[start,due]]);
  assert.deepEqual(of(start)[1].body,body);
  assert.equal((await page.evaluate(()=>meta())).ack,2);
  // Only explicit named-result retry submits. Respect the in-tab pending queue's own hold.
  const finishAt=due-1+30000;
  await page.evaluate(async t=>{window.at=t;await queue.drain()},finishAt);
  const result=of(finish)[0].body;
  assert.deepEqual(result,{p_producer_id:producer,p_play_id:player,p_submission_id:submission,p_score:500});
  assert.equal(of(finish)[0].reply.accepted,true);
  assert.deepEqual(await page.evaluate(()=>warnings),[503]);
  assert.deepEqual(await page.evaluate(()=>queue.counts()),{ready:1,terminal:0});
  const stored=()=>page.evaluate(id=>localStorage.getItem('sainome-receipt-result-v2:'+id),player);
  const original=await stored();
  assert.deepEqual(JSON.parse(original),{owner:pair[0],score:500,terminal:false});
  const oneScore=async()=>assert.deepEqual(await rows('select score from public.score_runs'),[{score:500}]);
  await oneScore();
  const malformedAt=finishAt+30000,validAt=malformedAt+30000;
  await page.reload();await boot(malformedAt);
  const [wire]=await Promise.all([
    page.waitForResponse(api+finish),
    page.evaluate(async()=>{await adapter.drain(true);await queue.drain()})
  ]);
  assert.equal(wire.status(),200);
  assert.equal(of(finish)[0].reply.status,'accepted');
  assert.deepEqual(await wire.json(),{...of(finish)[0].reply,accepted:false});
  assert.deepEqual(of(finish)[1],of(finish)[0]);
  await oneScore();
  assert.equal(await stored(),original);
  assert.deepEqual(await page.evaluate(()=>queue.counts()),{ready:1,terminal:0});
  // In-tab result backoff starts afresh after reload. It is not an IDB deadline.
  const wake=t=>page.evaluate(async time=>{window.at=time;await queue.drain()},t);
  await wake(validAt-1);
  assert.deepEqual(await page.evaluate(()=>fired),[[finish,malformedAt]]);
  assert.equal(await stored(),original);
  await wake(validAt);
  await wake(validAt+30000);
  assert.deepEqual(await page.evaluate(()=>fired),[[finish,malformedAt],[finish,validAt]]);
  assert.deepEqual(of(finish)[2],of(finish)[0]);
  assert.equal(await stored(),null);
  assert.deepEqual(await page.evaluate(()=>queue.counts()),{ready:0,terminal:0});
  assert.deepEqual(log.map(e=>e.name),[legacy,start,start,finish,finish,finish]);
  await ctx.close();assert.deepEqual(errors,[]);
  assert.equal((await receive(finish,{...result,p_play_id:guest})).reason,'receipt_owner');
  assert.equal((await receive(finish,{...result,p_score:501})).reason,'result_conflict');
  assert.equal((await receive(start,{...body,p_days:[today,today]})).reason,'receipt_conflict');
  assert.deepEqual(await rows(`select play_id,play_day::text as day,result_submission_id,final_score
    from private.sainome_start_receipts_v2 order by play_day`),[
    {play_id:player,day:yesterday,result_submission_id:submission,final_score:500},
    {play_id:guest,day:today,result_submission_id:null,final_score:null},
  ]);
  assert.deepEqual(await rows('select play_id,ranking_score from public.game_play_events order by ranking_score nulls last'),
    [{play_id:player,ranking_score:500},{play_id:old.play_id,ranking_score:null}]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:500}]);
  assert.deepEqual(await rows('select play_count,best_score from public.game_scores'),[{play_count:2,best_score:500}]);
  assert.equal(await range(yesterday),1);
  assert.equal(await range(today),2);
  assert.deepEqual(await rows("select total_play_count::int as plays,player_count::int as players from public.get_game_play_stats('sainome_300_seconds')"),
    [{plays:3,players:1}]);
  assert.equal(await policy(false),true);
  console.log(engine+': Sainome isolated: legacy + mixed named/guest starts = 3; 1 score, 1 player; JST 1+2.');
}finally{await browser?.close();await db.close()}
