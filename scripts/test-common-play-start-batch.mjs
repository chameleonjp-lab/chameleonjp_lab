import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const src=(await readFile(new URL('../play-start.js',import.meta.url),'utf8'))
  // vm.Script evaluates the implementation with transport mocks, not ESM.
  .replace(/^export (?=(?:const|function) )/gm,'')
  .replace("import('./play-start-batch.mjs')","loadMockModule()")
  +'\nglobalThis.start=recordPlayStart;globalThis.handoff=PLAY_START_DURABLE_HANDOFF;';
const legacy='chameleonjp-lab:play-start:v1:';
const shadow='chameleonjp-lab:play-start-retained:v2:';
const ingress='chameleonjp-lab:play-start-batch-ingress:v2:';
const retry='chameleonjp-lab:play-start-legacy-retry:v2';
const uuid=n=>'00000000-1111-4000-8000-'+String(n).padStart(12,'0');
const startTime=Date.parse('2026-12-06T14:59:59Z');
const yieldToBrowser=()=>new Promise(r=>setImmediate(r));
function make({origin='https://chameleonjp-lab.github.io',disk=new Map(),activation=false,clock={now:startTime},network=[],batch=[],online=true,lock={held:false},random=()=>0}={}) {
  let n=500,jobs=0,mockTime=0,response=true,failImport=false,httpStatus=200,retryAfter="",storageFailed=false;
  class LocalDate extends Date{static now(){return clock.now;}}
  const listeners={};
  const storage={getItem:k=>disk.has(k)?disk.get(k):null,setItem:(k,v)=>{if(storageFailed)throw Error("storage unavailable");disk.set(k,String(v));},removeItem:k=>disk.delete(k),get length(){return disk.size;},key:n=>[...disk.keys()][n]??null};
  const window={location:{origin},addEventListener:(t,h)=>listeners[t]=h,dispatchEvent(){}};
  const state={window,document:{visibilityState:'visible',addEventListener:(t,h)=>listeners[t]=h},location:window.location,
    crypto:{randomUUID:()=>uuid(n++)}, Date:LocalDate, localStorage:storage, Math:Object.create(Math),
    clearTimeout(){},setTimeout(){return ++jobs;}, navigator:{onLine:online,locks:{request:async(_name,_o,cb)=>{
      if(lock.held)return cb(null);lock.held=true;try{return await cb({});}finally{lock.held=false;}}}},
    fetch:async(_url,my)=>{network.push(JSON.parse(my.body));return {ok:httpStatus===200,status:httpStatus,headers:{get:k=>k.toLowerCase()==='retry-after'?retryAfter:''},json:async()=>response};},
    loadMockModule:async()=>{if(failImport) throw Error('not deployed'); return {
      startPlayBatchInBrowser:()=>({record:async(...x)=>{batch.push(x);return true;},flush:async()=>{mockTime++;}}),
    };},
  };
  state.Math.random=random;
  const c=vm.createContext(state);
  vm.runInContext(activation?src.replace('Object.freeze({})',"Object.freeze({game:['cpu']})"):src,c);
  assert.equal(c.handoff,1);
  return {start:c.start,fire:t=>listeners[t](),network,batch,disk,
    setResponse:x=>response=x,setStorageFailed:x=>storageFailed=x,http:(status,ra='')=>{httpStatus=status;retryAfter=ra;},setImportFails:x=>failImport=x,online:x=>c.navigator.onLine=x,close:()=>mockTime};
}
for(const slug of ['kubitori_hyakushou','usagi_no_hoshihiroi','irregular','santa_-flyingdisc','korenanda', '100m_hashigo', 'sruatnec', 'bonnoumekkyaku_joyanokane']) {
  const disk=new Map();
  const network=[],clock={now:startTime},lock={held:false};
  const one=make({origin:'https://chameleonjp.com',disk,network,clock,lock});
  const two=make({origin:'https://chameleonjp.com',disk,network,clock,lock});
  const ids=Array.from({length:17},(_,i)=>uuid(100+i));
  for(const [i,id] of ids.entries()) (i%2 ? one : two).start(slug,{id,startedAt:startTime});
  one.setResponse(ids.slice(0,16));two.setResponse(ids.slice(0,16));
  clock.now+=59999;one.fire('pagehide');two.fire('online');await yieldToBrowser();
  assert.equal(network.length,0,'do not submit per run or early on tab close');
  clock.now++;one.fire('online');two.fire('online');await yieldToBrowser();
  assert.deepEqual(network,[{p_game_slug:slug,p_play_ids:ids.slice(0,16)}]);
  clock.now+=59999;two.fire('online');await yieldToBrowser();
  assert.equal(network.length,1);
  clock.now++;two.setResponse(true);two.fire('online');await yieldToBrowser();
  assert.deepEqual(network[1],{p_game_slug:slug,p_play_id:ids[16]});
  assert.ok(!ids.some(id=>disk.has(shadow+id)));
}
{
  const disk=new Map();
  for(let i=0;i<90;i++){const id=uuid(i);disk.set(legacy+id,JSON.stringify({id,slug:i%2?'game':'other',time:startTime-365*86400000+i}));}
  const lock={held:false},network=[],clock={now:startTime};
  const a=make({disk,clock,network,lock,online:false});
  assert.equal([...disk.keys()].filter(k=>k.startsWith(shadow)).length,90);
  // Old cached page trims its own valid keys. Mirrored IDs still remain V1.
  for(const k of [...disk.keys()])if(k.startsWith(legacy))disk.delete(k);
  a.online(true);a.setResponse(false);a.fire('online');
  const b=make({disk,clock,network,lock});b.fire('online');
  await yieldToBrowser();
  assert.equal(network.length,1);assert.equal(network[0].p_play_id,uuid(0));
  assert.ok(disk.has(shadow+uuid(0)));
  const due=JSON.parse(disk.get(retry)).due;
  clock.now=due-1;b.fire('online');await yieldToBrowser();
  assert.equal(network.length,1,'no bypass of retry window');
  clock.now=due;b.fire('online');await yieldToBrowser();
  assert.equal(network.length,2);assert.equal(network[1].p_play_id,uuid(1),'a single ambiguous old start does not block the rest');
  assert.ok(disk.has(shadow+uuid(0)));
  clock.now=due+60_000;b.fire('online');await yieldToBrowser();
  assert.equal(network.length,3);assert.equal(network[2].p_play_id,uuid(0));
  assert.equal([...disk.keys()].filter(k=>k.startsWith(shadow)).length,88);
}
{
  const clock={now:startTime},disk=new Map(),network=[],batch=[];
  const initial=make({disk,clock,network,batch,activation:true});
  initial.setImportFails(true);
  initial.start('game',{id:uuid(400),mode:'cpu'});
  initial.start('game',{id:uuid(401),mode:'pvp'});
  await yieldToBrowser();
  assert.ok(disk.has(ingress+uuid(400)));
  assert.ok(disk.has(shadow+uuid(401)));
  assert.equal(network.length,0);
  clock.now+=30_000;
  const b=make({disk,clock,network,batch,activation:false});
  b.fire('pagehide');
  await yieldToBrowser();
  assert.equal(batch.length,1);
  assert.deepEqual(batch[0],['game',uuid(400),startTime,'cpu']);
  assert.equal(disk.has(ingress+uuid(400)),false,'clear ingress only after IDB ack');
  assert.deepEqual(network,[{p_play_id:uuid(401),p_game_slug:'game'}],'close attempts only the deliberately separate legacy start');
  clock.now+=30_000;b.fire('online');await yieldToBrowser();
  assert.deepEqual(network,[{p_play_id:uuid(401),p_game_slug:'game'}]);
}
console.log('PASS: 90 legacy starts restored, old-tab trim, shared retry fence, v2 rollback drain, cross-mode/JST timestamp; no external network.');

