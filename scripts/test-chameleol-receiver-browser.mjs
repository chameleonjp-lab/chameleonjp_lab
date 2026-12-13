// node scripts/test-chameleol-receiver-browser.mjs <local game root> chromium|webkit
// Pinned main 9666ff0c288d32e9a2db0830e62057f5aa43f461; 15 browser sources matched
// gh-pages 37e21c5b9b5af1424ab3783153e2ee05a5cb39ad v/0.1.0-12d470b4fd.
// Only stores → injected staged lifecycle → isolated Edge + SQL → original-day view.
// No production routing, public summary installation, named runs, games or device claims.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';

const [game,engine]=process.argv.slice(2);
assert.ok(game&&['chromium','webkit'].includes(engine));
const pins={
  "lab:docs/chameleonjp-lab/sql/kamereoru-lab-period-v1.sql": "56db697029139c08a5db1ee211c9ff8e7e590ff28ab392aa4a7964ac2ac15c4e",
  "tests/network/fixtures/anonymous-batch/fixture-foundation.sql": "4c0fba68c41a3318ccc247eacb77be195b26a2b72939f1cefcceeafe26c95f66",
  "tests/network/fixtures/anonymous-batch/fixture-legacy-normal.sql": "ec69bd123f6b396fd45cc3dae991ac2c93fe6d978079240458952e54103d51e4",
  "tests/network/fixtures/anonymous-batch/fixture-legacy-ta.sql": "a97a12a609475bd00331f2009e291a4d6c869db4f29e727ddb4eb6607f626e8f",
  "tests/network/fixtures/anonymous-batch/fixture-legacy-rate.sql": "f675b3f586c93eb0ec2b29e7775135d59ea9e9438b0e60e646c61438a2a8461f",
  "docs/staged/anonymous-batch/01-ownership.sql": "c35a2716f881ac8e46cd63f1409909cc1c0bf0053e466b475662c37d7bfd1065",
  "docs/staged/anonymous-batch/02-incremental-admission.sql": "8752a493fd1ee33e817da37cd4a653a137c87e62435256e3072ba16fd0aa02fe",
  "docs/staged/anonymous-batch/03-attempt-admission.sql": "16a98c053beaf6d5cf5a1d83b4e08b1e5724de1bb316788c8d377a19fedabfd8",
  "supabase/functions/_shared/kamereoru/anonymous-launch-bridge.mjs": "f9971fdfb254117be943548a27736163dd249feb7e9ecfc64efb9723d6836219",
  "supabase/functions/_shared/kamereoru/anonymous-launch-stage.mjs": "c8343578889f8af177bcf71432e2838746c26605c9e82ddf9b5933b855cc6198",
  "src/storage/store.js": "5ac6f7ae672fac80a4ddb4efed2480ec4d4c115fe433bf6f77566743afd3c364",
  "src/storage/time-attack-store.js": "b0f5108eb56b2a283c0119b471c629d4a4d7b0469e39a7a428e5d80dcf3a4b44",
  "src/storage/time-attack-memory-store.js": "e3108bf4d629213cad01b67779fda6f2eece69cc8c33728998b9e62f7d16e6c0",
  "src/storage/guest-start-bootstrap.mjs": "8ab71b6949e8f56357ff7ed12adf82cd693b2ae7b48134f361ae8187ce69b695",
  "src/storage/guest-start-drain.mjs": "f8d2d9fd43e91899db87005ddf94d4d360bba82798ddd54823362e21533b9407",
  "src/storage/guest-ready-index.mjs": "4be014daa055e89feba319238b163ccfaa02d13f2f430f4c7180dee334252cec",
  "src/storage/guest-rollout-recovery.mjs": "55fff5f9b4f836f5cc16ece8c81267cdf803d12514f5ce828db524b1bc662dd4",
  "src/storage/guest-start-route.js": "d743bd390950c4546f05c9a175c8b7ccdd96404922bdc64db1a17ed0dd761d8c",
  "src/storage/presentation-extras.js": "e27bb714726372058b8d8ae847bde3ef5af904e5a506cabf724bce8d6d0641ec",
  "src/guidance/progress.js": "18528ca424e5dbb240377631bd679387a6882d7cbaa49a526635c886889dc2c6",
  "src/presentation/stats.js": "e0849227007aa2d6fbc1f25b9e643722c675760f3f6c6f8c44cf773d1421be63",
  "src/rules/time-attack/v1/index.js": "1b08198ad8f5e5a863d122c41daffee4815f84f75f11e101a8a25347f7910f4e",
  "src/rules/v1/color.js": "15a005e6e35c185de7ebb77ce6845655c489d7455efbecc2f06c451c4e0d02b6",
  "src/rules/v1/detmath.js": "5971c5ca276db89a077653d074436830278f00e3cc4f259050ca79371b225d7d",
  "src/rules/v1/config.js": "3793564445e3cf6e548cada6ce5da86b97a7d45cfe699031c986152745a47fe7"
};
const paths=Object.keys(pins);
const sources=await Promise.all(paths.map(async file=>{
  const bytes=await readFile(file.startsWith('lab:')?new URL('../'+file.slice(4),import.meta.url):resolve(game,file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),pins[file],file);
  return bytes.toString('utf8');
}));
const assets=new Map(paths.slice(10).map((k,i)=>['/'+k,sources[i+10]]));
const {createAnonymousLaunchBridge,ANONYMOUS_BRIDGE_ENABLED}=await import(pathToFileURL(resolve(game,paths[8])));
assert.equal(ANONYMOUS_BRIDGE_ENABLED,false);
const db=await PGlite.create(),origin='https://chameleol.invalid';
const rows=async(q,a)=>(await db.query(q,a)).rows;
const one=async(q,a)=>(await rows(q,a))[0];
const N='chameleol',T='chameleol_time_attack',normal=randomUUID(),ta=randomUUID(),play=randomUUID(),attemptId=randomUUID(),version='0.1.0-12d470b4fd';
const bridge=createAnonymousLaunchBridge({db:{query:rows},enabled:true,allowedOrigin:origin,
  serverIngress:()=> '192.0.2.1',ipSalt:'test-only',normalLaunchPer10m:30,attemptsPer10m:20});
