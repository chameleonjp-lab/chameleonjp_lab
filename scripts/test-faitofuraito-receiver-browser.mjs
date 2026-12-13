// node scripts/test-faitofuraito-receiver-browser.mjs <local game checkout> chromium|webkit
// Game main 3680fa7e6f9173c4ce0ca0702c50f7e13cad0ee6, not gh-pages (9ec6b17 source).
// Staged adapter proof, not a production grant, live test, UI run, or ranked score test.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {PGlite} from '@electric-sql/pglite';
const [game,engine]=process.argv.slice(2);
assert.ok(game&&['chromium','webkit'].includes(engine));
const pins={
  "src/ranking.ts": "8df541fc8e8a1d77410f2270ec9bb81445f732c0499503c312e221b2c2cf9ba8",
  "docs/sql/20260929_faitofuraito_ranking.sql": "1c360af3bdf0269c768fd3a0521e8f727445db5b34f162d84241f0e8220b5532",
  "lab:docs/chameleonjp-lab/sql/20260928083531_register_start_only_as_retire_v1.sql": "be2b5a6338d4991461985396cd98d3541cf5a7f08c55d55b7679aa1d183d040e",
  "docs/staged/guest-start-batch/batch-guest-store.mjs": "ec589f1c4dd82cad3896b21e42d4e9a2847d0def9cf9ce10ee6aefe7918ec9c6",
  "docs/staged/guest-start-batch/batch-guest-core.mjs": "9718d453f3dd07a13dfac60c122ce9edad6adc85ded0ed58559e0fb7248e7008",
  "docs/staged/guest-start-batch/batch-guest-lifecycle.mjs": "890f39ef6ac05883522970e80a58634176127018c1f619359d5f3ab144a7fa8a",
  "docs/staged/guest-start-batch/receipt-route.mjs": "7e0f4f6625383b67eeaa5818929a695870650923825e6de2b64981198709b3b0",
  "docs/staged/guest-start-batch/20261207_faitofuraito_start_batch_v1.sql": "d4ba5cb4ed6565442b6ef4b7038e1f41b954439a348469993ed0ec754443f095",
  "docs/staged/guest-start-batch/guest-compact-wire.mjs": "a35ddc7f7dc4c000f93cd3a70164d09bbd6c76518d1875bbeab4dbaaba6f3bd3",
  "docs/staged/guest-start-batch/guest-compact-candidate.sql": "db36c3ac63a7b3a7d0ed61ab5da6be4f8b1ccfaa39b4e38fd581acd33766a57b"
};
const files=Object.keys(pins);
const sources=await Promise.all(files.map(async file=>{
  const data=await readFile(file.startsWith('lab:')?new URL('../'+file.slice(4),import.meta.url):resolve(game,file));
  assert.equal(createHash('sha256').update(data).digest('hex'),pins[file],file);
  return data.toString('utf8');
}));
const [ranking,legacySql,contract]=sources;
const namedSql=contract.match(/CREATE OR REPLACE FUNCTION public\.start_game_play_v1\([\s\S]*?\$function\$;/)?.[0];
assert.ok(namedSql);
const db=await PGlite.create();
const rows=async(s,a)=>(await db.query(s,a)).rows;
const one=async(s,a)=>(await rows(s,a))[0];
const N='faitofuraito_normal',E='faitofuraito_easy',version='faitofuraito-web-20260929-02';
const count=async slug=>Object.values(await one('select * from public.get_faitofuraito_play_stats_v1($1)',[slug])).map(Number);
const batch=async p=>(await one('select public.faitofuraito_start_batch_v1($1::jsonb) r',[JSON.stringify(p.p_receipts)])).r;
const legacy=async p=>(await one('select public.start_faitofuraito_guest_play_v1($1,$2,$3) r',[p.p_start_id,p.p_game_slug,p.p_client_version])).r;
const named=async p=>(await one('select public.start_game_play_v1($1,$2,$3,$4) r',[p.p_start_id,p.p_display_name,p.p_game_slug,p.p_client_version])).r;
async function compact(p){
  // In-process owner call ONLY. Never grant this staged wrapper to browser roles.
  await db.exec('reset role');
  try{return (await one('select public.faitofuraito_guest_compact_candidate_v1($1,$2::jsonb) r',[p.p_version,JSON.stringify(p.p_rows)])).r;}
  finally{await db.exec('set role anon');}
}
let browser;
try{
  // Minimal disposable prerequisites for the two unchanged start writers. No production data.
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema private;
    create table public.games(game_slug text primary key,title text,game_url text,description text,share_text text,
      score_order text,score_unit text,is_active boolean,release_date date,score_scale int,score_decimals int,score_label text,
      first_score_label text,best_score_label text,display_order int,top_ranking_type text,submission_mode text,score_min int,score_max int);
    create table public.players(normalized_name text primary key,display_name text,created_at timestamptz,last_played_at timestamptz);
    create table private.game_play_sessions(start_id uuid unique,play_id uuid primary key,game_slug text,normalized_name text,
      display_name text,client_version text,result_type text,reached_wave int,score int,started_at timestamptz,created_at timestamptz,updated_at timestamptz);
    create function public.normalize_player_name(text) returns text immutable language sql as $$select lower(btrim($1))$$;
  `);
  for(const src of [namedSql,legacySql,sources[7],sources[9]])await db.exec(src);
  assert.deepEqual(await one("select enabled,has_function_privilege('anon','public.faitofuraito_guest_compact_candidate_v1(text,jsonb)','execute') acl from private.faitofuraito_batch_control_v1"),{enabled:false,acl:false});
  const {today,yesterday}=await one("select d::text today,(d-1)::text yesterday from (select (now() at time zone 'Asia/Tokyo')::date d)s");
  await db.exec("update public.games set is_active=true; update private.faitofuraito_batch_control_v1 set enabled=true,first_jst_date=(now() at time zone 'Asia/Tokyo')::date-1;set role anon");
  const midnight=Date.parse(today+'T00:00:00+09:00'),first=midnight+60000,due=first+120000;
  const normal=randomUUID(),easy=randomUUID(),other=randomUUID(),guest=randomUUID();
  const expected=[[normal,0,yesterday],[easy,1,today]];
  // No real endpoint, automatic singleton or timer-driven retries in this fixture.
  const origin='https://flight.invalid';
  const local=ranking.replace(/^export const SUPABASE_URL = .*;$/m,"export const SUPABASE_URL = 'https://flight.invalid';")
    .replace(/^export const SUPABASE_PUBLISHABLE_KEY = .*;$/m,"export const SUPABASE_PUBLISHABLE_KEY = 'fixture';")
    .replace('export const rankingService = createRankingService({ autoRetryPending: true });','');
  assert.doesNotMatch(local,/supabase\.co|sb_publishable_|export const rankingService =/);
  const assets=new Map([['/ranking.js',stripTypeScriptTypes(local,{mode:'transform'})],
    ...[3,4,5,6,8].map(i=>['/'+files[i].split('/').at(-1),sources[i]])]);
  const events=[],errors=[];
  browser=await ({chromium,webkit})[engine].launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  await ctx.routeWebSocket('**/*',ws=>{errors.push('socket');return ws.close();});
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    try{
      assert.equal(url.origin,origin);assert.equal(url.search,'');
      if(req.method()==='GET'){
        if(url.pathname==='/')return await route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local</title>'});
        if(url.pathname==='/favicon.ico')return await route.fulfill({status:204});
        assert.ok(assets.has(url.pathname),url.pathname);
        return await route.fulfill({contentType:'text/javascript',body:assets.get(url.pathname)});
      }
      assert.equal(req.method(),'POST');
      const p=req.postDataJSON(),path=url.pathname;
      let answer;
      if(path==='/local-compact')answer=await compact(p);
      else if(path==='/local-batch')answer=await batch(p);
      else if(path==='/rest/v1/rpc/start_game_play_v1')answer=await named(p);
      else if(path==='/rest/v1/rpc/start_faitofuraito_guest_play_v1')answer=await legacy(p);
      else assert.fail(path);
      events.push({path,p,answer});
      const wire=structuredClone(answer);
      if(path==='/local-compact')wire.rows[1][2]=0; // Wrong echoed mode after both SQL commits.
      await route.fulfill({json:wire});
    }catch(e){errors.push(String(e));await route.abort();}
  });
  const open=async (allocate,clock)=>{
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin+'/');
    await page.evaluate(async ({allocate,clock})=>{
      const {createRankingService}=await import('/ranking.js');
      const {createGuestStartBatch}=await import('/batch-guest-core.mjs');
      const {createGuestBatchStore}=await import('/batch-guest-store.mjs');
      const {createGuestStartLifecycle}=await import('/batch-guest-lifecycle.mjs');
      const {encodeGuestCompact,decodeGuestCompact}=await import('/guest-compact-wire.mjs');
      window.nowMs=clock;
      window.sent=[];
      const store=createGuestBatchStore(indexedDB);
      window.inspect=ids=>store.write(tx=>Promise.all(ids.map(id=>tx.get(id))));
      const core=createGuestStartBatch({store,allocate,drain:true,now:()=>nowMs,newToken:()=>crypto.randomUUID(),
        send:async (p,{signal})=>{
          const body=allocate?encodeGuestCompact(p):p;
          sent.push(nowMs);
          const response=await fetch(allocate?'/local-compact':'/local-batch',{method:'POST',signal,body:JSON.stringify(body)});
          const reply=await response.json();
          return allocate?decodeGuestCompact(body,reply):reply;
        }});
      window.failures=[];
      window.life=createGuestStartLifecycle({core,enabled:allocate,win:window,doc:document,now:()=>nowMs,
        setTimer:()=>0,clearTimer:()=>{},onError:e=>failures.push(String(e))});
      await life.wake();
      window.ids=[];
      window.svc=createRankingService({storage:localStorage,idFactory:()=>ids.shift(),now:()=>new Date(nowMs),
        supabaseUrl:location.origin,publishableKey:'fixture',stagedGuestStart:{
          accepts:()=>allocate,record:life.record,isCounted:life.isCounted}});
    },{allocate,clock});
    return page;
  };
  const a=await open(true,midnight-1);
  const ids=[normal,easy];
  await a.evaluate(async idsToUse=>{
    ids.push(...idsToUse);
    window.firstRun=svc.beginPlay({mode:'normal'});await life.wake();
    window.nowMs++;
    window.secondRun=svc.beginPlay({mode:'easy'});await life.wake();
  },ids);
  const wake=(page,at,exit=false)=>page.evaluate(async ([ms,exit])=>{
    window.nowMs=ms;await life.wake({exit});return sent;
  },[at,exit]);
  assert.deepEqual(await wake(a,midnight+59998),[]);
  assert.deepEqual(await wake(a,first),[first]);
  assert.equal(events.length,1);
  const {answer:ack}=events[0];
  assert.deepEqual(events[0].p,{p_version:version,p_rows:expected});
  assert.deepEqual(ack.rows.map(r=>[r[0],r[1],r[2],r[4]]),[[0,normal,0,false],[0,easy,1,false]]);
  assert.notEqual(ack.rows[0][3],ack.rows[1][3]);
  const held=await a.evaluate(ids=>inspect(ids),ids);
  assert.deepEqual(held.map(r=>[r.startId,r.playId,r.due,r.attempts,r.terminal]),ids.map(id=>[id,null,due,1,false]));
  assert.deepEqual(await a.evaluate(async()=>Promise.all([firstRun,secondRun].map(async h=>
    (await svc.finishPlay(h,{resultType:'retire',score:0})).state))),['queued','queued']);
  assert.deepEqual(await count(N),[1,0,0,1]);assert.deepEqual(await count(E),[1,0,0,1]);
  const b=await open(false,due-1);
  assert.deepEqual(await wake(b,due-1,true),[]);
  assert.equal(events.length,1);
  assert.deepEqual(await wake(b,due),[due]);
  assert.equal(events[1].path,'/local-batch');
  // Ordinary retry order is not part of the contract for equal deadlines.
  // Keep full matching by start ID on both sides, including canonical reply ID.
  const ordered=rows=>[...rows].sort((a,b)=>a.start_id.localeCompare(b.start_id));
  assert.deepEqual(ordered(events[1].p.p_receipts),ordered(expected.map(([start_id,m,play_day])=>
    ({start_id,game_slug:m?E:N,client_version:version,display_name:null,play_day}))));
  const replies=Object.values(events[1].answer.items);
  assert.equal(replies.length,ids.length);
  for(const [i,receipt] of events[1].p.p_receipts.entries()){
    assert.deepEqual([replies[i].play_id,replies[i].duplicate],[ack.rows.find(row=>row[1]===receipt.start_id)?.[3],true]);
  }
  const settled=await b.evaluate(ids=>inspect(ids),ids);
  assert.deepEqual(settled.map(r=>[r.startId,r.playId,r.due]),ids.map((id,i)=>[id,ack.rows[i][3],null]));
  assert.deepEqual(await a.evaluate(async()=>Promise.all([firstRun,secondRun].map(async h=>
    (await svc.finishPlay(h,{resultType:'retire',score:0})).counted))),[true,true]);
  assert.deepEqual(await wake(a,due+60000),[first]);
  assert.deepEqual(await a.evaluate(()=>failures),[]);
  await a.close();
  // On rollback new anonymous plays must use the legacy start, never the retained staged journal.
  const states=await b.evaluate(async ([other,guest])=>{
    ids.push(other,guest);
    const n=svc.beginPlay({mode:'normal',displayName:'なまえ'});
    await svc.retryPending();
    const g=svc.beginPlay({mode:'easy'});await svc.retryPending();
    return [svc.getPlayStatus(n)?.state,svc.getPlayStatus(g)?.counted,failures];
  },[other,guest]);
  assert.deepEqual(states,['started',true,[]]);
  assert.deepEqual(events.map(e=>e.path),['/local-compact','/local-batch','/rest/v1/rpc/start_game_play_v1','/rest/v1/rpc/start_faitofuraito_guest_play_v1']);
  assert.equal(events[3].p.p_start_id,guest);
  assert.deepEqual(errors,[]);
  const old={p_start_id:normal,p_game_slug:N,p_client_version:version};
  assert.equal((await legacy(old)).play_id,ack.rows[0][3]);
  assert.equal((await legacy({...old,p_game_slug:E})).reason,'start_id_conflict');
  assert.equal((await legacy({...old,p_start_id:other})).reason,'start_id_conflict');
  await assert.rejects(named({...old,p_display_name:'なまえ'}),err=>err.code==='PT409');
  assert.deepEqual(await count(N),[2,1,1,1]);
  assert.deepEqual(await count(E),[2,0,0,2]);
  await db.exec('reset role');
  assert.deepEqual(await rows('select start_id,game_slug,play_id,play_day::text,named from private.faitofuraito_batch_start_days_v1 order by game_slug desc'),
    expected.map(([start_id,m,play_day],i)=>({start_id,game_slug:m?E:N,play_id:ack.rows[i][3],play_day,named:false})));
  assert.deepEqual(await rows('select start_id,game_slug from private.game_play_sessions'),[{start_id:other,game_slug:N}]);
  console.log(engine+': 2 staged guests, 1 legacy guest, 1 named; original start IDs, canonical plays and JST days verified.');
}finally{await browser?.close();await db.close();}