{
  const disk=new Map(),clock={now:startTime},network=[],lock={held:false};
  const a=make({disk,clock,network,lock}),b=make({disk,clock,network,lock});
  a.start('game',{id:uuid(420)});
  b.start('other',{id:uuid(421)});
  await yieldToBrowser();
  assert.equal(network.length,0,'regular first starts still wait for the normal window');
  a.fire('pagehide');b.fire('pagehide');
  await yieldToBrowser();
  assert.equal(network.length,1,'close makes one attempt, even across tabs at the same millisecond');
  assert.equal(network[0].p_play_id,uuid(420));
  assert.ok(disk.has(shadow+uuid(421)),'later start remains durable');
  a.fire('pagehide');b.fire('pagehide');await yieldToBrowser();
  assert.equal(network.length,1,'a second hide must not bypass the send reservation');
  clock.now+=60001;b.fire('online');await yieldToBrowser();
  assert.equal(network.length,2);
  assert.equal(network[1].p_play_id,uuid(421));
}
{
  const clock={now:startTime},disk=new Map(),network=[];
  const a=make({disk,clock,network});
  a.http(429,'180');
  a.start('game',{id:uuid(422)});
  a.fire('pagehide');
  await yieldToBrowser();assert.equal(network.length,1);
  assert.ok(disk.has(shadow+uuid(422)));
  const b=make({disk,clock,network});
  clock.now+=179999;b.fire('pagehide');await yieldToBrowser();
  assert.equal(network.length,1,'reloading or hiding must honor Retry-After');
  clock.now+=2;b.fire('pagehide');await yieldToBrowser();
  assert.equal(network.length,2,'same UUID retries after the limit');
  assert.equal(network[1].p_play_id,uuid(422));
}
{
  const network=[],disk=new Map(),a=make({disk,network,online:false});
  a.start('game',{id:uuid(423)});a.fire('pagehide');await yieldToBrowser();
  assert.equal(network.length,0);
  assert.ok(disk.has(shadow+uuid(423)),'offline close must preserve the start');
}
console.log('PASS: initial close only, cooldown, Retry-After and offline durability.');

