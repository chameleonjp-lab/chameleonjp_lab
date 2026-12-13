// Browser ranking adapters only, not gameplay or production. Local disposable PostgreSQL.
// Game gh-pages f15e17381dbce12952209cd50eaf7421b92d05bc, Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// node scripts/test-junglegym-receiver-browser.mjs <game directory> chromium|webkit
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium,webkit} from 'playwright';
import {PGlite} from '@electric-sql/pglite';

const [game,engine]=process.argv.slice(2);
assert.ok(game && ['chromium','webkit'].includes(engine));
const pins={
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "docs/chameleonjp-lab/sql/junglegym-ranking-v1.sql": "e95cef3d3cd7745e888ee752984370c5d9f97c32eb46dc16e00956b27da1e8ff",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095",
  "docs/chameleonjp-lab/sql/chinchiro-start-batch-v1.sql": "8786864c6e9a49ebfed9f6be0414555ea5871b0299c728b731f2be970e9e7dfb",
  "docs/chameleonjp-lab/sql/lab-start-receipt-jst-v1.sql": "b70bf6673403097cade7faed43ee656d5268c1d4e37732e9ec82733aa5fb49f4",
  "docs/chameleonjp-lab/sql/junglegym-start-batch-v1.sql": "629580e0d8df9890597eb5374533b825f697286d92afdda20969367e51a7f708",
  "assets/js/start-receipt-outbox.js": "69bc52bd75a1bcd1f2a93ffb47067e2425a1ffa3e4483c02236ea7539412010e",
  "assets/js/ranking.js": "70e546ffeb7f91f4397c94861826a739d63304620cb10e2b958afe3240f56481"
};
const sources=await Promise.all(Object.entries(pins).map(async ([path,sha])=>{
  const buf=await readFile(path.startsWith('assets/')?resolve(game,path):new URL('../'+path,import.meta.url));
  assert.equal(createHash('sha256').update(buf).digest('hex'),sha,path);
  return buf.toString('utf8');
}));
const [outbox,ranking]=sources.slice(-2);
const origin='https://jungle-receiver.invalid';
const off=ranking.replace(/const endpoint = .*;/,"const endpoint = '"+origin+"/rpc/';")
  .replace(/const publicKey = .*;/,"const publicKey = 'fixture';")
  // Expose only an awaitable handle to the existing 5s pump. No fabricated records.
  .replace('  bindBatchPump();\n  window.JungleRanking', '  bindBatchPump();\n  window.tick=pump;\n  window.JungleRanking');
assert.ok(!off.includes('.supabase.co')&&!off.includes('sb_publishable_')&&off.includes('window.tick=pump'));
assert.match(off,/const batchDiagnosticsEnabled = false;/);
assert.equal(off.split('const batchEnabled = false;').length,2);
const staged=off.replace('const batchEnabled = false;', 'const batchEnabled = true;');
const db=await PGlite.create();
const q=async(s,args=[])=>(await db.query(s,args)).rows;
const one=async(s,args)=>(await q(s,args))[0];
const modes=['normal','hard','oni_hard'];
const begin='junglegym_start_batch_v1',finish='junglegym_finish_v1';
const count=async()=>one('select total_play_count::int as starts,player_count::int as players from public.junglegym_stats_v1()');
const board=async mode=>q('select display_name,score from public.junglegym_board_v1($1,0,30)',[mode]);
const batch=async p=>(await one('select public.junglegym_start_batch_v1($1,$2,$3,$4,$5,$6,$7) as ack',
  [p.p_producer_id,p.p_mode,p.p_from,p.p_run_ids,p.p_player_keys,p.p_names,p.p_days])).ack;
