// Node 24: node scripts/test-meoshi-receiver-browser.mjs <meoshi_wo_seisu> chromium|webkit
// Meoshi #20 00ae68b7e8746e43c85e26a1f0912add6cd96bd3 / Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
// Synthetic time and reel positions; actual turn, damage, score and start handlers. No release switch.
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
  "game/index.html":"9e3e24c9a040e7a1898a204a7d406f1116bbca25c06704a4b70df3e96fe760fd",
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
assert.ok(process.argv[2], 'supply the local Meoshi root');
const files={};
for(const [file,digest] of Object.entries(pins)){
  const path=file.startsWith('game/')?resolve(process.argv[2],file.slice(5)):fileURLToPath(new URL('../'+file,import.meta.url));
  const data=await readFile(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'unreviewed input: '+file);
  files[file]=data.toString('utf8');
}



const origin='https://reels.invalid',home=origin+'/meoshi_wo_seisu/',shared=origin+'/chameleonjp_lab/',api=origin+'/rest/v1/rpc/';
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
const check=raw.slice(raw.indexOf('function isSupabaseReady()'),raw.indexOf('const TOP_RANKING_LIMIT'));
assert.match(check,/SUPABASE_PUBLISHABLE_KEY.startsWith/);
const game=raw.replace(check,"function isSupabaseReady(){return SUPABASE_URL==='https://reels.invalid'&&SUPABASE_PUBLISHABLE_KEY==='offline-reels-only';}\n")
  .replaceAll('https://chameleonjp-lab.github.io',origin).replaceAll('https://chameleonjp.com',origin)
  .replaceAll('https://x.com',origin).replace(/https:\/\/[a-z0-9]+\.supabase\.co/g,origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,'offline-reels-only');
assert.doesNotMatch(game,/supabase\.co|sb_publishable|chameleonjp\.com|github\.io/);