{
  const disk=new Map(),network=[],clock={now:startTime+72000};
  const a=make({disk,clock,network,online:false});
  a.setStorageFailed(true);
  const original={id:uuid(425),mode:'default',startedAt:startTime};
  assert.equal(a.start('game',original),false,'RAM alone must not acknowledge handoff');
  assert.equal(disk.has(shadow+uuid(425)),false);
  a.setStorageFailed(false);
  assert.equal(a.start('game',original),true,'retry must persist the original receipt');
  assert.equal(JSON.parse(disk.get(shadow+uuid(425))).time,startTime,'deferred handoff keeps the original JST date');
  assert.equal(a.start('other',original),false,'same UUID does not change game ownership');
  assert.equal(a.start('game',{...original,mode:'pvp'}),false,'same UUID does not change mode ownership');
  assert.equal(a.start('game',{...original,startedAt:startTime+1}),false,'same UUID does not change original timestamp');
  assert.equal(a.start('game',{id:uuid(426),startedAt:clock.now+60001}),false,'future time does not poison a queue');
  assert.equal(a.start('game',original),true,'exact replay already retained');
  assert.equal([...disk.keys()].filter(k=>k.startsWith(shadow)).length,1);
}
console.log('PASS: durable handoff receipt, original JST date, no acknowledgement on failed storage.');

{
  const disk=new Map(),network=[],batch=[],clock={now:startTime+120000};
  const old=uuid(428), acceptedGone=uuid(429);
  disk.set(legacy+old,JSON.stringify({id:old,slug:'game',mode:'cpu',time:clock.now-1000}));
  const a=make({disk,clock,network,batch,online:false,activation:true});
  assert.equal(a.start('game',{id:old,mode:'cpu',startedAt:startTime,legacyOwned:true}),true);
  assert.equal(JSON.parse(disk.get(shadow+old)).time,clock.now-1000,'retain the previous legacy timestamp');
  assert.equal(a.start('game',{id:acceptedGone,mode:'cpu',startedAt:startTime,legacyOwned:true}),true);
  assert.ok(disk.has(shadow+acceptedGone),'an already-acknowledged legacy ID may have no local copy; replay v1 only');
  assert.equal(disk.has(ingress+acceptedGone),false,'legacy ownership never turns into scalar credit');
  a.online(true);a.fire('pagehide');await yieldToBrowser();
  assert.deepEqual(network,[{p_play_id:acceptedGone,p_game_slug:'game'}]);
  assert.equal(batch.length,0);
}
console.log('PASS: old receipt ownership remains V1 across bounded replay even after a mode is enabled.');

