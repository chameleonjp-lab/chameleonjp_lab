// Node >=22.13: node scripts/test-inubo-receiver-browser.mjs <local Inubo checkout> chromium|webkit
// Inubo main c4c15023d9ffe7d4bd6d76cc10b7f38e7a9850ac, Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Adapter and isolated SQL only. No controller, deployed flags, production or iPhone claims.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import {chromium,webkit} from 'playwright';
import {PGlite} from '@electric-sql/pglite';
import {loadInuboSql} from './inubo-start-fixture.mjs';

const [game,engine]=process.argv.slice(2);
assert.ok(game&&['chromium','webkit'].includes(engine));
const files={
  "lab:docs/chameleonjp-lab/sql/inubo-guest-start-batch-v1.sql": "69233f620c92bdd55e72c29b9cb5991f5e7b58f1c78b2b37b38a8e23fdc9858d",
  "supabase/migrations/20261107145821_inubo_standalone_ranking.sql": "75f78738cc33d4cc0a95cbc39e6e9d9d1e5625062b62b2576d5c2e5680ed42a2",
  "supabase/migrations/20261108122600_inubo_park_2.sql": "9e3256207bb7257b27f20c64276f9a5a0c9fac5aff4dd15ffd49e609ba9a9441",
  "supabase/migrations/20261118000100_inubo_park_3.sql": "fe9be372d7ad1d93c8d3f7ef810a455ac5db68eb5d5a28c467858ae9a363bccd",
  "supabase/migrations/20261118144552_inubo_park_4.sql": "8630f8480c4b167592765297d535337bb42b88c595db5ea24799020cde314cc9",
  "supabase/migrations/20261121090400_inubo_freestyle_ranking.sql": "b185803f010214de5700509b143eddea5ec8e4801ebb99647fcd4a02ddcb4b14",
  "src/ranking/client.ts": "618831445a9ddcf1133576b2e1792646e9cfa6764d299745357446772b60c247",
  "src/ranking/production.ts": "3a8e363fa4c48ef392b6ff1fcba271132063daf52f5a780e8ce7636c8e70fb08",
  "src/ranking/guest-queue.mjs": "ca9ea30b557af1e381b95b47bc7a1be66cc0441e36c3e00d4a4431730fd9ccff",
  "src/game/rules.ts": "337f1544db784d25773c9b6e6e92508980001f0e05899e2e3b15280103ba027f"
};
const [candidate,named,v2,v3,v4,free,client,transport,queue,rules]=await Promise.all(
  Object.entries(files).map(async ([file,pin])=>{
    const body=await readFile(file.startsWith('lab:')?new URL('../'+file.slice(4),import.meta.url):resolve(game,file),'utf8');
    assert.equal(createHash('sha256').update(body).digest('hex'),pin,file);
    return body;
  }));