const deliver=(url,body)=>bridge(new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body}));
const toggle=(scope,on)=>rows('select private.kamereoru_set_launch_batch_v1($1,$2)',[scope,on]);
let browser;
try{
  await db.exec('create role anon nologin; create role authenticated nologin; create role service_role nologin;');
  await db.exec(sources[1].replace("'kamereoru_batch_fixture'","'template1'"));
  for(const sql of sources.slice(2,8))await db.exec(sql);
  // Extract only the read projection and its disabled control. Full guarded reader installation:
  // scripts/test-kamereoru-lab-period-v1.mjs. Never apply this partial setup outside PGlite.
  const projection=sources[0].match(/create table lab_ranking_private\.kamereoru_batch_period_control_v1[\s\S]*?and o\.native_inserted;/);
  assert.ok(projection);
  await db.exec('create schema lab_ranking_private;'+projection[0]);
  const projected=()=>rows('select scope,launch_id,play_day::text from lab_ranking_private.kamereoru_original_guest_days_v1 order by scope');
  const counts=()=>one('select (select count(*)::int from private.kamereoru_launches) n,(select count(*)::int from private.kamereoru_ta_launches) t');
  assert.deepEqual(await counts(),{n:0,t:0});
  await toggle(N,true);await toggle(T,true);
  const {today,yesterday}=await one("select d::text today,(d-1)::text yesterday from (select (now() at time zone 'Asia/Tokyo')::date d)s");
  await rows('update private.kamereoru_batch_control_v1 set first_day=$1',[yesterday]);
  const midnight=Date.parse(today+'T00:00:00+09:00');
  browser=await ({chromium,webkit})[engine].launch();
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const calls=[],errors=[];
  await ctx.routeWebSocket('**/*',ws=>{errors.push('socket');return ws.close();});
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    try{
      assert.equal(url.origin,origin);
      assert.equal(url.search,'');
      if(req.method()==='GET'){
        if(url.pathname==='/')return await route.fulfill({contentType:'text/html',body:'<!doctype html><title>Chameleol</title>'});
        if(url.pathname==='/favicon.ico')return await route.fulfill({status:204});
        assert.ok(assets.has(url.pathname),url.pathname);
        return await route.fulfill({contentType:'text/javascript',body:assets.get(url.pathname)});
      }
      assert.equal(req.method(),'POST');
      assert.ok(['/launch-batch','/time-attack-launch-batch'].includes(url.pathname));
      const raw=req.postData(),response=await deliver(req.url(),raw),answer=await response.json();
      assert.equal(response.status,200,JSON.stringify(answer));
      calls.push({path:url.pathname,raw,answer});
      if(calls.length===1)return await route.fulfill({status:503,headers:{'Retry-After':'120'},json:{status:'retry'}});
      return await route.fulfill({status:response.status,json:answer});
    }catch(e){errors.push(String(e));await route.abort();}
  });
  async function open(){
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin+'/');
    const info=await page.evaluate(async ({N,T,normal,ta,play,attemptId,version,midnight})=>{
      const {openStore,GUEST_RUN_SLOT,StaleWriterError}=await import('/src/storage/store.js');
      const {openTimeAttackStore,TIME_ATTACK_DB}=await import('/src/storage/time-attack-store.js');
      const {StaleTimeAttackWriter}=await import('/src/storage/time-attack-memory-store.js');
      const {BATCH_GUEST_ENABLED,guestKey}=await import('/src/storage/guest-start-route.js');
      const {buildGuestDrainLifecycle,INSTALL_GUEST_DRAIN}=await import('/src/storage/guest-start-bootstrap.mjs');
      const wait=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
      const n=await openStore({runSlot:GUEST_RUN_SLOT}),t=await openTimeAttackStore();
      // TA exposes store operations, not its connection. Re-open its actual keyed DB, never seed it.
      const db=await wait(indexedDB.open(TIME_ATTACK_DB));
      const destination=location.origin;
      const launch={launchId:normal,destination,ranked:false,gameVersion:version};
      const action={id:ta,destination,body:{launchId:ta,modeId:T,ranked:false,gameVersion:version,family:'red'}};
      const attempt={attemptId,ownerEpoch:1};
      window.prepare=async()=>{
        const gen=await n.beginRun('first',{meta:{playId:play,launchId:normal,ranked:false}},launch,()=>true,{captureGuest:true});
        await t.begin(action,attempt);
        return gen;
      };
      window.take=async()=>{
        const fresh=await n.claimRun('second',play);
        await t.begin(action,{...attempt,ownerEpoch:2});
        return fresh.generation;
      };
      window.capture=async (second,gen)=>{
        const at=midnight-1;
        const captureNormal=()=>n.capturePlayableGuest(second?'second':'first',gen,play,normal,at);
        const captureTa=()=>t.activate(action,{...attempt,ownerEpoch:second?2:1},undefined,{captureGuest:true,playableAt:midnight});
        if(!second){
          const [x,y]=await Promise.allSettled([captureNormal(),captureTa()]);
          return [x.reason instanceof StaleWriterError,y.reason instanceof StaleTimeAttackWriter];
        }
        await captureNormal();await captureTa();
        await n.capturePlayableGuest('second',gen,play,normal,midnight+1);
      };
      window.inspect=async()=>Promise.all([
        wait(n.db.transaction('kv').objectStore('kv').get(guestKey(normal))),
        t.get('kv',guestKey(ta)),wait(n.db.transaction('launches').objectStore('launches').count()),
        wait(db.transaction('launches').objectStore('launches').count())
      ]);
      window.at=midnight;
      Date.now=()=>window.at;
      window.wire=[];
      const config={bindings:{[N]:{db:n.db,destination},[T]:{db,destination}},reviewedIndexedOnly:true,
        send:async ({mode,body,keepalive})=>{
          const path=mode===N?'/launch-batch':'/time-attack-launch-batch';
          wire.push([mode,Date.now()]);
          const res=await fetch(path,{method:'POST',body:JSON.stringify(body),keepalive,headers:{'content-type':'application/json'}});
          return {httpStatus:res.status,retryAfter:res.headers.get('retry-after'),body:await res.json()};
        }};
      const live=buildGuestDrainLifecycle({...config,enable:true});
      window.wake=async ([when,event,mode])=>{
        window.at=when;
        return (await live(event,mode)).results.map(x=>x.status);
      };
      return [BATCH_GUEST_ENABLED,INSTALL_GUEST_DRAIN,(await buildGuestDrainLifecycle(config)('boot')).status,
        n.db.transaction('kv').objectStore('kv').keyPath,db.transaction('kv').objectStore('kv').keyPath];
    },{N,T,normal,ta,play,attemptId,version,midnight});
    assert.deepEqual(info,[false,false,'disabled',null,'id']);
    return page;
  }
  const wake=(p,when,event='heartbeat',mode)=>p.evaluate(args=>window.wake(args),[when,event,mode]);
  const a=await open(),b=await open();
  const old=await a.evaluate(()=>prepare()),current=await b.evaluate(()=>take());
  assert.equal(current,old+1);
  assert.deepEqual(await a.evaluate(gen=>capture(false,gen),old),[true,true]);
  assert.deepEqual(await wake(b,midnight,'pagehide'),['idle','idle']);
  const before=await a.evaluate(()=>inspect());
  assert.equal(before[0].state,'planned');assert.equal(before[1],undefined);
  await b.evaluate(gen=>capture(true,gen),current);
  const first=midnight+59999,due=first+120000;
  assert.deepEqual(await wake(a,first-1),['scheduled','scheduled']);
  assert.equal(calls.length,0);
  assert.deepEqual(await wake(a,first,'heartbeat',N),['retry']);
  assert.deepEqual(await counts(),{n:1,t:0});
  await toggle(N,false); // drain an already accepted prefix during receiver rollback
  await a.close();
  assert.deepEqual(await wake(b,first+1,'online'),['scheduled','accepted']);
  assert.deepEqual(await counts(),{n:1,t:1});
  const c=await open();
  assert.deepEqual(await wake(c,due-1,'pagehide',N),['scheduled']);
  assert.deepEqual(await c.evaluate(()=>wire),[]);
  assert.equal(calls.length,2);
  assert.deepEqual(await wake(c,due,'boot',N),['accepted']);
  assert.deepEqual(await c.evaluate(()=>wire),[[N,due]]);
  assert.deepEqual(await wake(b,due+60000),['idle','idle']);
  assert.deepEqual(calls.map(r=>r.path),['/launch-batch','/time-attack-launch-batch','/launch-batch']);
  assert.equal(calls[0].raw,calls[2].raw);
  assert.deepEqual(calls[0].answer,calls[2].answer);
  assert.deepEqual(JSON.parse(calls[0].raw).launches,[{launchId:normal,gameVersion:version,playDay:yesterday}]);
  assert.deepEqual(JSON.parse(calls[1].raw).launches,[{launchId:ta,gameVersion:version,playDay:today,family:'red'}]);
  const [nr,tr,...legacy]=await b.evaluate(()=>inspect());
  assert.deepEqual([nr,tr].map(x=>[x.launchId,x.state,x.becamePlayableAt]),
    [[normal,'acknowledged',midnight-1],[ta,'acknowledged',midnight]]);
  assert.deepEqual(legacy,[0,0]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(await counts(),{n:1,t:1});
  assert.deepEqual(await projected(),[]);
  await db.exec('update lab_ranking_private.kamereoru_batch_period_control_v1 set read_original_day=true');
  assert.deepEqual(await projected(),[{scope:N,launch_id:normal,play_day:yesterday},{scope:T,launch_id:ta,play_day:today}]);
  assert.deepEqual(await rows('select family from private.kamereoru_ta_launches'),[{family:'red'}]);
  assert.deepEqual(await rows('select scope,count(*)::int n from private.kamereoru_batch_receipts_v1 group by scope order by scope'),
    [{scope:N,n:1},{scope:T,n:1}]);
  console.log(engine+': original-day projection normal 1, red time attack 1');
}finally{await browser?.close();await db.close();}
