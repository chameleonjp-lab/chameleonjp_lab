// Offline contract probe, Node 24+: node scripts/test-paripari-receiver-browser.mjs <local-paripari> chromium|webkit
// claude/paripari-game-spec-2dc0tr 87bb4968095bbaaf2143ab3979a6dd2421df94db / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// No checkout, server, credentials, deploy, production RPC or release flag change.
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
  "scripts/fixtures/start-cutover-decisions.sql": "4dc4cedd9f6f6be760355ac63736bbc38d9bc6655e19ad8cb0a6703d376769a7",
  "play-start-backup.mjs": "68da1e20c8876856b939cdb010b097002be8e647f634bd0e343516c4392f3ef5",
  "play-start-batch.mjs": "fb9cfe96b46fdad6306b242e5701f0a28442cde437065783c5e64b5edf76d4aa",
  "play-start.js": "09e071c3a4531414871286fc531e19e44263128d77d72ac1582c86e7a90f0eba",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "docs/chameleonjp-lab/sql/20260828015126_ranking_submission_contract_v1.sql": "47dd0a56623ff4c9a0168daa1385d166e9e6e8ea46ddcb00018c5813a099881b",
  "docs/chameleonjp-lab/sql/20260829065129_ranking_start_idempotency_v1.sql": "f3027af3dd6cb59bc7dcaa425c199724125b19befd49b7a945997946b8332f2c",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095",
  "game/src/js/play-start-handoff.js": "71a03eff006e4aae293d1c6b529405e7144647ae6bf577aec6329cf0eab54686",
  "game/src/js/play-start-recovery.js": "56d054f94d125146b8880934dd7fbcc814dbeca3698e8f426405c612e3ed6233",
  "game/src/js/ranking.js": "008a809ebdc3dd708c1d2e87b890e90c3fdad9cfa101b7a50df230a91004d06a",
  "game/src/js/outbox.js": "42fb856fb29182022e59bd7a645c2d7063046562418d67cbe3f6ca9a1d8a07ea",
  "docs/chameleonjp-lab/staged/dual-start-cutover/hold-unsafe-enrollment.sql": "f35b9f7fd3250b4cc3b5ae6e631ce68b3651555ac6a376390592a7fd45bd1b32",
  "game/src/js/config.js": "7f83fc3fc1f0604f27b7c3293030c8b27c4e8c1b500326a9465b96e1d52a06fd",
  "game/src/js/result.js": "f559fc4ebbb76fe6466bec1e3399bfa906196d7db7f52e3e6b1cf20cf3e57f5a"
};
assert.ok(process.argv[2], 'supply the local Paripari root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}

const origin='https://paripari.invalid',home=origin+'/paripari/',api=origin+'/isolated/rpc/';
const modules=new Map();
for(const file of Object.keys(pins).filter(f=>/\.m?js$/.test(f))){
 const src=files[file].replaceAll('https://chameleonjp-lab.github.io',origin)
   .replaceAll('https://chameleonjp.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api)
   .replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated');
 assert.doesNotMatch(src,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
 modules.set(file.startsWith('game/')?home+file.slice(5):origin+'/chameleonjp_lab/'+file,src);
}
assert.ok(files['play-start.js'].includes('const BATCH_MODES = Object.freeze({});'));
const legacy='lab_record_play_start_v1',start='start_game_play_v1',
 finish='finish_game_play_v1',score='submit_score_idempotent_v1',slug='paripari';
const calls=new Map([
 [legacy,'p_play_id p_game_slug'],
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
  await db.exec(`insert into public.games(game_slug,is_active,submission_mode,score_order,score_min,score_max,score_scale,score_decimals)
    values ('paripari',true,'shared','desc',0,2147483647,1,0)`);
  const day=await scalar("select (statement_timestamp() at time zone 'Asia/Tokyo')::date::text");
  const edge=Date.parse(day+'T00:00:00+09:00');
  const total=()=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const board=()=>rows('select display_name,best_score,play_count::int from public.game_scores where game_slug=$1 order by display_name',[slug]);
  assert.equal(await total(),0);

  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const events=[],errors=[],of=name=>events.filter(e=>e.name===name);
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    try{
      if(req.method()==='GET'){
        if(url===home)return await route.fulfill({contentType:'text/html',body:'<!doctype html><title>isolated</title>'});
        const path=url.replace(/\?handoff=paripari-v1-\d+$/,'');
        if(modules.has(path))return await route.fulfill({contentType:'text/javascript',body:modules.get(path)});
      }
      const name=url.slice(api.length);
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      events.push({name,body,reply});
      if(name===score&&of(score).length===1)return await route.abort(); // committed; lose only the ACK
      return await route.fulfill({json:reply});
    }catch(e){errors.push(String(e));await route.abort().catch(()=>{});}
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(({edge,api})=>{
    window.at=edge-1;Date.now=()=>window.at;Math.random=()=>0;
    // Hold the common lane across reload; the injected ranking RPC uses the local router.
    window.allowCommon=false;
    Object.defineProperty(navigator,'onLine',{get:()=>window.allowCommon});
    const send=window.fetch.bind(window);
    window.fired=[];
    window.fetch=(url,opts)=>{
      if(String(url).endsWith('lab_record_play_start_v1'))fired.push(Date.now());
      return send(url,opts);
    };
    window.rpc=async(name,body)=>(await fetch(api+name,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).json();
    window.setup=async()=>{
      window.r=await import(location.origin+'/paripari/src/js/ranking.js');
      window.out=await import(location.origin+'/paripari/src/js/outbox.js');
      window.counter=(await import(location.origin+'/paripari/src/js/play-start-handoff.js')).createPlayStartHandoff(window);
      window.local=id=>JSON.parse(localStorage.getItem('paripari:play-start-handoff:v1:'+id));
      window.retained=id=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id));
      window.gate=()=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2'));
      window.wake=t=>{window.at=t;window.dispatchEvent(new Event('online'))};
    };
  },{edge,api});
  await page.goto(home);
  const {player,guest,result,pending}=await page.evaluate(async edge=>{
    await setup();
    const player=r.createRun('Pari'),guest=r.createRun('');
    const begin=run=>{const res=r.startRun(run,rpc);counter.record(run.startId);return res};
    await begin(player);
    const {rankForScore}=await import(location.origin+'/paripari/src/js/config.js');
    const result={score:4321,best:4321,isBest:true,practiceDone:false,rank:rankForScore(4321),maxCombo:7,perfectRate:60,tier:1};
    try{await r.submitSavedResult(localStorage,player,result,rpc);throw Error('lost ACK accepted')}
    catch(e){if(!(e instanceof TypeError))throw e}
    window.at=edge;
    await begin(guest);
    await r.submitSavedResult(localStorage,guest,result,rpc);
    return {player,guest,result,pending:out.readOutbox(localStorage)};
  },edge);
  const ids=[player.startId,guest.startId];
  assert.deepEqual(pending,[{run:player,result}]);
  assert.deepEqual(events.map(e=>e.name),[start,finish,score]);
  assert.equal(of(score)[0].reply[0].was_duplicate,false);
  await page.reload();
  await page.evaluate(async edge=>{window.at=edge;await setup()},edge);
  assert.deepEqual(await page.evaluate(ids=>ids.map(local),ids),[edge-1,edge].map(startedAt=>({startedAt,legacyAttempted:false})));
  assert.deepEqual(await page.evaluate(async()=>{
    const [{run,result}]=out.readOutbox(localStorage);
    const {validSnapshot}=await import(location.origin+'/paripari/src/js/result.js');
    if(!validSnapshot({run,result}))throw Error('not replayable');
    await r.submitSavedResult(localStorage,run,result,rpc);
    return out.readOutbox(localStorage);
  }),[]);
  assert.deepEqual(events.map(e=>e.name),[start,finish,score,start,finish,score]);
  for(const name of [start,finish,score])assert.deepEqual(of(name)[1].body,of(name)[0].body);
  assert.equal(of(start)[1].reply.duplicate,true);
  assert.equal(of(finish)[1].reply.duplicate,true);
  assert.equal(of(score)[1].reply[0].was_duplicate,true);
  const proof=of(start)[0].reply.play_id;
  assert.equal(new Set([...ids,proof,player.submissionId]).size,4);
  assert.deepEqual(await rows(`select g.start_id,s.play_id,s.submission_id,s.score from private.game_play_sessions g
    join public.score_runs s using(play_id) where g.game_slug=$1`,[slug]),
    [{start_id:player.startId,play_id:proof,submission_id:player.submissionId,score:4321}]);

  await page.evaluate(async()=>{window.allowCommon=true;await counter.flush()});
  await page.waitForFunction(ids=>ids.every(id=>!local(id)&&retained(id)),ids);
  const initial=await page.evaluate(ids=>ids.map(retained),ids);
  assert.deepEqual(initial,ids.map((id,i)=>({id,slug,mode:'default',time:edge-1+i})));
  assert.deepEqual(await page.evaluate(()=>gate()),{due:edge+60000,attempts:0,initial:true});
  // Original UUIDs are sent separately, oldest first. No mode is enrolled.
  for(const [i,id] of ids.entries()){
    const due=edge+(i+1)*60000;
    await page.evaluate(t=>wake(t-1),due);
    assert.equal(await page.evaluate(()=>fired.length),i);
    await page.evaluate(t=>wake(t),due);
    await page.waitForFunction(id=>retained(id)?.itemAttempts===1,id);
    assert.deepEqual(of(legacy)[i],{name:legacy,body:{p_game_slug:slug,p_play_id:id},reply:false});
    assert.equal(await page.evaluate(()=>gate().due),due+60000);
  }
  assert.deepEqual(await page.evaluate(()=>fired),[edge+60000,edge+120000]);
  await page.reload();
  await page.evaluate(()=>setup());
  for(const [i,item] of (await page.evaluate(ids=>ids.map(retained),ids)).entries())
    assert.deepEqual(item,{...initial[i],itemAttempts:1,retryNotBefore:edge+(i+3)*60000});
  await ctx.close();
  assert.deepEqual(errors,[]);
  // Negative control on disposable DB only: snapshot includes the ranked game.
  // The same actual UUIDs cannot be safely added afterwards, despite individually idempotent RPCs.
  assert.equal(await total(),1);
  const enable="select private.enable_lab_counted_starts_v1('paripari')";
  const credit=id=>scalar("select public.lab_record_play_start_v1($1,'paripari')",[id]);
  await db.exec('begin');
  try{
    assert.equal(await scalar(enable),true);
    for(const id of ids){
      assert.equal(await credit(id),true);
      assert.equal(await credit(id),true);
    }
    assert.equal(await total(),3,'two physical starts plus one unwanted cross-source credit');
  }finally{await db.exec('rollback');}
  assert.equal(await total(),1);
  await db.exec(files['docs/chameleonjp-lab/staged/dual-start-cutover/hold-unsafe-enrollment.sql']);
  assert.equal(await scalar(enable),false);
  assert.equal(await scalar("select private.set_lab_play_batch_v1('paripari',true)"),false);
  for(const id of ids)assert.equal(await credit(id),false);
  assert.equal(await total(),1);
  assert.deepEqual(await board(),[{display_name:'Pari',best_score:4321,play_count:1}]);
  // #177 projection only. Nothing here credits a live receiver or clears a client receipt.
  // Observe the original device time from the retained envelope, not rank acceptance time.
  // The name/guest association is known to this controlled test driver, NOT present on the V1 wire.
  const packet=initial.map((p,i)=>({id:p.id,slug:p.slug,mode:p.mode,ms:p.time,
    source:i?'guest':'named',play:i?null:proof,submission:i?null:player.submissionId}));
  const [ranked,unproven]=packet;
  const jst=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
  assert.notEqual(jst(ranked.ms),jst(unproven.ms));
  for(const {body} of of(legacy))assert.deepEqual(Object.keys(body).sort(),['p_game_slug','p_play_id']);
  const classify=files['scripts/fixtures/start-cutover-decisions.sql'];
  await db.exec('begin');
  try {
    await db.exec(`
      create temporary table migration_authority (
        id uuid primary key, slug text not null, day date not null,
        disposition text not null check(disposition in ('baseline','new','waiting')));
      create temporary table migration_settled (
        id uuid primary key, slug text not null, day date not null, credited boolean not null);
      create temporary table trusted (
        id uuid primary key,slug text not null,mode text not null,ms bigint not null,
        source text not null,play uuid,submission uuid,
        day date generated always as ((to_timestamp(ms/1000.0) at time zone 'Asia/Tokyo')::date) stored);
      create temporary view matched_rank as
        select t.id,t.slug,t.day from trusted t
        join private.game_play_sessions s on (s.start_id,s.game_slug,s.play_id,s.submission_id)
            =(t.id,t.slug,t.play,t.submission)
        join public.score_runs r on (r.game_slug,r.play_id,r.submission_id,r.normalized_name,r.score,r.client_version)
            =(s.game_slug,s.play_id,s.submission_id,s.normalized_name,s.score,s.client_version)
        join public.game_scores b on (b.game_slug,b.normalized_name,b.best_score)=(s.game_slug,s.normalized_name,s.score)
        where t.slug='paripari' and t.mode='default' and t.source='named' and b.play_count=1
          and s.result_type='game_over' and s.ranking_score=r.score
          and not exists(select from private.lab_counted_starts_v1 c where c.play_id=t.id);
    `);
    const attest=e=>db.query('insert into trusted values ($1,$2,$3,$4,$5,$6,$7,default)',
      [e.id,e.slug,e.mode,e.ms,e.source,e.play,e.submission]);
    // Complete one-player snapshot in this fixture only. No inference from an unmatched UUID.
    await attest(ranked);
    assert.equal(await scalar("select count(*)::int from matched_rank"),1);
    for(const table of ['private.game_play_sessions','public.score_runs','public.game_scores'])
      assert.equal(await scalar('select count(*)::int from '+table+' where game_slug=$1',[slug]),1);
    assert.equal(await scalar("select count(*)::int from public.game_play_events where game_slug=$1",[slug]),0);
    await db.exec("insert into migration_authority select id,slug,day,'baseline' from matched_rank");
    const decide=async list=>{
      const input=[];
      for(const p of list){
        const [{same}={}]=await rows(`select (slug,mode,ms,source,play,submission) is not distinct from
          ($2::text,$3::text,$4::bigint,$5::text,$6::uuid,$7::uuid) as same from trusted where id=$1`,
          [p.id,p.slug,p.mode,p.ms,p.source,p.play,p.submission]);
        if(same===false)return 'conflict'; // no partial settlement on a changed envelope
        input.push({id:p.id,slug:p.slug,day:jst(p.ms)});
      }
      return Object.fromEntries((await rows(classify,[JSON.stringify(input)])).map(v=>[v.id,v.outcome]));
    };
    assert.deepEqual(await decide([unproven,ranked,ranked]),{[ranked.id]:'already-covered',[unproven.id]:'hold'});
    assert.equal(await scalar('select count(*)::int from migration_settled'),1);
    for(const change of [{ms:ranked.ms-1},{ms:unproven.ms},{play:ranked.id},{submission:proof},{source:'guest'},{mode:'practice'}])
      assert.equal(await decide([{...ranked,...change}]),'conflict');
    // Additional hypothetical proof from a trusted independent ledger. A real
    // guest claim alone, or no matching rank, must never create this authority.
    // Fixture-only attestation. In release this decision is missing; stop above.
    await attest(unproven);
    assert.deepEqual(await decide([unproven]),{[unproven.id]:'hold'});
    const allowGuest=()=>db.query(`insert into migration_authority select id,slug,day,'new' from trusted t
      where id=$1 and source='guest' and slug='paripari' and mode='default' and play is null and submission is null
      and not exists(select from private.game_play_sessions s where s.start_id=t.id or s.play_id=t.id)
      and not exists(select from private.lab_counted_starts_v1 c where c.play_id=t.id)`,[unproven.id]);
    await db.exec('savepoint contradictory_guest');
    const late=await scalar("select public.start_game_play_v1($1,'Late','paripari',$2)",[unproven.id,player.clientVersion]);
    assert.equal(late.accepted,true);
    await allowGuest();
    assert.deepEqual(await decide([unproven]),{[unproven.id]:'hold'});
    await db.exec('rollback to savepoint contradictory_guest');
    await allowGuest();
    assert.deepEqual(await decide(packet),{[ranked.id]:'already-covered',[unproven.id]:'added'});
    assert.deepEqual(await decide([unproven,ranked,unproven]),{[ranked.id]:'already-covered',[unproven.id]:'already-credited'});
    assert.equal(await decide([{...unproven,ms:unproven.ms+1}]),'conflict');
    const receipts=()=>rows(`select t.id,t.slug,t.mode,t.ms::float8 as ms,t.source,t.play,t.submission,m.day::text,m.credited
      from migration_settled m join trusted t using (id,slug,day) order by t.ms`);
    assert.deepEqual(await receipts(),packet.map((p,i)=>({...p,day:jst(p.ms),credited:i===1})));
    assert.equal(await total()+await scalar('select count(*)::int from migration_settled where credited'),2);
  }finally{await db.exec('rollback')}
  assert.equal(await total(),1);
  assert.equal(await scalar('select count(*)::int from private.lab_counted_start_modes_v1 where game_slug=$1',[slug]),0);
  console.log(engine+': 2 start IDs, 1 named result; unsafe baseline 3, guarded enrollment blocked; guest pending, not counted; separate #177 shadow only: proven rank +0, unproven held, hypothetical verified guest +1, repeat +0');
}finally{await browser?.close();await db.close()}