const ts=s=>stripTypeScriptTypes(s,{mode:'transform'});
const sql=loadInuboSql();
assert.equal(sql.named,named);
assert.equal(sql.candidate,candidate);
const start='inubo_ranking_start',finish='inubo_ranking_finish',board='inubo_ranking_board';
const legacy='start_inubo_guest_play_v1',batch='inubo_record_guest_batch_v1';
const keys={
  [start]:'run_id participant_id course_id course_version rules_version dog_id display_name consent',
  [finish]:'run_id participant_id course_id course_version rules_version dog_id record_cs time_score trick_score total',
  [board]:'course_id course_version rules_version metric limit',
  [legacy]:'run_id',
  [batch]:'producer_id play_day from total receipts'
};
const db=await PGlite.create();
const query=async(s,p=[])=>(await db.query(s,p)).rows;
const stats=async()=>Object.values((await query('select * from public.get_inubo_play_stats_v1()'))[0]).map(Number);
async function receive(method,p){
  assert.ok(Object.hasOwn(keys,method));
  const params=keys[method].split(' ').map(k=>'p_'+k);
  assert.deepEqual(Object.keys(p).sort(),[...params].sort());
  const args=params.map((name,i)=>name+'=> $'+(i+1)).join(',');
  return (await query('select public.'+method+'('+args+') as result',params.map(k=>p[k])))[0].result;
}
const toggle=async enabled=>{
  await db.exec('reset role');
  assert.equal((await query('select inubo_ranking_private.set_guest_batch_v1($1) ok',[enabled]))[0].ok,true);
  await db.exec('set role anon');
};
const age=()=>db.exec("reset role; update inubo_ranking_private.runs set started_at=clock_timestamp()-interval '90 seconds'; set role anon;");
const t=Date.parse('2025-12-31T23:59:59+09:00'), first=t+60000,due=first+120000;
const a=randomUUID(),b=randomUUID(),c=randomUUID(),d=randomUUID(),id=randomUUID(),player=randomUUID();
const course={courseId:'park',courseVersion:'park-5',rulesVersion:'rules-freestyle-3'};
const run={...course,mode:'competition',runId:id,participantId:player,playerName:'いぬ',dogId:'shiba',rankingOptIn:true};
const result={...run,recordCs:7200,timeScore:5000,trickScore:7654,total:12654};
let browser;
try {
  await db.exec('create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit;');
  for(const migration of [named,v2,v3,v4,free,sql.guest,candidate])await db.exec(migration);
  assert.equal((await query('select accepting from inubo_ranking_private.guest_batch_control_v1'))[0].accepting,false);
  await toggle(true);
  await db.exec("reset role; update inubo_ranking_private.guest_batch_control_v1 set first_play_day='2025-12-31'; set role anon;");
  assert.deepEqual(await stats(),[0,0]);
  // Only substitute the build env, opt-in flags and a handle to await the real pump in memory.
  const origin='https://inubo.invalid',prefix='/rest/v1/rpc/';
  const variant=(enroll,drain)=>{
    let src=transport;
    for(const [before,after] of [
      ['import.meta.env.VITE_INUBO_SUPABASE_URL',JSON.stringify(origin)],
      ['import.meta.env.VITE_INUBO_SUPABASE_PUBLISHABLE_KEY',"'sb_publishable_fixture'"],
      ['const ENROLL_NEW_GUEST_BATCH = false;', 'const ENROLL_NEW_GUEST_BATCH = '+enroll+';'],
      ['const DRAIN_SAVED_GUEST_BATCH = false;', 'const DRAIN_SAVED_GUEST_BATCH = '+drain+';'],
      ['if (guest && win) {','globalThis.pump=guest; if (guest && win) {']
    ]){
      assert.equal(src.split(before).length,2,before);
      src=src.replace(before,after);
    }
    return ts(src);
  };
  const assets=new Map([['/client',ts(client)],['/game/rules',ts(rules)],['/guest-queue.mjs',queue],
    ['/stage',variant(true,true)],['/drain',variant(false,true)],['/release',variant(false,false)]]);
  browser=await ({chromium,webkit})[engine].launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const calls=[],errors=[];
  const sent=method=>calls.filter(c=>c.method===method);
  await ctx.routeWebSocket('**/*',ws=>{errors.push('socket');return ws.close();});
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    try{
      assert.equal(url.origin,origin);
      assert.equal(url.search,'');
      if(req.method()==='GET'){
        if(url.pathname==='/')return await route.fulfill({contentType:'text/html',body:'<!doctype html><title>Inubo</title>'});
        if(url.pathname==='/favicon.ico')return await route.fulfill({status:204});
        assert.ok(assets.has(url.pathname),url.pathname);
        return await route.fulfill({contentType:'application/javascript',body:assets.get(url.pathname)});
      }
      assert.equal(req.method(),'POST');
      assert.ok(url.pathname.startsWith(prefix));
      const method=url.pathname.slice(prefix.length),p=req.postDataJSON();
      const answer=await receive(method,p);
      calls.push({method,p,answer,raw:req.postData()});
      if((method===batch&&sent(batch).length===1)||(method===finish&&answer==='accepted')){
        return await route.fulfill({status:503,headers:{'Retry-After':'120'},body:'after commit'});
      }
      return await route.fulfill({json:answer});
    }catch(err){errors.push(String(err));await route.abort();}
  });
  const open=async (path,clock)=>{
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin+'/');
    await page.evaluate(async ({path,clock})=>{
      window.now=clock;
      Date.now=()=>window.now;
      Math.random=()=>.5;
      window.dispatches=[];
      const realFetch=window.fetch.bind(window);
      window.fetch=(url,init)=>{dispatches.push([url.split('/').pop(),Date.now()]);return realFetch(url,init);};
      // Poll manually so that due-1 and exact due finish their IDB transactions under a frozen clock.
      const timer=window.setInterval.bind(window);
      window.setInterval=(fn,ms,...args)=>ms===3000 ? 0 : timer(fn,ms,...args);
      const {RankingClient}=await import('/client');
      const {createProductionTransport}=await import(path);
      window.adapter=createProductionTransport();
      window.rankClient=new RankingClient(adapter,{
        getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),
        removeItem:k=>localStorage.removeItem(k),keys:()=>Object.keys(localStorage)
      },true);
      window.guest=id=>rankClient.beginGuestRun({mode:'competition',runId:id,rankingOptIn:false});
    },{path,clock});
    assert.deepEqual(await page.evaluate(()=>[adapter.enrollGuestBatch,!!pump]),[path==='/stage',path!=='/release']);
    return page;
  };
  const flush=(p,ms,close=false)=>p.evaluate(([nowMs,closing])=>{window.now=nowMs;return pump.flush(closing);},[ms,close]);
  const A=await open('/stage',t),B=await open('/stage',t);
  await A.evaluate(async ([a,b,run])=>{
    rankClient.beginGuestRun({...run,mode:'practice',rankingOptIn:false});
    rankClient.beginGuestRun(run);
    guest(a);guest(a);window.now+=1;guest(b);
    await rankClient.flush();
  },[a,b,run]);
  assert.equal(await flush(A,first-1),false);
  assert.equal(calls.length,0);
  await Promise.all([flush(A,first),flush(B,first)]);
  assert.equal(calls.length,1);
  assert.deepEqual((await Promise.all([A,B].map(p=>p.evaluate(()=>dispatches)))).flat(),[[batch,first]]);
  const initial=sent(batch)[0];
  assert.deepEqual(initial.answer,{status:'accepted',accepted_total:2,retry_after_seconds:null});
  assert.deepEqual(initial.p,{p_producer_id:initial.p.p_producer_id,p_play_day:'2025-12-31',
    p_from:1,p_total:2,p_receipts:[a,b]});
  assert.deepEqual(await stats(),[2,0]);
  // Save the new day separately, later than the retained prefix's due time in the IDB index.
  await A.evaluate(async ([at,id])=>{window.now=at;guest(id);await rankClient.flush();},[due-1000,c]);
  await toggle(false);
  await A.close();await B.close();
  const C=await open('/drain',due-1);
  assert.equal(await flush(C,due-1,true),false);
  assert.equal(calls.length,1);
  assert.equal(await flush(C,due),true);
  assert.equal(sent(batch)[1].raw,initial.raw);
  assert.deepEqual(sent(batch)[1].answer,initial.answer);
  await C.evaluate(async ([id,run,result])=>{
    guest(id);rankClient.beginRun(run);rankClient.beginGuestRun(run);
    rankClient.finishRun(result);await rankClient.flush();
  },[d,run,result]);
  assert.deepEqual(sent(legacy).map(x=>x.p),[{p_run_id:d}]);
  assert.deepEqual(sent(start).map(x=>x.answer),['accepted']);
  assert.deepEqual(sent(finish).map(x=>x.answer),['tooEarly']);
  assert.deepEqual(await stats(),[4,1]);
  // Only the disposable start timestamp is aged; the real finish validation is unchanged.
  await age();
  await C.evaluate(()=>rankClient.flush());
  assert.deepEqual(sent(finish).map(x=>x.answer),['tooEarly','accepted']);
  assert.equal(await C.evaluate(id=>rankClient.submissionStatus(id),id),'pending');
  assert.equal(await flush(C,due+60000),false);
  assert.equal(sent(batch)[2].answer.status,'disabled');
  assert.deepEqual(sent(batch)[2].p,{...initial.p,p_play_day:'2026-01-01',p_total:1,p_receipts:[c]});
  const D=await open('/release',due+60001);
  await D.evaluate(()=>rankClient.flush());
  assert.equal(await D.evaluate(id=>rankClient.submissionStatus(id),id),'accepted');
  assert.deepEqual(sent(finish).map(x=>x.answer),['tooEarly','accepted','duplicate']);
  const proof=sent(finish)[0].p;
  assert.equal(new Set(sent(finish).map(x=>x.raw)).size,1);
  assert.equal(sent(start).length,1);
  assert.equal(sent(legacy).length,1);
  for(const [metric,value] of [['total',12654],['time',7200]]){
    assert.deepEqual(await D.evaluate(q=>rankClient.loadBoard(q,()=>{}),{...course,metric}),
      {kind:'ready',rows:[{rank:1,displayName:'いぬ',value,dogId:'shiba'}]});
  }
  await toggle(true);
  assert.equal(await flush(C,due+120000-1,true),false);
  assert.equal(sent(batch).length,3);
  assert.equal(await flush(C,due+120000),true);
  assert.equal(sent(batch)[3].raw,sent(batch)[2].raw);
  assert.equal(await flush(C,due+240000),false);
  assert.deepEqual(await C.evaluate(name=>dispatches.filter(x=>x[0]===name).map(x=>x[1]),batch),[due,due+60000,due+120000]);
  assert.equal(calls.length,11);
  assert.deepEqual(errors,[]);
  assert.deepEqual(await stats(),[5,1]);
  assert.equal(await receive(legacy,{p_run_id:a}),'duplicate');
  assert.equal(await receive(legacy,{p_run_id:id}),'rejected');
  assert.equal(await receive(finish,{...proof,p_total:12655,p_trick_score:7655}),'conflict');
  assert.equal(await receive(finish,{...proof,p_participant_id:randomUUID()}),'rejected');
  assert.deepEqual(await stats(),[5,1]);
  await db.exec('reset role');
  assert.deepEqual(await query('select run_id,total,record_cs from inubo_ranking_private.runs'),[{run_id:id,total:12654,record_cs:7200}]);
  assert.deepEqual(await query('select run_id from inubo_ranking_private.guest_starts order by run_id'),
    [a,b,c,d].sort().map(run_id=>({run_id})));
  assert.deepEqual(await query('select play_day::text,total_play_count::int from inubo_ranking_private.play_days_v1() where play_day <= date \'2026-01-01\' order by 1'),
    [{play_day:'2025-12-31',total_play_count:2},{play_day:'2026-01-01',total_play_count:1}]);
  assert.deepEqual(await query('select metric,order_value from inubo_ranking_private.best order by metric'),
    [{metric:'time',order_value:7200},{metric:'total',order_value:-12654}]);
  console.log(engine+': isolated Inubo: 3 staged + 1 legacy + 1 named, 1 player, 2 board metrics');
} finally {
  await browser?.close();
  await db.close();
}
