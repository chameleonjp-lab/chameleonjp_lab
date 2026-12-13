// Node 24: node scripts/test-sabasaba-receiver-browser.mjs <local-sabasaba> chromium|webkit
// Sabasaba main 3389a65a677d6eb00794947d934352d55c98c413 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Calls candidate record() explicitly; no React rendering, release switch, network or public SQL.
import {stripTypeScriptTypes} from 'node:module';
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
  "game/client/src/hooks/useGameRanking.ts": "da303533c921f13e6cb144b79c00dae21ed9dbc18e8f8d0ab9b83fd27956f358",
  "game/client/src/hooks/anonymousStartBatch.ts": "af8420fa5efb80384ba66d3db025d9370ba22f4a9e1e91e57e7a2ed08999069c",
  "game/client/src/game/rules.ts": "32a609e52120f7570e5bebe080680b5c24a14324e371efbd188c1c026d289364",
  "scripts/test-sabasaba-start-batch.mjs": "f40ee475c31cf6d1e4eff78ffa870ed7a258b17bbd1d21e0dff4aaa50cbd700f",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/sabasaba-legacy-sessions.sql": "0544b6d9c756d660aeea9e695efbf7a1d86f71d9f0714038fdd96eb1f631b413",
  "docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql": "6007b99617d8e460dcbbc69744093dc9ec53711a383530e33f94f1ff959bb545",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-dedicated-start-receipts-v3-guarded.sql": "7ae0e1ad71ea996c95b97562627225f8550eb4ca0ebbad1fce56491e3a9afe0a",
  "scripts/fixtures/lab-dedicated-start-v3/20261204_santa_play_stats_v1.sql": "2a1344219e7e0e754c1289813dec3038a1649d30d4929e615c6a41c380f17756",
  "scripts/fixtures/lab-dedicated-start-v3/20261207_santa_start_window_v1.sql": "6c5a2fb756291c7ac9679783faebc126703891822b971caead0c17fe8dddd7e6",
  "docs/chameleonjp-lab/sql/sabasaba-lab-readers-v1.sql": "ebfe4ae69adf02f451b490c56a63474b1e91a7052ab3ed7ea3d3541227bfdada",
  "docs/chameleonjp-lab/sql/sabasaba-anonymous-start-batch-v1.sql": "0ed0baba487f5a59b803bfb734afc77c8ab9052ef33fecfe9ef5598ea735ec62"
};
assert.ok(process.argv[2], 'supply the local Sabasaba root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}


const origin='https://saba.invalid',home=origin+'/sabasaba/',api=origin+'/rest/v1/rpc/';
const transpile=s=>stripTypeScriptTypes(s,{mode:'transform'});
const rank=transpile(files['game/client/src/hooks/useGameRanking.ts']
  .replace('import { useMemo } from "react";','const useMemo=fn=>fn();')
  .replace('@/game/rules','./rules.js')
  .replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin)
  .replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated'));
const batch=transpile(files['game/client/src/hooks/anonymousStartBatch.ts']
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin));
const rule=transpile(files['game/client/src/game/rules.ts'].match(/export function isRankableOutcome[^]*?\n\}/)[0]);
assert.doesNotMatch(rank+batch+rule,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
const modules=new Map([[home+'rank.js',rank],[home+'batch.js',batch],[home+'rules.js',rule]]);
const NORMAL='sabasaba_normal',ENDLESS='sabasaba_endless';
const start='start_sabasaba_run',submit='submit_sabasaba_run',guest='sabasaba_anonymous_start_batch_v1';
const calls=new Map([[start,'p_display_name p_mode p_client_run_id p_client_version'],
  [submit,'p_play_token p_mode p_outcome p_score p_elapsed_seconds p_kills p_level p_damage_hits p_damage_taken p_client_version'],
  [guest,'p_producer_id p_game_slug p_from p_ids p_days']]);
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
  return name===guest?Object.values(rows[0])[0]:rows;
 });
}
let browser;
try{

  // Reuse only the existing Sabasaba test's pinned minimal schema fragment.
  const support=files['scripts/test-sabasaba-start-batch.mjs'].split('const support=`')[1].split('`;')[0];
  const sql=name=>files['docs/chameleonjp-lab/sql/'+name+'.sql'];
  const fixture=name=>files['scripts/fixtures/'+name+'.sql'];
  await db.exec(fixture('lab-batch-foundation')
    .replace('create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);','')
    .replaceAll('like private.sabasaba_run_sessions','game_slug text,started_at timestamptz'));
  await db.exec(support);
  await db.exec(fixture('sabasaba-legacy-sessions'));
  const readers=sql('sainome-lab-date-reader-v2'),summary=sql('20261130_lab_play_summary_v1');
  await db.exec(readers.slice(readers.indexOf('create or replace view'),readers.indexOf('create function private.sainome_receipt_reader_installed')));
  await db.exec(summary.slice(summary.indexOf('create function lab_ranking_private.play_summary_v1()'),summary.indexOf('revoke all on function lab_ranking_private.play_summary_v1()')));
  await db.exec(summary.match(/create or replace function public\.lab_monthly_game_plays_v1[^]*?\$body\$;/)[0]);
  for(const f of ['20261204_santa_play_stats_v1','20261207_santa_start_window_v1'])
    await db.exec(fixture('lab-dedicated-start-v3/'+f));
  for(const f of ['sabasaba-anonymous-start-batch-v1','lab-dedicated-start-receipts-v3-guarded','sabasaba-lab-readers-v1'])
    await db.exec(sql(f));
  const policy=(slug,on)=>scalar("select private.set_sabasaba_anonymous_batch_v1($1,$2)",[slug,on]);
  const [{today,yesterday}]=await rows("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) a");
  const edge=Date.parse(today+'T00:00:00+09:00');
  const range=async(low,high)=>Object.fromEntries((await rows(`select game_slug,play_count::int from
    lab_ranking_private.game_plays_between(($1::date+$2::int)::timestamp at time zone 'Asia/Tokyo',
      ($1::date+$3::int)::timestamp at time zone 'Asia/Tokyo') where game_slug like 'sabasaba_%'`,
    [today,low,high])).map(r=>[r.game_slug,r.play_count]));
  const lifetime=()=>scalar('select total_plays::int from lab_ranking_private.play_summary_v1()');
  assert.equal(await lifetime(),0);
  const age=()=>db.query(`update private.sabasaba_run_sessions set started_at=
    (($1::date-case when game_slug='sabasaba_normal' then 7 else 29 end)::timestamp+interval '12 hours') at time zone 'Asia/Tokyo'`,[today]);
  const enable=async()=>{
    for(const slug of [NORMAL,ENDLESS])assert.equal(await policy(slug,true),true);
    await db.query("update private.sabasaba_anonymous_batch_policy_v1 set first_day=$1::date-2",[today]);
  };
  const snapshots=[
    {outcome:'clear',seconds:590,kills:40,level:5,damageHits:0,damageTaken:0,score:6250},
    {outcome:'failed',seconds:30,kills:1,level:1,damageHits:3,damageTaken:60,score:-1150},
  ];
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  const lane=slug=>of(guest).filter(e=>e.body.p_game_slug===slug);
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
      // Lose each first named score ACK and Normal's first anonymous ACK after SQL commit.
      const drop=(name===submit&&of(submit).filter(e=>e.body.p_mode===body.p_mode).length===1)
        ||(name===guest&&body.p_game_slug===NORMAL&&lane(NORMAL).length===1);
      return await route.fulfill(drop?{status:503,json:{error:'lost'}}:{json:reply});
    }catch(e){errors.push(String(e));await route.abort().catch(()=>{});}
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  const boot=async t=>page.evaluate(async t=>{
    window.at=t;
    const {useGameRanking,createClientRunId}=await import(location.origin+'/sabasaba/rank.js');
    const {createAnonymousStartBatch,SABASABA_ANONYMOUS_BATCH}=await import(location.origin+'/sabasaba/batch.js');
    if(SABASABA_ANONYMOUS_BATCH!==false)throw Error('expected default OFF');
    window.rank=useGameRanking();window.newId=createClientRunId;
    window.pending=()=>JSON.parse(localStorage.getItem('sabasaba-ranking-pending-v2')??'[]');
    const send=window.fetch.bind(window);
    window.fired=[];
    window.fetch=(url,opts)=>{
      if(String(url).endsWith('sabasaba_anonymous_start_batch_v1'))fired.push([JSON.parse(opts.body).p_game_slug,at]);
      return send(url,opts);
    };
    window.transport=createAnonymousStartBatch(window,rank.recordAnonymousBatch,()=>window.at);
    window.tick=async (time,urgent=false)=>{window.at=time;await transport.flush(urgent)};
    window.cursor=mode=>new Promise((ok,fail)=>{
      const r=indexedDB.open('sabasaba-anonymous-start-v1:'+mode);
      r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>fail(r.error);
      r.onsuccess=()=>{
        const db=r.result,q=db.transaction('state').objectStore('state').get('c');
        q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);db.close();
      };
    });
  },t);
  await page.goto(home);await boot(edge-1);
  const sessions=await page.evaluate(async()=>{
    const result=[];
    for(const mode of ['normal','endless'])result.push(await rank.startRun(mode,'Saba',newId()));
    return result;
  });
  // Age this disposable pair into two distinct JST windows; expiry is still
  // the original fixture expiry. No claim of score acceptance days later.
  await age();
  assert.deepEqual(await page.evaluate(async({sessions,snapshots})=>{
    for(const [i,s] of sessions.entries()){
      try{await rank.submitRun(s,snapshots[i]);throw Error('unexpected ACK')}
      catch(e){if(!e.persisted||e.originalError?.message!=='ranking_http_503')throw e}
    }
    return pending().map(p=>p.playToken);
  },{sessions,snapshots}),sessions.map(s=>s.playToken));
  await enable();
  await page.evaluate(async edge=>{
    for(const [mode,time] of [['normal',edge-1],['normal',edge],['endless',edge]]){
      window.at=time;
      if(!transport.record(mode,time))throw Error('record refused');
      await transport.flush();
    }
    await tick(edge+59998);
  },edge);
  assert.equal(of(guest).length,0);
  await page.evaluate(t=>tick(t),edge+59999);
  assert.equal(lane(NORMAL)[0].reply.accepted_through,2);
  assert.equal(lane(ENDLESS).length,0);
  const due=edge+89999;
  const c=await page.evaluate(()=>cursor('normal'));
  assert.deepEqual([c.last,c.ack,c.due,c.failures],[2,0,due,1]);
  assert.equal(await policy(NORMAL,false),true);
  await page.reload();await boot(edge+60000);
  await page.evaluate(()=>tick(at));
  assert.equal(lane(ENDLESS)[0].reply.accepted_through,1);
  assert.equal((await page.evaluate(()=>cursor('endless'))).ack,1);
  assert.deepEqual(await page.evaluate(()=>rank.retryPendingSubmissions()),{submitted:2,failed:0});
  assert.deepEqual(await page.evaluate(()=>pending()),[]);
  for(const i of [0,1]){
    const a=of(submit)[i],b=of(submit)[i+2];
    assert.deepEqual(a.body,b.body);
    assert.deepEqual([a.reply[0].already_submitted,b.reply[0].already_submitted],[false,true]);
  }
  await page.evaluate(t=>tick(t-1,true),due);
  assert.deepEqual(await page.evaluate(()=>fired),[[ENDLESS,edge+60000]]);
  await page.evaluate(t=>tick(t),due);
  assert.equal(lane(NORMAL)[1].reply.status,'disabled');
  const retry=due+300000;
  assert.equal((await page.evaluate(()=>cursor('normal'))).due,retry);
  assert.equal(await policy(NORMAL,true),true);
  await page.evaluate(t=>tick(t-1,true),retry);
  assert.equal(lane(NORMAL).length,2);
  await page.evaluate(t=>tick(t),retry);
  assert.deepEqual(await page.evaluate(()=>fired),[[ENDLESS,edge+60000],[NORMAL,due],[NORMAL,retry]]);
  assert.equal((await page.evaluate(()=>cursor('normal'))).ack,2);
  const packets=[lane(NORMAL)[0].body,lane(ENDLESS)[0].body];
  for(const e of lane(NORMAL))assert.deepEqual(e.body,packets[0]);
  assert.deepEqual(packets.map(p=>p.p_days),[[yesterday,today],[today]]);
  await ctx.close();assert.deepEqual(errors,[]);
  assert.equal(new Set([...packets.flatMap(p=>p.p_ids),...sessions.map(s=>s.clientRunId)]).size,5);
  assert.notEqual(packets[0].p_producer_id,packets[1].p_producer_id);
  assert.equal((await receive(guest,{...packets[0],p_days:[today,today]})).reason,'slot_conflict');
  await assert.rejects(receive(start,{p_display_name:'Saba',p_mode:'normal',p_client_run_id:packets[0].p_ids[0],
    p_client_version:'sabasaba-web-2.0.0-verified-ranking'}),e=>e.code==='PT409');
  assert.deepEqual(await rows(`select game_slug,metadata->>'play_token' as token,score from public.score_runs
    where game_slug like 'sabasaba_%' order by game_slug desc`),
    sessions.map((s,i)=>({game_slug:'sabasaba_'+s.mode,token:s.playToken,score:snapshots[i].score})));
  assert.deepEqual(await rows(`select slug,client_run_id as id,play_day::text as day
    from private.sabasaba_anonymous_batch_slots_v1 order by slug desc,seq`),
    packets.flatMap(p=>p.p_ids.map((id,i)=>({slug:p.p_game_slug,id,day:p.p_days[i]}))));
  assert.deepEqual(await range(-29,-28),{[ENDLESS]:1});
  assert.deepEqual(await range(-7,-6),{[NORMAL]:1});
  assert.deepEqual(await range(-1,0),{[NORMAL]:1});
  assert.deepEqual(await range(0,1),{[NORMAL]:1,[ENDLESS]:1});
  assert.deepEqual(await range(-6,1),{[NORMAL]:2,[ENDLESS]:1});
  assert.deepEqual(await range(-29,1),{[NORMAL]:3,[ENDLESS]:2});
  assert.equal(await lifetime(),5);
  for(const [i,slug] of [NORMAL,ENDLESS].entries()){
    assert.equal(await scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]),3-i);
    assert.equal(await policy(slug,false),true);
  }
  console.log(engine+': Sabasaba isolated adapters: 2 verified scores, 3 guest starts, 7 JST days 2+1, 30 JST days 3+2.');
}finally{await browser?.close();await db.close()}