const slugs=['hard','normal'].map(s=>'meoshi_wo_seisu_'+s);
const [hard,normal]=slugs;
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
    await db.query("insert into public.games(game_slug,is_active,submission_mode,score_order) values($1,true,'shared','asc')",[slug]);
    await db.query("insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count,enabled_at) values($1,0,now()-interval '2 days')",[slug]);
    assert.equal(await scalar('select private.set_lab_play_batch_v1($1,true)',[slug]),true);
  }
  await db.query('update private.lab_play_batch_modes_v1 set first_play_day=$1::date',[yesterday]);
  const counts=async(day)=>Promise.all(slugs.map(slug=>day?
    scalar(`select coalesce((select play_count::int from lab_ranking_private.game_plays_between(
    $1::date::timestamp at time zone 'Asia/Tokyo',($1::date+1)::timestamp at time zone 'Asia/Tokyo')
    where game_slug=$2),0)`,[day,slug]):
    scalar('select total_play_count::int from public.get_game_play_stats($1)',[slug])));
  assert.deepEqual(await counts(),[0,0]);
  const payload={p_display_name:'Spin',p_client_version:'meoshi_wo_seisu_v20260611_quarter_speed_hard_reverse_hp500'};
  const named=[{...payload,p_game_slug:hard,p_score:4},{...payload,p_game_slug:normal,p_score:2}];
  function createReelsClock(){
    let counter=0;
    const tasks=new Map(),frames=new Map();
    return {
      now:1000,
      later(fn,delay,repeat=false){tasks.set(++counter,{fn,delay,repeat});return counter},
      cancel:id=>tasks.delete(id),
      frame(fn){frames.set(++counter,fn);return counter},
      drop:id=>frames.delete(id),
      repaint(){
        this.now+=32;const list=[...frames.values()];frames.clear();
        list.forEach(f=>f(this.now));
      },
      fire(ms){
        const [[id,task]=[]]=tasks;
        if(tasks.size!==1||task.delay!==ms)throw Error('expected '+ms+' got '+task?.delay);
        if(!task.repeat)tasks.delete(id);
        this.now+=ms;task.fn();
      }
    };
  }
  function exercise({mode,kind,replay=false}){
    const {clock,buttons,nowGame,screen,marks}=globalThis.fixture;
    const before=marks.length,hard=mode==='hard',goal=hard?4:2;
    function press(b){clock.now+=101;buttons[b]()}
    const check=(v,why)=>{if(!v)throw Error(why)};
    if(!replay)buttons.name(kind==='guest');
    press(replay?'retry':mode);
    check(screen()==='countdown'&&marks.length===before,'premature count');
    for(let i=0;i<3;i++)clock.fire(900);
    const g=nowGame();
    check(g.phase==='ready'&&g.turns===0&&g.mode.key===mode&&marks.length===before,'not ready');
    check(g.play.name===(kind==='guest'?'':'Spin'),'player leaked');
    press('pause');check(g.phase==='paused','pause');
    if(kind==='abort'){
      press('pausedRetire');
      check(marks.length===before&&g.resultType==='retire','pre-spin retire counted');
      return null;
    }
    press('resume');check(marks.length===before,'resume counted');
    for(let turn=1;turn<=goal;turn++){
      press('action');
      check(g.turns===turn&&marks.length===before+1&&g.phase==='spinning','bad spin');
      const phases=g.rows.map(r=>r.phase);clock.repaint();
      check(g.rows.every((r,i)=>Math.sign(r.phase-phases[i])===(hard&&i===1?-1:1)),'wrong direction');
      clock.fire(1000);
      if(kind==='retire'){
        press('retire');check(g.resultType==='retire','retirement');break;
      }
      for(let i=0;i<3;i++){
        check(g.currentStopRow===i&&g.phase==='stopping','stop window');
        // Supply equal reel phases, not HP or an outcome. Let the real auto-stop close the middle row.
        g.rows[i].phase=0;
        if(i===1)clock.fire(hard?4750:5000);else press('action');
        if(i<2)clock.fire(i===1?220:80);
      }
      check(g.lastAttack.type==='perfect'&&g.hp===Math.max(0,(hard?500:300)-turn*150),'attack');
      if(turn===goal)clock.fire(700);
    }
    check(screen()==='result'&&marks.length===before+1&&g.scoreAttempted===(kind==='named'),'bad result');
    return marks[before];
  }
  // Virtualize only game turn/countdown time and the tap debounce. Handoff/SQL storage use actual JS promises.
  let instrumented=game;
  for(const [start,end] of [['function beginCountdown','function showStopGauge'],['function animateGauge','function getBoard'],
      ['function clearTurnTimersOnly','function bindEvents']]){
    const block=game.slice(game.indexOf(start),game.indexOf(end));
    assert.ok(block.includes('Timer')||block.includes('timer'));
    const modified=block.replaceAll('setTimeout(','turnClock.later(').replaceAll('setInterval(','turnClock.repeat(')
      .replaceAll('clearTimeout(','turnClock.cancel(').replaceAll('clearInterval(','turnClock.cancel(')
      .replaceAll('requestAnimationFrame(','turnClock.frame(').replaceAll('cancelAnimationFrame(','turnClock.drop(')
      .replaceAll('performance.now()','turnClock.now').replaceAll('Date.now()','turnClock.now');
    instrumented=instrumented.replace(block,()=>modified);
  }
  instrumented=instrumented.replace('    initLanguage();',`
    window.fixture={clock:turnClock,nowGame:()=>game,screen:()=>activeScreen,marks,submitScore,dom,t,rankingLabel,
      buttons:{name:guest=>{dom.nameInput.value='Spin';dom.guestMode.checked=guest}}};
    for(const [key,el] of Object.entries({normal:dom.startNormalBtn,hard:dom.startHardBtn,retry:dom.retryBtn,
      pause:dom.pauseBtn,resume:dom.resumeBtn,retire:dom.retireBtn,pausedRetire:dom.pauseRetireBtn,action:dom.actionBtn,home:dom.finishBtn})){
      fixture.buttons[key]=()=>{
        if(el.disabled)throw Error('disabled '+key);
        el.dispatchEvent(new Event('pointerup',{cancelable:true}));el.click();
      };
    }
    initLanguage();`);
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
            if(staged)js=js.replace(off,'const BATCH_MODES = Object.freeze({meoshi_wo_seisu_hard:["default"],meoshi_wo_seisu_normal:["default"]});');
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

      if(body.p_game_slug===hard&&of(name).filter(e=>e.body.p_game_slug===hard).length===1)return await r.fulfill({status:503,headers:{'retry-after':'90'},json:{message:'lost ACK'}});
      return await r.fulfill({json:reply});
    }catch(e){errors.push(String(e));await r.abort().catch(()=>{})}
  });
  const first=edge-15000,next=edge+2000,firstDue=first+60000;
  await ctx.addInitScript('window.turnClock=('+createReelsClock.toString()+')(); turnClock.repeat=(fn,delay)=>turnClock.later(fn,delay,true);');
  await ctx.addInitScript(()=>{
    window.at=Number(new URL(location.href).searchParams.get('t'));
    Date.now=()=>at;

    window.marks=[];
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(/^meoshi_wo_seisu_(normal|hard):play-start-handoff:v1:/.test(k)&&!marks.some(m=>m.key===k))
        marks.push({key:k,slug:k.split(':')[0],id:k.split(':').pop(),time:JSON.parse(v).startedAt});
      return save.call(this,k,v);
    };
    window.fired=[];
    const send=window.fetch.bind(window);
    window.fetch=(url,opts)=>{fired.push([String(url).split('/').pop(),at]);return send(url,opts)};
    window.readAll=(store,keys=false)=>new Promise((ok,fail)=>{
      const r=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
      // A first reader may reach IndexedDB before the game opens its outbox.
      // Cancel only our attempted schema creation, then poll for the real outbox.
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
  const resultReads=[];
  async function play(mode,kind,time,replay=false){
    const slug=mode==='normal'?normal:hard;
    await page.evaluate(time=>window.at=time,time);
    const mark=await page.evaluate(exercise,{mode,kind,replay});
    if(kind==='abort')assert.equal(mark,null);
    else {
      assert.deepEqual([mark.slug,mark.time],[slug,time]);ids.push(mark.id);
      if(staged)await poll(async()=>(await buckets()).reduce((s,r)=>s+r.total,0)===ids.length,'staged '+ids.length);
    }
    const expected=kind==='named'?(mode==='hard'?'sendError':'sent'):kind==='guest'?'guestNoSend':'notSentRetire';
    await poll(()=>page.evaluate(expected=>fixture.dom.sendStatus.textContent===fixture.t(expected)&&
      fixture.dom.resultRankingStatus.textContent===fixture.rankingLabel(2),expected),'status and ranking '+expected);
    await page.evaluate(()=>fixture.submitScore());
    resultReads.push({p_game_slug:slug,p_limit:30});
    assert.deepEqual(reads,resultReads);
    return mark?.id;
  }
  const back=()=>page.evaluate(()=>{turnClock.now+=100;fixture.buttons.home()});
  await open(first);
  await play('hard','abort',first);
  await play('hard','named',first,true);
  await play('hard','retire',first,true);await back();
  await play('normal','named',first);await back();
  await play('hard','guest',next);
  assert.deepEqual(of(score).map(e=>e.body),named);
  assert.equal(new Set(ids).size,4);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice().sort());
  const saved=await buckets();
  const prior=slugs.map(s=>saved.find(r=>r.slug===s&&r.day===yesterday));
  const later=saved.find(r=>r.slug===hard&&r.day===today);
  assert.equal(saved.length,3);
  assert.deepEqual(prior.map(r=>[r.total,r.mode,r.due]),[2,1].map(n=>[n,'default',firstDue]));
  assert.equal(new Set(prior.map(r=>r.producer)).size,2);
  assert.deepEqual([later.total,later.producer,later.due],[1,prior[0].producer,next+60000]);
  const packet=r=>({p_producer_id:r.producer,p_game_slug:r.slug,p_play_day:r.day,p_total:r.total});
  await tick(firstDue-1);assert.deepEqual(await attempts(batch),[]);
  await tick(firstDue);
  await poll(async()=>(await buckets()).filter(r=>r.day===yesterday&&(r.attempts===1||r.ack===1)).length===2,'separate receipts');
  const lookup=async(key)=>(await buckets()).find(r=>r.key===key);
  const failed=await lookup(prior[0].key),due=failed.due;
  assert.deepEqual([failed.ack,failed.attempts],[0,1]);assert.ok(due>=firstDue+90000&&due<firstDue+95000);
  for(const r of prior){
    assert.deepEqual(of(batch).filter(e=>e.body.p_game_slug===r.slug).map(e=>e.body),[packet(r)]);
    if(r.slug!==hard)assert.equal((await lookup(r.key)).ack,1);
  }
  assert.deepEqual(await attempts(batch),[firstDue,firstDue]);
  assert.deepEqual(await counts(),[2,1]);
  staged=false;
  await open(due-1);
  await poll(()=>page.evaluate(()=>window.clients?.some(c=>c.ready())),'normal owner for hard after OFF');
  await tick(due-1);assert.deepEqual(await attempts(batch),[]);
  await tick(due);
  // Once the per-mode Retry-After floor clears, the day bucket with an older
  // due timestamp wins. The previously accepted/lost-ACK packet follows one slot later.
  await poll(async()=>(await lookup(later.key)).ack===1,'today accepted at shared floor');
  assert.equal((await lookup(failed.key)).ack,0);
  assert.deepEqual(await counts(),[3,1]);
  await tick(due+59999);assert.deepEqual(await attempts(batch),[due]);
  await tick(due+60000);
  await poll(async()=>(await lookup(failed.key)).ack===2,'confirmed replay without increment');
  assert.deepEqual(await counts(),[3,1]);
  assert.deepEqual(await attempts(batch),[due,due+60000]);
  assert.deepEqual(of(batch).filter(e=>e.body.p_game_slug===hard).map(e=>e.body),[packet(failed),packet(later),packet(failed)]);
  const v1=await play('normal','retire',due+60000);
  assert.equal(new Set(ids).size,5);
  const shadow='chameleonjp-lab:play-start-retained:v2:'+v1;
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)!==null,shadow),'V1 pending');
  await tick(due+119999);assert.deepEqual(await attempts(legacy),[]);
  await tick(due+120000);
  await poll(()=>page.evaluate(k=>localStorage.getItem(k)===null,shadow),'V1 accepted');
  assert.deepEqual(of(legacy).map(e=>e.body),[{p_play_id:v1,p_game_slug:normal}]);
  assert.deepEqual(await attempts(legacy),[due+120000]);
  assert.deepEqual(await page.evaluate(()=>readAll('starts',true)),ids.slice(0,4).sort());
  assert.deepEqual(of(score).map(e=>e.body),named);
  assert.equal(of(batch).length,4);
  await ctx.close();assert.deepEqual(errors,[]);

  assert.deepEqual(await counts(yesterday),[2,1]);
  assert.deepEqual(await counts(today),[1,1]);
  assert.deepEqual(await counts(),[3,2]);
  assert.deepEqual(await rows('select play_id,game_slug from private.lab_counted_starts_v1'),[{play_id:v1,game_slug:normal}]);
  assert.deepEqual(await rows('select submission_id from private.common_score_receipts_v1'),[]);
  assert.deepEqual(await rows('select game_slug,display_name,best_score,play_count from public.game_scores order by game_slug'),
    named.map(v=>({game_slug:v.p_game_slug,display_name:'Spin',best_score:v.p_score,play_count:1})));
  assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
  await db.exec('begin');
  try{
    // Legacy ranking replay (no idempotency key) would duplicate the score but not a start.
    await db.query('select * from public.submit_score($1,$2,$3,$4)',['Spin',hard,4,payload.p_client_version]);
    assert.equal(await scalar('select count(*)::int from public.score_runs'),3);
    assert.deepEqual(await counts(),[3,2]);
  }finally{await db.exec('rollback')}
  assert.equal(await scalar('select count(*)::int from public.score_runs'),2);
  console.log('Meoshi: Hard/Normal yesterday 2/1, today 1/1; named turns 4/2, two rows');
}finally{await browser?.close();await db.close()}
