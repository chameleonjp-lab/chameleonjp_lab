// Offline adapter→disposable SQL only, not gameplay, public cutover or the combined period reader.
// node scripts/test-ikagetto-receiver-browser.mjs <local game checkout> chromium|webkit
// Game gh-pages 066c42056133cda6de08a99217baceb76438e36b; Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium,webkit} from 'playwright';
import {PGlite} from '@electric-sql/pglite';

const [game,engine]=process.argv.slice(2);
assert.ok(game&&['chromium','webkit'].includes(engine));
const pins={
  "lab:scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "lab:docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql": "6007b99617d8e460dcbbc69744093dc9ec53711a383530e33f94f1ff959bb545",
  "lab:scripts/fixtures/lab-dedicated-start-v3/reader-fixture.sql": "59c39bd68db78f7d9cb720250a81f35a15dc414717a65866c5262e4977c1bf6c",
  "supabase/ikagetto-ranking-v1.sql": "83da20102ceac61468dd5a8e8b37c9933a90242368dded85470a5c23565ae7b3",
  "supabase/ikagetto-fishing-metrics-v2.sql": "f26ba364ba254996bfbc0b8bcf53d7314e59e8bcb430b7f2f85f7afb8356119e",
  "supabase/ikagetto-board-pagination-v3.sql": "7178a1242a794537837ae36025bcad2bac370049462a008d7ccef84007c520b8",
  "supabase/ikagetto-colossal-metrics-v4.sql": "abfaf26536bec4211be36abad87c0a789f21cfd05ef0cf71aa001f689200fbac",
  "supabase/ikagetto-hall-of-fame-v1.sql": "1fa17a51dd8ba9e424aec022bc8939ce823fb78063cfc7e491029420f27aecf2",
  "lab:docs/chameleonjp-lab/sql/ikagetto-start-batch-intake-v1.sql": "25b1e806ffe9ec2cefe78ffc44cf2def2fc1f44b455f0228d781628978d0c2ea",
  "src/ranking/client.js": "a2c332d3f352b43c82e1fa203d7490c44912fdbced8458026519292c46c49da4",
  "src/ranking/receipt-batch.js": "74fb517b4080433ab9306a1a2ccd3731b407af1a69f0c0cd675f09e78c01c0be",
  "src/ranking/receipt-backup.js": "93d1e801b82b8b6e38eb75e42b6406831bcded5f8f9c791b8c5fb56b1a5f9ce0"
};
const sources=await Promise.all(Object.entries(pins).map(async ([file,sha])=>{
  const path=file.startsWith('lab:')?new URL('../'+file.slice(4),import.meta.url):resolve(game,file);
  const bytes=await readFile(path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha,file);
  return bytes.toString('utf8');
}));
const [foundation,reader,shapes]=sources;
const [client,receipts,backup]=sources.slice(-3);
const db=await PGlite.create();
const q=async(s,args=[])=>(await db.query(s,args)).rows;
const one=async(s,args)=>(await q(s,args))[0];
const stats=async()=>Object.values(await one('select * from public.ikagetto_stats_v1()')).map(Number);
const start='ikagetto_start_v1',batch='ikagetto_start_batch_v1',fish='ikagetto_fishing_finish_v2',finish='ikagetto_finish_v1';
async function receive(rpc,p){
  if(rpc===batch)return (await one('select public.ikagetto_start_batch_v1($1,$2,$3,$4,$5,$6) as ack',
    [p.p_mode,p.p_producer_id,p.p_from,p.p_play_ids,p.p_play_days,p.p_names])).ack;
  if(rpc===start)return (await one('select public.ikagetto_start_v1($1,$2,$3) as ack',
    [p.p_run_id,p.p_mode,p.p_display_name])).ack;
  const args=[p.p_run_id,p.p_score];
  if(rpc===fish)return q('select * from public.ikagetto_fishing_finish_v2($1,$2,$3,$4,$5)',
    [...args,p.p_length_meters,p.p_weight_kg,p.p_elapsed_ms]);
  assert.equal(rpc,finish);
  return q('select * from public.ikagetto_finish_v1($1,$2)',args);
}
let browser;
try {
  // Remove only Ikagetto stubs from the isolated Lab schema; use all five actual game migrations.
  await db.exec(foundation.replace('create schema ikagetto_ranking_private;','')
    .replace(/create table ikagetto_ranking_private\.[^;]+;/g,'')
    .replace(/create function public\.ikagetto_stats_v1\(\)[^;]+;/,''));
  await db.exec(shapes.replace(/(?:alter|create) table ikagetto_ranking_private\.[^;]+;/g,''));
  await db.exec("alter table private.lab_play_batch_modes_v1 add accepting boolean default false; insert into public.games(game_slug,is_active) values('ikagetto',true);");
  for(const sql of sources.slice(3,8))await db.exec(sql);
  // Real post-#126 prerequisite, not a modified intake guard.
  for(const re of [/create or replace view private\.lab_dedicated_receipt_jst_v1[\s\S]*?;/,
    /create or replace function lab_ranking_private\.game_plays_between[\s\S]*?\$body\$;/]){
    const stmt=reader.match(re)?.[0];assert.ok(stmt);await db.exec(stmt);
  }
  await db.exec(sources[8]);
  assert.deepEqual(await q('select accepting,first_play_day from ikagetto_ranking_private.batch_policy_v1'),
    [{accepting:false,first_play_day:null}]);
  assert.equal((await one('select ikagetto_ranking_private.set_batch_v1(true) ok')).ok,true);
  await db.exec("update ikagetto_ranking_private.batch_policy_v1 set first_play_day='2025-12-31';set role anon;");
  assert.deepEqual(await stats(),[0,0,0,0,0]);
  const t=Date.parse('2025-12-31T23:59:59+09:00'),first=t+60000,due=first+120000;
  const days=['2025-12-31','2026-01-01'];
  const metrics={p_score:80000,p_length_meters:50,p_weight_kg:45000,p_elapsed_ms:12345};
  const origin='https://ika-receiver.invalid';
  const off=client.replace(/const projectUrl = .*;/,"const projectUrl = '"+origin+"';")
    .replace(/const publicKey = .*;/,"const publicKey = 'fixture';") +
    // Observe existing promises/backup only; do not fabricate jobs or acknowledgments.
    '\nexport {flushQueue,flushBatches,sending,getBackup};';
  assert.ok(!off.includes('.supabase.co')&&!off.includes('sb_publishable_'));
  assert.equal(off.split('const enrollCountedStarts = false;').length,2);
  const staged=off.replace('const enrollCountedStarts = false;', 'const enrollCountedStarts = true;');
  const modules=new Map([['/staged.js',staged],['/off.js',off],['/receipt-batch.js',receipts],['/receipt-backup.js',backup]]);
  browser=await (engine==='webkit'?webkit:chromium).launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const calls=[],errors=[];
  await ctx.routeWebSocket('**/*',w=>{errors.push('unexpected socket');return w.close()});
  await ctx.addInitScript(at=>{
    window.clock=at;Date.now=()=>window.clock;
    const interval=window.setInterval.bind(window);
    window.setInterval=(cb,n,...args)=>n===5000?0:interval(cb,n,...args);
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(location.pathname==='/staged'&&k.startsWith('ikagetto:ranking:pending-v1:finish:'))throw Error('primary unavailable');
      return set.call(this,k,v);
    };
    const send=window.fetch.bind(window);
    window.sent=[];
    window.fetch=(url,opt)=>{window.sent.push([Date.now(),opt.body]);return send(url,opt)};
  },t);
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    try{
      assert.equal(u.origin,origin);
      if(req.method()==='GET'){
        if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
        if(modules.has(u.pathname))return route.fulfill({contentType:'text/javascript',body:modules.get(u.pathname)});
        assert.ok(['/off','/staged'].includes(u.pathname));
        return route.fulfill({contentType:'text/html',body:'<!doctype html><title>local</title>'});
      }
      const rpc=u.pathname.split('/').at(-1);
      assert.equal(u.href,origin+'/rest/v1/rpc/'+rpc);
      assert.equal(req.method(),'POST');assert.equal(req.headers().apikey,'fixture');
      const body=req.postDataJSON();
      const reply=await receive(rpc,body);
      calls.push([rpc,body]);
      if(rpc===batch){
        assert.deepEqual([reply.status,reply.accepted_through,reply.rejected],['accepted',2,[]]);
        if(calls.length===1)return route.fulfill({status:503,headers:{'Retry-After':'120'},body:''});
      }
      return route.fulfill({json:reply});
    }catch(e){errors.push(String(e));return route.abort()}
  });
  const open=async path=>{
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin+path);
    await page.evaluate(async()=>{
      window.app=await import(location.pathname+'.js');
      if(app.isMockRanking()||!navigator.locks)throw Error('real adapter and Web Locks required');
      window.drain=async()=>{await app.flushQueue();await Promise.all([...app.sending.values()])};
      await drain();
    });
    return page;
  };
  const tick=(page,at)=>page.evaluate(async time=>{
    window.clock=time;
    await app.flushBatches();await drain();return window.sent;
  },at);
  const journal=page=>page.evaluate(async()=>{
    const read=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    const db=await read(indexedDB.open('ikagetto-start-receipts:v2:fishing'));
    try{
      const tx=db.transaction(['entries','meta']);
      return await Promise.all([read(tx.objectStore('meta').get('s')),read(tx.objectStore('entries').getAll())]);
    }finally{db.close()}
  });
  const saved=page=>page.evaluate(async()=>(await app.getBackup().pending()).map(r=>r.job));
  const a=await open('/staged');
  const [named,guest]=await a.evaluate(async()=>{
    const r=app.startRankingRun('fishing','イカ');
    if(await app.finishRankingRun(r,80000,{lengthMeters:50,weightKg:45000,elapsedTime:12.345})!==null)throw Error('unconfirmed score');
    window.clock+=2000;
    const g=app.startRankingRun('fishing','');
    await drain();return [r,g];
  });
  const ids=[named.id,guest.id];
  assert.notEqual(ids[0],ids[1]);
  assert.deepEqual([named.batch,guest.batch,named.startedAt,guest.startedAt],[true,true,t,t+2000]);
  const [m,entries]=await journal(a);
  assert.deepEqual([m.last,m.ack,m.due],[2,0,first]);
  assert.deepEqual(entries.map(e=>[e.seq,e.id,e.day,e.name]),[[1,named.id,days[0],'イカ'],[2,guest.id,days[1],'']]);
  const packet={p_producer_id:m.producer,p_from:1,p_play_ids:ids,p_play_days:days,p_names:['イカ',null],p_mode:'fishing'};
  const result={p_run_id:named.id,...metrics};
  const pending=[{operation:'finish',run:named,score:80000,metrics:{length_meters:50,weight_kg:45000,elapsed_ms:12345}}];
  assert.deepEqual(await saved(a),pending);
  await assert.rejects(receive(fish,result),/ikagetto_invalid_finish/);
  assert.deepEqual(await tick(a,first-1),[]);
  assert.deepEqual(await tick(a,first),[[first,JSON.stringify(packet)]]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(calls,[[batch,packet]]);
  const [held,rowsBefore]=await journal(a);
  assert.deepEqual([held.ack,held.due,held.failures],[0,due,1]);
  assert.deepEqual(rowsBefore,entries);
  assert.deepEqual(await stats(),[2,0,2,0,0]);

  // An OFF sibling sees the backup but cannot take the owner's result lock.
  const b=await open('/off');
  const finishKey='ikagetto:ranking:pending-v1:finish:'+named.id;
  const free=page=>page.evaluate(key=>navigator.locks.request(key,{ifAvailable:true},lock=>!!lock),finishKey);
  assert.equal(await free(b),false);
  assert.deepEqual(await saved(b),pending);
  await a.close();
  // WebKit may release the destroyed document's lock after page.close resolves.
  // A bounded blocking probe preserves the contention assertion and rejects a real leak.
  assert.equal(await b.evaluate(key=>navigator.locks.request(key,{signal:AbortSignal.timeout(5000)},lock=>!!lock),finishKey),true);
  const others=[];
  for(const mode of ['butcher','cooking']){
    const [r,answer]=await b.evaluate(async ([mode,at])=>{
      window.clock=at;
      const run=app.startRankingRun(mode,'イカ');
      return [run,await app.finishRankingRun(run,50000)];
    },[mode,first+1000]);
    assert.equal(r.batch,undefined);
    assert.deepEqual(answer,{rank:1,play_count:1});
    assert.deepEqual(calls.slice(-2),[[start,{p_run_id:r.id,p_mode:mode,p_display_name:'イカ'}],[finish,{p_run_id:r.id,p_score:50000}]]);
    others.push(r);
  }
  const prior=calls.slice(1).map(([,body])=>[first+1000,JSON.stringify(body)]);
  assert.equal(prior.length,4);
  assert.deepEqual(await tick(b,due-1),prior);
  assert.deepEqual(await journal(b),[held,entries]);
  assert.deepEqual(await saved(b),pending);
  assert.deepEqual(await tick(b,due),[...prior,[due,JSON.stringify(packet)],[due,JSON.stringify(result)]]);
  assert.deepEqual(calls.slice(5),[[batch,packet],[fish,result]]);
  assert.deepEqual(await saved(b),[]);
  const [done,rowsAfter]=await journal(b);
  assert.deepEqual([done.last,done.ack,done.failures,done.due],[2,2,0,0]);
  assert.deepEqual(rowsAfter,entries);
  await b.close();
  const c=await open('/off');
  assert.deepEqual(await tick(c,due+60000),[]);
  assert.deepEqual(await saved(c),[]);
  await ctx.close();
  assert.deepEqual(errors,[]);
  assert.equal(calls.length,7);
  assert.equal(Number((await receive(fish,result))[0].rank),1);
  assert.deepEqual(await stats(),[2,1,2,1,1]);
  await assert.rejects(receive(fish,{...result,p_weight_kg:44999}),/ikagetto_finish_conflict/);
  assert.equal(await receive(start,{p_run_id:ids[0],p_mode:'fishing',p_display_name:'イカ'}),'duplicate');
  await assert.rejects(receive(start,{p_run_id:ids[0],p_mode:'cooking',p_display_name:'イカ'}),/ikagetto_start_conflict/);
  assert.deepEqual(await stats(),[2,1,2,1,1]);
  assert.deepEqual(await q("select display_name,score,length_meters,weight_kg,elapsed_ms from public.ikagetto_board_page_v3('fishing',0,30)"),
    [{display_name:'イカ',score:80000,length_meters:50,weight_kg:45000,elapsed_ms:12345}]);
  await db.exec('reset role');
  assert.deepEqual(await q('select run_id,play_day::text,slot::int,producer_id from ikagetto_ranking_private.batch_slots_v1 order by slot'),
    ids.map((run_id,i)=>({run_id,play_day:days[i],slot:i+1,producer_id:packet.p_producer_id})));
  assert.deepEqual(await q('select run_id,play_day::text from ikagetto_ranking_private.batch_start_days_v1 order by play_day'),
    ids.map((run_id,i)=>({run_id,play_day:days[i]})));
  const rows=await q('select run_id,mode,score from ikagetto_ranking_private.runs');
  assert.equal(rows.length,4);
  for(const [id,mode,value] of [[ids[0],'fishing',80000],[ids[1],'fishing',null],...others.map(r=>[r.id,r.mode,50000])]){
    assert.deepEqual(rows.find(r=>r.run_id===id),{run_id:id,mode,score:value});
  }
  console.log(engine+': Ikagetto 2 fishing (JST 1+1), butcher 1, cooking 1, total_play_count 2, one 80k catch');
}finally{await browser?.close();await db.close()}
