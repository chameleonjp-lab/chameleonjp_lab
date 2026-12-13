// node scripts/test-hima-receiver-browser.mjs <himatubushi> chromium|webkit before|after
// Main 50f34b5075be728a3ee8ede7ae66486102dae3fa, Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: b4d023220d0ae4b97d15edce22d2f030b74d4188.
// Runtime HTML. Manual countdown ticks + RAF, injected off-board ball to trigger loss.
// Suppress image export. Real module + SQL with an SDK shim and no external traffic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';
const engine=process.argv[3];
assert.ok(engine==='chromium'||engine==='webkit','unsupported test engine');
assert.ok(['before','after'].includes(process.argv[4]));
const after=process.argv[4]==='after';
const pins={
  "game/index.html":after?'627e7817ed9181a8745467ddbb672200b44c5592498d0e387c6f57eba8ac6331':'320411f817e9bf63209c1d4873aa5dc87d00c21ecc06823148f2a13afa3439e1',
  "play-start.js": "09e071c3a4531414871286fc531e19e44263128d77d72ac1582c86e7a90f0eba",
  "play-start-backup.mjs": "68da1e20c8876856b939cdb010b097002be8e647f634bd0e343516c4392f3ef5",
  "play-start-batch.mjs": "fb9cfe96b46fdad6306b242e5701f0a28442cde437065783c5e64b5edf76d4aa",
  "scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "scripts/fixtures/mojisu-start-batch.sql": "c2b79740114ddeac737a2f378938bebabcf57c36e4f69fcb86e160b65c9cb5bc",
  "scripts/fixtures/common-score-receipt.sql": "f0cfcde61998026bb5e304d8414b34b5165ac52f9189eed7db3663b4bbcf891c",
  "docs/chameleonjp-lab/sql/common-score-receipt-v1.sql": "c315fbeb7f10ade05737cdd69f0b9d90dd59c2bf8552f0992365e02d1cbcb949",
  "docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql": "08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7",
  "docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql": "95063f2cbea2610b1066245187a2ccfc63868f1cf6e9d5b81e3e21e792de7095"
};
assert.ok(process.argv[2], 'supply the local Hima root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://puzzle.invalid',home=origin+'/himatubushi/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
const modules=new Map();
const off='const BATCH_MODES = Object.freeze({});';
assert.equal(files['play-start.js'].split(off).length,2);
for(const [path,source] of Object.entries(files)){
  if(!/\.m?js$/.test(path))continue;
  const js=source.replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
    .replace(/https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\//g,api).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'isolated-fake-credential-never-forward');
  assert.doesNotMatch(js,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);
  modules.set(path.startsWith('game/')?home+path.slice(5):shared+path,js);
}
const raw=files['game/index.html'];
const game=raw.replace('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>','')
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://twitter.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-puzzle-only');
assert.doesNotMatch(game,/cdn\.jsdelivr|supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='nayuta_no_himatsubushi',legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_game_slug p_play_day p_total'],
  [score,'p_display_name p_game_slug p_score p_client_version']]);
const db=await PGlite.create();
const rows=async(q,v)=>(await db.query(q,v)).rows;
const scalar=async(q,v)=>Object.values((await rows(q,v))[0]??{})[0];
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
  for(const f of ['lab-batch-foundation','mojisu-start-batch'])await db.exec(files['scripts/fixtures/'+f+'.sql'].replace('drop table private.game_play_sessions;',''));
  const fixture=files['scripts/fixtures/common-score-receipt.sql'];
  const pos=fixture.indexOf('CREATE OR REPLACE FUNCTION public.submit_score_unverified');
  assert.ok(pos>0);
  await db.exec(fixture.slice(pos));
  for(const p of ['common-score-receipt-v1.sql','lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
    '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])await db.exec(sql(p));
  const [{today,yesterday}]=await rows("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) a");
  const edge=Date.parse(today+'T00:00:00+09:00');
  await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','desc')",[slug]);
  await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
  const total=()=>scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug]);
  const range=day=>scalar(`select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2`,[day,slug]);
  assert.equal(await total(),0);

  const request={p_display_name:'A',p_game_slug:slug,p_score:0,p_client_version:'himatsubushi-ranking-v1'};
  const prefix='hima-start-handoff:v1:',first=edge-1000,next=edge+2000;

  const instrumented=game
    .replace('countdownTimer=setInterval(', 'countdownTimer=window.captureTick(')
    .replaceAll('requestAnimationFrame(loop)','window.captureFrame(loop)')
    .replace('function prepareResultImage(){','function prepareResultImage(){return;')
    .replace('wireStartControls();',`window.hima={
        state:()=>[view,gameState,blocks.length,playGeneration,onlineDisplay.sync],
        fall:()=>{balls[0].y=H+100;balls[0].vy=1},
        settle:()=>himaHandoff.pump()
      };wireStartControls();`);
  modules.set(shared+'play-start.js',modules.get(shared+'play-start.js')+'\nwindow.readiness=()=>startupJournalChecked&&!legacyBusy;');
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);

  const reads=[];
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:instrumented});
        if(modules.has(file)){
          const js=modules.get(file);
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&(url===api+'get_best_score_ranking'||url===api+'get_first_try_ranking')){reads.push(req.postDataJSON());return await r.fulfill({json:[]})}
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});


      if((name===score||name===legacy)&&of(name).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});

    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    const nativeRemove=Storage.prototype.removeItem;
    window.blockCache=true;
    Storage.prototype.removeItem=function(k){
      if(blockCache&&k==='hima-tsu-bushi-current-game')throw new DOMException('cache blocked','SecurityError');
      return nativeRemove.call(this,k);
    };
    window.captureTick=(fn,n)=>{if(n!==1000)throw Error('tick');window.step=fn;return 0};
    window.captureFrame=fn=>{window.frame=()=>fn(performance.now()+16);return 0};
    window.supabase={createClient:()=>({rpc:async(fn,body)=>{
      const r=await fetch('/rest/v1/rpc/'+fn,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      return r.ok?{data:await r.json()}:{error:new Error('lost ACK')};
    }})};
    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^hima-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
        marks.push({key:k,id:k.split(':').pop(),...JSON.parse(v)});
      return save.call(this,k,v);
    };
    window.fired=[];
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
  });
  const page=await ctx.newPage();
  let denied=0;
  page.on('pageerror',e=>{if(!after&&e.message.includes('cache blocked'))denied++;else errors.push(String(e))});
  const act=f=>page.evaluate(f);
  const read=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
  async function poll(check,label){
    const until=Date.now()+12500;
    while(Date.now()<until){
      let timer;
      try{
        const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('hung '+label)),Math.max(1,until-Date.now()))});
        if(await Promise.race([check(),stop]))return;
      }finally{clearTimeout(timer)}
      await new Promise(r=>setTimeout(r,20));
    }
    throw Error('timeout waiting for '+label+'; '+errors.join(','));
  }


  await page.goto(home+'?t='+first);
  const click=id=>page.evaluate(id=>document.getElementById(id).click(),id);
  const state=()=>act(()=>hima.state());
  const receipts=()=>act(()=>marks);
  await act(()=>{document.getElementById('playerNameInput').value='A'});
  await click('startGameButton');
  if(!after){
    await poll(()=>denied===1,'old cache failure');
    assert.equal((await state())[0],'home');assert.deepEqual(await receipts(),[]);
    // Continue the remaining controls on the original with cache access restored.
    await act(()=>{window.blockCache=false});
    await click('startGameButton');
  }
  await poll(async()=>(await state())[1]==='countdown','board setup');
  const retry='chameleonjp-lab:play-start-legacy-retry:v2';
  const shadow='chameleonjp-lab:play-start-retained:v2:';
  const ids=[];
  async function begin(t){
    await page.evaluate(t=>{window.at=t;step();step();step()},t);
    assert.deepEqual((await state()).slice(0,3),['game','playing',200]);
    assert.equal((await receipts()).length,ids.length);
    await act(()=>{frame();frame()});
    const marks=await receipts();
    assert.equal(marks.length,ids.length+1);
    const {id}=marks.at(-1);
    assert.deepEqual(marks.at(-1),{id,key:prefix+id,startedAt:t,legacyOwned:true});
    ids.push(id);
    await act(async()=>{await hima.settle();await hima.settle()});
    await poll(async()=>!await read(prefix+id)&&(await read(shadow+id))?.time===t&&await act(()=>window.readiness?.()),'legacy promotion');
  }
  await begin(first);
  await click('pauseButton');await click('resumeButton');await act(()=>frame());
  assert.equal((await receipts()).length,1);
  await click('pauseButton');await click('toScoreButton');
  assert.equal((await state())[0],'score');assert.equal(of(score).length,0);
  await click('restartButton');await begin(next);
  await act(()=>{hima.fall();frame()});
  await poll(async()=>(await state())[4]==='failed','lost score response');
  assert.deepEqual(of(score).map(r=>r.body),[request]);
  await click('rankingReloadButton');
  await poll(()=>reads.length===2,'rank read only');
  assert.equal(of(score).length,1);
  await click('finishButton');assert.equal((await state())[0],'home');
  await act(()=>{document.getElementById('playerNameInput').value=''});
  await click('startGameButton');
  await poll(async()=>(await state())[1]==='countdown','guest countdown');
  await begin(next+1000);
  await act(()=>{hima.fall();frame()});
  await poll(()=>reads.length===4,'guest reads');
  assert.equal((await state())[4],'anonymous');
  assert.equal(new Set(ids).size,3);
  assert.equal(await total(),0); // ranking cannot increment a counted-start game
  const wake=t=>page.evaluate(t=>{window.at=t;window.dispatchEvent(new Event('online'))},t);
  const times=[];
  for(const [i,id] of [ids[0],...ids].entries()){
    const {due}=await read(retry);
    if(i===0)assert.equal(due,first+60000);
    else if(i===1)assert.ok(due>=times[0]+90000);
    else assert.equal(due,times[i-1]+60000);
    await wake(due-1);
    assert.equal(of(legacy).length,i);
    assert.equal((await read(shadow+id)).id,id);
    await wake(due);times.push(due);
    await poll(async()=>of(legacy).length===i+1&&await act(()=>window.readiness()),'legacy attempt '+i);
    assert.equal(Boolean(await read(shadow+id)),i===0);
    assert.equal(of(legacy)[i].body.p_play_id,id);
    assert.equal(of(legacy)[i].reply,true);
    assert.equal(await total(),Math.max(i,1));
  }
  assert.deepEqual(await page.evaluate(n=>fired.filter(([k])=>k===n).map(([,t])=>t),legacy),times);
  assert.equal(of(score).length,1);assert.equal(of(batch).length,0);
  assert.deepEqual(errors,[]);assert.equal(denied,after?0:1);

  assert.equal(await total(),3);
  // V1 stores the server receipt day, not the original JST day preserved on the device.
  assert.equal(await range(today),3);
  assert.equal(await range(yesterday)??0,0);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select score from public.score_runs'),[{score:request.p_score}]);
  assert.deepEqual(await rows('select display_name,best_score,play_count from public.game_scores'),[{display_name:'A',best_score:request.p_score,play_count:1}]);
  // Negative control: the same wire payload has no idempotency key. Undo the deliberate second score.
  await db.exec('begin');
  try{
    await db.query('select * from public.submit_score($1,$2,$3,$4)',[request.p_display_name,slug,request.p_score,request.p_client_version]);
    assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
    assert.equal(await total(),3);
  }finally{await db.exec('rollback')}
  assert.equal(await scalar('select count(*)::int from public.score_runs'),1);
  console.log(engine,slug,after,3,'starts; one named legacy score; replay rollback control.');
}finally{await browser?.close();await db.close()}