{
  const disk=new Map(),network=[],batch=[],clock={now:startTime+50_000};
  const request={id:uuid(460),mode:'cpu',startedAt:startTime,requireBatch:true};
  const off=make({disk,network,batch,clock});
  assert.equal(off.start.batchOnlyProtocol,1);
  assert.equal(off.start('game',request),false,'a game must keep the same receipt while rollout is off');
  assert.equal(off.start('game',{...request,id:undefined}),false,'never generate a new ID for owned V2');
  assert.equal(off.start('game',{...request,startedAt:undefined}),false,'never reset the start date');
  assert.equal(off.start('game',{...request,legacyOwned:true}),false,'old and new authority cannot be combined');
  assert.equal(disk.has(shadow+request.id),false);
  assert.equal(disk.has(ingress+request.id),false);
  off.fire('pagehide');await yieldToBrowser();
  assert.deepEqual(network,[]);
  const on=make({disk,network,batch,clock,activation:true});
  assert.equal(on.start('game',request),true);
  await yieldToBrowser();
  assert.deepEqual(batch,[['game',request.id,startTime,'cpu']]);
  assert.deepEqual(network,[]);
}
{
  const disk=new Map(),network=[],batch=[],clock={now:startTime+60_000};
  const id=uuid(461),req={id,mode:'cpu',startedAt:startTime,requireBatch:true};
  disk.set(shadow+id,JSON.stringify({id,mode:'cpu',slug:'game',time:startTime}));
  const on=make({disk,network,batch,clock,activation:true,online:false});
  assert.equal(on.start('game',req),false,'do not switch a receipt already owned by V1');
  assert.equal(disk.has(shadow+id),true);
  assert.equal(disk.has(ingress+id),false);
  assert.deepEqual(batch,[]);
  const other=uuid(462);disk.set(ingress+other,JSON.stringify({id:other,mode:'cpu',slug:'game',time:startTime}));
  const off=make({disk,network,batch,clock,activation:false});
  assert.equal(off.start('game',{...req,id:other}),true,'an already-owned V2 ingress can still drain after OFF');
  await yieldToBrowser();
  assert.deepEqual(batch,[['game',other,startTime,'cpu']]);
  assert.equal(disk.has(shadow+other),false);
}
console.log('PASS: strict V2 handoff rejects stale/off, missing ID/date and legacy ownership; no V1 fallback, existing V2 still drains.');

{
  const t0=startTime,clock={now:t0},disk=new Map(),network=[],lock={held:false};
  const first=uuid(491),later=uuid(492);
  const a=make({disk,clock,network,lock});
  a.http(522);
  assert.equal(a.start('game',{id:first,startedAt:t0}),true);
  a.fire('pagehide');await yieldToBrowser();
  const firstRetry=JSON.parse(disk.get(retry));
  assert.equal(firstRetry.attempts,1);
  assert.equal(firstRetry.due-t0,60_000);
  assert.equal(JSON.parse(disk.get(shadow+first)).time,t0);
  clock.now=t0+30_000;
  const b=make({disk,clock,network,lock});b.http(522);
  assert.equal(b.start('other',{id:later,startedAt:clock.now}),true);
  b.fire('pagehide');b.fire('online');a.fire('pagehide');await yieldToBrowser();
  assert.equal(network.length,1,'reopen + online + repeated close cannot burst through cooldown');
  clock.now=firstRetry.due;
  b.fire('online');a.fire('online');await yieldToBrowser();
  assert.equal(network.length,2);
  assert.deepEqual(network[0],network[1]);
  const secondRetry=JSON.parse(disk.get(retry));
  assert.equal(secondRetry.attempts,2);
  assert.equal(secondRetry.due-clock.now,120_000);
  assert.ok(disk.has(shadow+first));assert.ok(disk.has(shadow+later));
  const c=make({disk,clock,network,lock});
  clock.now=secondRetry.due-1;c.fire('pagehide');await yieldToBrowser();assert.equal(network.length,2);
  clock.now=secondRetry.due;c.fire('online');await yieldToBrowser();assert.equal(network.length,3);
  assert.deepEqual(network[2],network[0]);assert.equal(disk.has(shadow+first),false);
  clock.now+=60_000;c.fire('pagehide');await yieldToBrowser();assert.equal(network.length,4);
  assert.deepEqual(network[3],{p_play_id:later,p_game_slug:'other'});assert.equal(disk.has(shadow+later),false);
}
console.log('PASS: legacy 522 logged twice; 60s then 120s retry, no reopen/close burst, both known identities remain until matching accept responses; mocked HTTP.');

