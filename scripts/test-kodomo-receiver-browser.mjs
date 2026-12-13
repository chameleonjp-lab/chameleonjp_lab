// Node 24: node scripts/test-kodomo-receiver-browser.mjs <kodomodemo_toketyau> chromium|webkit before|after
// Kodomo #21 8a836e734c1dd659f22d6c7e13fbf344243a5295 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// After: #22 a25309c85a162c284466ec45e4c24ffca9bb5392.
// Virtual game clock and hidden events; actual generated questions and button handlers. No release switch.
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
  "game/index.html":after?'38d72f5533fae973dab24850c97c4d2c361a3e3a3439ec977aec88e06804aec6':'e907ac8c1818b3a01408d6a63fb613a2dc3a0be399ed86c6c7a84ff72cf37bb7',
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
assert.ok(process.argv[2], 'supply the local Kodomo root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://quiz.invalid',home=origin+'/kodomodemo_toketyau/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const check=raw.slice(raw.indexOf('function hasSupabaseConfig()'),raw.indexOf('const TOP_RANKING_LIMIT'));
assert.match(check,/SUPABASE_PUBLISHABLE_KEY.length/);
const game=raw.replace(check,"function hasSupabaseConfig(){return SUPABASE_URL==='https://quiz.invalid'&&SUPABASE_PUBLISHABLE_KEY==='offline-quiz-only';}\n")
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-quiz-only');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slug='kodomo_demo_tokechau',slugs=[slug];
const legacy='lab_record_play_start_v1',batch='lab_record_play_start_batch_v1',score='submit_score';
const calls=new Map([[legacy,'p_play_id p_game_slug'],[batch,'p_producer_id p_game_slug p_play_day p_total'],
  [score,'p_display_name p_game_slug p_score p_client_version']]);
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
  for(const f of ['lab-batch-foundation','mojisu-start-batch'])await db.exec(files['scripts/fixtures/'+f+'.sql'].replace('drop table private.game_play_sessions;',''));
  const fixture=files['scripts/fixtures/common-score-receipt.sql'];
  const pos=fixture.indexOf('CREATE OR REPLACE FUNCTION public.submit_score_unverified');
  assert.ok(pos>0);
  await db.exec(fixture.slice(pos));
  for(const p of ['common-score-receipt-v1.sql','lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql',
    '20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'])await db.exec(sql(p));
  const [{today,yesterday}]=await rows("select d::text as today,(d-1)::text as yesterday from (select (now() at time zone 'Asia/Tokyo')::date d) a");
  const edge=Date.parse(today+'T00:00:00+09:00');
  for(const slug of slugs){
    await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','desc')",[slug]);
    await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
    assert.equal(await scalar('select private.set_lab_play_batch_v1($1,true)',[slug]),true);
  }
  await db.query('update private.lab_play_batch_modes_v1 set first_play_day=$1::date',[yesterday]);
  const counts=async(day)=>Promise.all(slugs.map(slug=>day?
    scalar(`select coalesce((select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2),0)`,[day,slug]):
    scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug])));
  assert.deepEqual(await counts(),[0]);
  const payload={p_game_slug:slug,p_display_name:'Math',p_client_version:'kodomo_demo_tokechau_v1'};
  const named=[1620,2000].map(p_score=>({...payload,p_score}));
  function makeClock(){
    let i=0;
    const tasks=new Map();
    return {now:1000,
      later(fn,delay,repeat=false){tasks.set(++i,{fn,delay,repeat});return i},
      cancel:id=>tasks.delete(id),
      fire(ms){
        const [[key,t]=[]]=tasks;
        if(tasks.size!==1||t.delay!==ms)throw Error('expected one timer of '+ms+' got '+t?.delay);
        if(!t.repeat)tasks.delete(key);
        this.now+=ms;t.fn();
      },
      pending:()=>tasks.size};
  }
  function exercise({kind,replay=false,after}){
    const {clock,buttons,marks,state}=globalThis.fixture;
    const before=marks.length,check=(v,msg)=>{if(!v)throw Error(msg)};
    if(!replay)buttons.name(kind==='guest'?'':'Math');
    (replay?buttons.retry:buttons.start)();
    for(let n=0;n<3;n++)clock.fire(1000);
    check(!state().hasQuestionStarted&&marks.length===before,'GO must not count');
    if(kind==='abort'){buttons.retire();check(!clock.pending(),'cancelled');return null}
    if(kind==='hidden'){
      clock.now+=150;buttons.hide(true);
      if(after){
        check(!clock.pending(),'no hidden game timer');clock.now+=18000;
        buttons.hide(false);buttons.hide(false);clock.fire(200);
      }else{
        clock.fire(350);check(state().hasQuestionStarted&&marks.length===before+1,'original hidden defect');
        buttons.hide(false);
      }
    }else clock.fire(350);
    check(state().currentQuestion&&state().hasQuestionStarted&&marks.length===before+1,'first question');
    const mark=marks.at(-1);
    if(kind==='hidden'||kind==='retire'){buttons.retire();return mark}
    if(kind==='mixed'){
      const q=state().currentQuestion;
      const wrong=String(q.answer).replace(/^./,d=>d==='8'?'9':'8');
      for(const d of wrong)buttons.digit(d);
      clock.fire(620);
      check(q===state().currentQuestion&&state().wrongCount===1,'same question after incorrect');
      clock.now+=9900;clock.fire(100);clock.fire(620);
      check(state().timeoutCount===1&&state().questionIndex===1,'timeout advances');
    }
    for(let i=state().questionIndex;i<10;i++){
      for(const d of String(state().currentQuestion.answer))buttons.digit(d);
      clock.fire(620);
    }
    check(state().finished&&state().score===(kind==='mixed'?1620:2000)&&marks.length===before+1,'final score/unique start');
    return mark;
  }
  let instrumented=game;
  for(const [a,b] of [['function getElapsedSeconds','function renderInput'],['function runCountdown','function handleDigit']]){
    const block=game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
    assert.ok(block.includes('Timer')||block.includes('tick'));
    instrumented=instrumented.replace(block,()=>block.replaceAll('setTimeout(','turnClock.later(').replaceAll('setInterval(','turnClock.repeat(')
      .replaceAll('clearTimeout(','turnClock.cancel(').replaceAll('clearInterval(','turnClock.cancel(').replaceAll('performance.now()','turnClock.now'));
  }
  instrumented=instrumented.replace('      init();',`
    window.fixture={clock:turnClock,state:()=>state,marks,el,t,rankingLabel,submitScore,
      buttons:{name:n=>el.homeNameInput.value=n,start:()=>el.startButton.click(),retry:()=>el.retryButton.click(),
        retire:()=>el.retireButton.click(),home:()=>el.endButton.click(),
        digit:d=>[...el.keypad.querySelectorAll('button')].find(b=>b.textContent===d).click(),
        hide:hidden=>{
          Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
          document.dispatchEvent(new Event('visibilitychange'));
        }}};
    init();`);
  browser=await (engine==='chromium'?chromium:webkit).launch();
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',viewport:{width:402,height:874}});
  const errors=[],log=[],of=name=>log.filter(e=>e.name===name);
  let staged=true;
  const reads=[];
  await ctx.routeWebSocket('**/*',ws=>{errors.push('unexpected socket');ws.close()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(),url=req.url(),file=url.split('?')[0];
      if(req.method()==='GET'){
        if(file===home)return await r.fulfill({contentType:'text/html',body:instrumented});
        if(modules.has(file)){
          let js=modules.get(file);
          if(file===shared+'play-start.js'){
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({kodomo_demo_tokechau:["default"]});');
            js+='\n(window.clients??=[]).push({ready:()=>startupJournalChecked&&!!batchInstance,run:async()=>{await drainLegacy(false);await batchInstance?.flush()}});';
          }
          return await r.fulfill({contentType:'text/javascript',body:js});
        }
      }
      const name=url.slice(api.length);
      if(req.method()==='POST'&&url===api+'get_best_score_ranking'){reads.push(req.postDataJSON());return await r.fulfill({json:[]})}
      assert.ok(req.method()==='POST'&&url===api+name&&calls.has(name),'unexpected route '+url);
      const body=req.postDataJSON(),reply=await receive(name,body);
      log.push({name,body,reply});

      if(name===score&&of(score).length===1)return await r.fulfill({json:[{accepted:true}]});
      if(name===batch&&of(batch).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const first=edge-15000,next=edge+2000,firstDue=first+60000;
  await ctx.addInitScript('window.turnClock=('+makeClock.toString()+')(); turnClock.repeat=(fn,delay)=>turnClock.later(fn,delay,true);');
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^kodomo_demo_tokechau:play-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
        marks.push({key:k,slug:k.split(':')[0],hidden:document.hidden,id:k.split(':').pop(),time:JSON.parse(v).startedAt});
      return save.call(this,k,v);
    };
    window.fired=[];
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
    window.readAll=(store,keys=false)=>new Promise((ok,fail)=>{
      const r=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
      let preventedCreation=false;
      r.onupgradeneeded=e=>{if(e.oldVersion===0){preventedCreation=true;r.transaction.abort();}};
      r.onerror=()=>{if(preventedCreation&&r.error?.name==='AbortError')ok([]);else fail(r.error);};
      r.onsuccess=()=>{
        const db=r.result,o=db.transaction(store).objectStore(store),q=keys?o.getAllKeys():o.getAll();
        q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);db.close();
      };
    });
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  const open=t=>page.goto(home+'?t='+t);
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
  const tick=t=>page.evaluate(async t=>{window.at=t;await Promise.all(clients.map(c=>c.run()))},t);
  const attempts=name=>page.evaluate(n=>fired.filter(([k])=>k===n).map(([,t])=>t),name);
  const ids=[];
  const buckets=()=>page.evaluate(()=>readAll('buckets'));
  async function play(kind,time,replay=false){
    await page.evaluate(time=>window.at=time,time);
    const mark=await page.evaluate(exercise,{kind,replay,after});
    if(kind==='abort')assert.equal(mark,null);
    else{
      assert.deepEqual([mark.slug,mark.time,mark.hidden],[slug,time,!after&&kind==='hidden']);
      ids.push(mark.id);
      if(staged)await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===ids.length,'staged '+ids.length);
    }
    const status={mixed:'submitUnconfirmed',full:'sent',guest:'noSend'}[kind];
    await poll(()=>page.evaluate(key=>fixture.el.resultRankingStatus.textContent===fixture.rankingLabel(2)&&
      (!key||fixture.el.rankingStatusText.textContent===fixture.t(key)),status||null),'result '+kind);
    if(status)await page.evaluate(()=>fixture.submitScore());
    return mark?.id;
  }
  await open(first);
  await play('abort',first);
  await play('hidden',first,true);
  await play('mixed',first,true);
  await play('full',first,true);
  await page.evaluate(()=>fixture.buttons.home());
  await play('guest',next);
  assert.deepEqual(of(score).map(e=>e.body),named);
  assert.equal(new Set(ids).size,4);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
  const saved=await buckets();
  const prior=saved.find(r=>r.day===yesterday),later=saved.find(r=>r.day===today);
  assert.equal(saved.length,2);
  assert.deepEqual([prior.total,prior.mode,prior.due],[3,'default',firstDue]);
  assert.deepEqual([later.total,later.producer,later.due],[1,prior.producer,next+60000]);
  const packet=r=>({p_producer_id:r.producer,p_game_slug:r.slug,p_play_day:r.day,p_total:r.total});
  await tick(firstDue-1);assert.deepEqual(await attempts(batch),[]);
  await tick(firstDue);
  const lookup=async key=>(await buckets()).find(r=>r.key===key);
  await poll(async()=>(await lookup(prior.key)).attempts===1,'lost ACK');
  const failed=await lookup(prior.key),due=failed.due;
  assert.equal(failed.ack,0);assert.ok(due>=firstDue+90000&&due<firstDue+95000);
  assert.deepEqual(await attempts(batch),[firstDue]);
  assert.deepEqual(await counts(),[3]);
  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.clients?.some(c=>c.ready())),'pending client after OFF');
  await tick(due-1);assert.deepEqual(await attempts(batch),[]);
  await tick(due);
  // At the shared cooldown deadline today's original due sorts before the delayed retry.
  await poll(async()=>(await lookup(later.key)).ack===1,'today accepted');
  assert.equal((await lookup(failed.key)).ack,0);
  assert.deepEqual(await counts(),[4]);
  await tick(due+59999);assert.deepEqual(await attempts(batch),[due]);
  await tick(due+60000);
  await poll(async()=>(await lookup(failed.key)).ack===3,'confirmed replay');
  assert.deepEqual(await attempts(batch),[due,due+60000]);
  assert.deepEqual(of(batch).map(e=>e.body),[packet(prior),packet(later),packet(prior)]);
  const v1=await play('retire',due+60000);
  assert.equal(new Set(ids).size,5);
  assert.deepEqual(reads,Array(7).fill({p_game_slug:slug,p_limit:30}));
  const shadow='chameleonjp-lab:play-start-retained:v2:'+v1;
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow),'V1 pending');
  await tick(due+119999);assert.deepEqual(await attempts(legacy),[]);
  await tick(due+120000);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow),'V1 accepted');
  assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:v1,p_game_slug:slug}]);
  assert.deepEqual(await attempts(legacy),[due+120000]);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice(0,4).sort());
  assert.deepEqual(of(score).map(e=>e.body),named);
  assert.equal(of(batch).length,3);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.deepEqual(await counts(yesterday),[3]);
  assert.deepEqual(await counts(today),[2]);
  assert.deepEqual(await counts(),[5]);
  assert.deepEqual(await rows('select play_id,game_slug from private.lab_counted_starts_v1'),[{play_id:v1,game_slug:slug}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select game_slug,display_name,first_score,best_score,play_count from public.game_scores'),
    [{game_slug:slug,display_name:'Math',first_score:1620,best_score:2000,play_count:2}]);
  assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
  console.log('Kodomo',after?'visible-only':'old hidden positive control','starts 3+2, scores 1620/2000');
}finally{await browser?.close();await db.close()}