const score=async p=>(await one('select public.junglegym_finish_v1($1,$2,$3) as ack',[p.p_run_id,p.p_player_key,p.p_score])).ack;
let browser;
try {
  // Same catalog shell as scripts/test-junglegym-start-batch.mjs; no diagnostics extension.
  let support=sources[0];
  support=support.replace('create table jungle_gym_ranking.runs(started_at timestamptz);','')
    .replace('create schema jungle_gym_ranking;','')
    .replace('create table jungle_gym_ranking.bests(display_name text);','')
    .replace(/create function public\.junglegym_stats_v1\(\) returns table\(total_play_count bigint\)\n *language sql as \$\$ select 0::bigint \$\$;/,'');
  await db.exec(support);
  await db.exec(`alter table public.games add column title text,add column game_url text,
    add column description text,add column share_text text,add column display_order integer,
    add column release_date date,add column submission_mode text,add column top_ranking_type text,
    add column score_order text,add column score_unit text,add column score_scale integer,
    add column score_decimals integer,add column score_label text,add column first_score_label text,
    add column best_score_label text,add column score_min integer,add column score_max integer`);
  for (const sql of sources.slice(1,-2)) await db.exec(sql);
  assert.equal((await one('select count(*)::int n from jungle_gym_ranking.batch_policy_v1 where accepting')).n,0);
  for (const mode of modes) assert.equal((await one('select jungle_gym_ranking.set_batch_accepting_v1($1,true) ok',[mode])).ok,true);
  await db.exec("update jungle_gym_ranking.batch_policy_v1 set first_play_day='2025-12-31'; set role anon;");
  const t=Date.parse('2025-12-31T23:59:59+09:00');
  const times=[t,t+2000,t+3000],days=['2025-12-31','2026-01-01','2026-01-01'];
  const names=['甲','乙','丙'],points=[123,456,789];
  const first=t+120000,second=t+182000;
  const runs=[],packets=[],scores=[];
  const makePacket=(r,i,producer)=>({p_producer_id:producer,p_from:1,p_run_ids:[r.p_run_id],
    p_days:[days[i]],p_player_keys:[r.p_player_key],p_names:[names[i]],p_mode:modes[i]});
  const makeScore=(r,i)=>({p_run_id:r.p_run_id,p_player_key:r.p_player_key,p_score:points[i]});
  browser=await (engine==='webkit'?webkit:chromium).launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const errors=[],calls=[];
  await ctx.routeWebSocket('**/*',ws=>{errors.push('socket');return ws.close()});
  await ctx.addInitScript(at=>{
    window.clock=at;Date.now=()=>window.clock;
    const schedule=window.setInterval.bind(window);
    window.setInterval=(fn,n,...args)=>n===5000?0:schedule(fn,n,...args);
    const send=window.fetch.bind(window);
    window.sent=[];
    window.fetch=(url,opt)=>{
      window.sent.push([Date.now(),opt.body]);
      return send(url,opt);
    };
  },t);
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    try {
      assert.equal(u.origin,origin);
      if(req.method()==='GET'){
        if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
        assert.ok(['/staged','/off'].includes(u.pathname));
        return route.fulfill({contentType:'text/html',body:'<!doctype html><script>'+outbox+
          '</script><script>'+(u.pathname==='/staged'?staged:off)+'</script>'});
      }
      assert.equal(req.method(),'POST');
      assert.equal(req.headers().apikey,'fixture');
      const rpc=u.pathname.slice(5),body=req.postDataJSON();
      assert.ok([begin,finish].includes(rpc));
      assert.equal(u.href,origin+'/rpc/'+rpc);
      const initial=rpc===begin&&!calls.some(c=>c[1].p_mode===body.p_mode);
      calls.push([rpc,body]);
      if(initial&&body.p_mode==='hard')return route.fulfill({status:429,headers:{'Retry-After':'180'},body:''});
      const ack=rpc===begin?await batch(body):await score(body);
      if(rpc===begin)assert.deepEqual([ack.status,ack.accepted_through],['accepted',1]);
      else assert.equal(ack,true);
      if(initial&&body.p_mode==='normal')return route.fulfill({status:503,headers:{'Retry-After':'120'},body:''});
      return route.fulfill({json:ack});
    } catch(e){errors.push(String(e));return route.abort()}
  });
  const open=async path=>{
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(String(e)));
    await p.goto(origin+path);
    await p.evaluate(()=>window.tick());
    return p;
  };
  const state=(p,mode)=>p.evaluate(async mode=>{
    const read=r=>new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
    const db=await read(indexedDB.open('jungle_gym_tag_batch_v2:'+mode));
    try{
      const tx=db.transaction(['meta','entries']);
      return await Promise.all([read(tx.objectStore('meta').get('s')),read(tx.objectStore('entries').getAll())]);
    }finally{db.close()}
  },mode);
  const pending=p=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('jungle_gym_tag_batch_v2:')&&k.endsWith(':finish')).sort());
  const tick=(p,at)=>p.evaluate(async at=>{window.clock=at;await window.tick();return window.sent},at);
  const a=await open('/staged');
  for(const [i,mode] of modes.entries()){
    const [run,ok]=await a.evaluate(async ([mode,name,value,time])=>{
      window.clock=time;
      const run=JungleRanking.start(mode,name);
      return [run,await JungleRanking.finish(run,value)];
    },[mode,names[i],points[i],times[i]]);
    assert.deepEqual(errors,[]);
    assert.deepEqual([run.batchV2,run.p_mode,run.p_display_name,ok],[true,mode,names[i],i===2]);
    const [m,e]=await state(a,mode);
    assert.deepEqual([m.last,m.ack,m.due],[1,i===2?1:0,[first,second,0][i]]);
    assert.deepEqual(e.map(x=>[x.id,x.seq,x.day]),[[run.p_run_id,1,days[i]]]);
    runs.push(run);packets.push(makePacket(run,i,m.producer));scores.push(makeScore(run,i));
  }
  assert.equal(new Set(packets.map(p=>p.p_producer_id)).size,3);
  assert.equal(new Set(runs.map(r=>r.p_run_id)).size,3);
  assert.equal(new Set(runs.map(r=>r.p_player_key)).size,1);
  const key=i=>'jungle_gym_tag_batch_v2:'+runs[i].p_run_id+':finish';
  assert.deepEqual(await pending(a),[key(0),key(1)].sort());
  assert.deepEqual(calls,[...packets.map(p=>[begin,p]),[finish,scores[2]]]);
  assert.deepEqual(await count(),{starts:2,players:1});
  assert.deepEqual(await board('normal'),[]);
  assert.deepEqual(await board('hard'),[]);
  assert.deepEqual(await board('oni_hard'),[{display_name:names[2],score:points[2]}]);
  await a.close();
  const b=await open('/off');
  const expected=[];
  for(const [i,due] of [first,second].entries()){
    assert.deepEqual(await tick(b,due-1),expected);
    expected.push([due,JSON.stringify(packets[i])],[due,JSON.stringify(scores[i])]);
    assert.deepEqual(await tick(b,due),expected);
    assert.deepEqual(errors,[]);
    assert.deepEqual(calls.slice(-2),[[begin,packets[i]],[finish,scores[i]]]);
    assert.deepEqual(await pending(b),i?[]:[key(1)]);
    assert.deepEqual(await count(),{starts:2+i,players:1});
  }
  assert.deepEqual(await tick(b,second+120000),expected);
  assert.equal(calls.length,8);
  for(const mode of modes){
    const [m]=await state(b,mode);
    assert.deepEqual([m.last,m.ack,m.due,m.failures],[1,1,0,0]);
  }
  await ctx.close();
  assert.deepEqual(errors,[]);
  // Same player cannot alias a receipt into another mode or change a saved result.
  const existing=async mode=>(await one('select public.junglegym_start_v1($1,$2,$3,$4) ok',
    [runs[0].p_run_id,runs[0].p_player_key,mode,names[0]])).ok;
  assert.equal(await existing('normal'),true);
  assert.equal(await existing('hard'),false);
  assert.equal((await batch({...packets[0],p_mode:'hard'})).reason,'receipt_conflict');
  assert.equal(await score({...scores[0],p_player_key:crypto.randomUUID()}),false);
  assert.equal(await score({...scores[1],p_score:457}),false);
  assert.deepEqual(await count(),{starts:3,players:1});
  for (const [i,mode] of modes.entries()) {
    assert.deepEqual(await board(mode),[{display_name:names[i],score:points[i]}]);
  }
  await db.exec('reset role');
  const slots=await q('select mode,producer_id,slot::int,run_id,play_day::text from jungle_gym_ranking.batch_slots_v1');
  assert.equal(slots.length,3);
  for(const [i,p] of packets.entries()){
    assert.deepEqual(slots.find(s=>s.mode===p.p_mode),{mode:p.p_mode,producer_id:p.p_producer_id,
      slot:1,run_id:runs[i].p_run_id,play_day:days[i]});
  }
  const plays=async (lo,hi)=>(await one("select coalesce(sum(play_count),0)::int as n from lab_ranking_private.game_plays_between($1,$2) where game_slug='junglegym_onigokko'",[lo,hi])).n;
  assert.equal(await plays('2025-12-31T00:00:00+09','2026-01-01T00:00:00+09'),1);
  assert.equal(await plays('2026-01-01T00:00:00+09','2026-01-02T00:00:00+09'),2);
  assert.equal(await plays('2025-12-31T00:00:00+09','2099-01-01T00:00:00+09'),3);
  console.log(engine+': Jungle Gym, 3 starts / 1 player / 3 named modes, JST 1+2, no cross-mode replay');
}finally{await browser?.close(); await db.close()}