{
  const id=uuid(880), raw=JSON.stringify({id,slug:'game',time:startTime});
  const disk=new Map([[shadow+id,'{"truncated":'],[legacy+id,raw]]);
  const network=[],clock={now:startTime};
  const a=make({disk,network,clock,online:false});
  assert.equal(disk.get(legacy+id),raw);
  assert.equal(disk.get(shadow+id),'{"truncated":');
  a.online(true);a.fire('online');await yieldToBrowser();
  assert.deepEqual(network,[{p_play_id:id,p_game_slug:'game'}], 'valid V1 original remains deliverable');
  assert.equal(disk.has(legacy+id),false,'ack removes only a verified original');
  assert.equal(disk.get(shadow+id),'{"truncated":','preserve unreadable shadow unchanged');
  clock.now+=180000;a.fire('online');await yieldToBrowser();
  assert.equal(network.length,1,'unreadable shadow cannot re-submit');
}

{
  const results=[];
  const cases=[
    [0,429,"120"],
    [0.5,429,"120"],
    [0.8,503,new Date(startTime+120_000).toUTCString()],
    [0.8,429,"3600"],
  ];
  for(const [sample,status,header] of cases){
    const clock={now:startTime},disk=new Map(),network=[];
    const a=make({clock,disk,network,random:()=>sample});
    const id=uuid(800+results.length);
    a.http(status,header);
    assert.equal(a.start('game',{id,startedAt:startTime}),true);
    a.fire('pagehide');await yieldToBrowser();
    const due=JSON.parse(disk.get(retry)).due;
    assert.equal(network.length,1);
    const b=make({clock,disk,network,random:()=>0});
    clock.now=due-1;
    b.fire('online');b.fire('pagehide');a.fire('online');await yieldToBrowser();
    assert.equal(network.length,1);
    clock.now=due;b.fire('online');await yieldToBrowser();
    assert.deepEqual(network,[{p_play_id:id,p_game_slug:'game'},{p_play_id:id,p_game_slug:'game'}]);
    assert.equal(disk.has(shadow+id),false,'matching acceptance drains the original receipt');
    results.push(due-startTime);
  }
  assert.deepEqual(results,[120_000,125_000,128_000,3_600_000],
    "seconds and HTTP date headers should spread, without extending the existing one-hour bound");
  console.log('PASS: legacy Retry-After floors, bounded spread and same-ID recovery, no external network.');
}

for (const origin of ['https://chameleonjp-lab.github.io','https://chameleonjp.com',
    'https://chameleonjp.com.invalid','https://www.chameleonjp.com','http://chameleonjp.com','https://chameleonjp.com:8443']){
  const {start,disk,network,fire}=make({origin});
  const id=uuid(986);
  const allowed=origin==='https://chameleonjp-lab.github.io' || origin==='https://chameleonjp.com';
  assert.equal(start('game',{id,startedAt:startTime}),allowed,origin);
  if(allowed) fire('pagehide');
  await yieldToBrowser();
  assert.deepEqual(network,allowed?[{p_play_id:id,p_game_slug:'game'}]:[],origin);
  if(!allowed) assert.equal(disk.size,0);
}
console.log('PASS: both public origins, no receipts or requests on other origins.');
