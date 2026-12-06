import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const src=(await readFile(new URL('../play-start.js',import.meta.url),'utf8'))
  .replace('export function recordPlayStart','function recordPlayStart')
  .replace("import('./play-start-batch.mjs')","loadMockModule()")
  +'\nglobalThis.start=recordPlayStart;';
const legacy='chameleonjp-lab:play-start:v1:';
const shadow='chameleonjp-lab:play-start-retained:v2:';
const ingress='chameleonjp-lab:play-start-batch-ingress:v2:';
const retry='chameleonjp-lab:play-start-legacy-retry:v2';
const uuid=n=>'00000000-1111-4000-8000-'+String(n).padStart(12,'0');
const startTime=Date.parse('2026-12-06T14:59:59Z');
const yieldToBrowser=()=>new Promise(r=>setImmediate(r));
function make({disk=new Map(),activation=false,clock={now:startTime},network=[],batch=[],online=true,lock={held:false}}={}) {
  let n=500,jobs=0,mockTime=0,response=true,failImport=false;
  class LocalDate extends Date{static now(){return clock.now;}}
  const listeners={};
  const storage={getItem:k=>disk.has(k)?disk.get(k):null,setItem:(k,v)=>disk.set(k,String(v)),removeItem:k=>disk.delete(k),get length(){return disk.size;},key:n=>[...disk.keys()][n]??null};
  const window={location:{origin:'https://chameleonjp-lab.github.io'},addEventListener:(t,h)=>listeners[t]=h,dispatchEvent(){}};
  const state={window,document:{visibilityState:'visible',addEventListener:(t,h)=>listeners[t]=h},location:window.location,
    crypto:{randomUUID:()=>uuid(n++)}, Date:LocalDate, localStorage:storage, Math:Object.create(Math),
    clearTimeout(){},setTimeout(){return ++jobs;}, navigator:{onLine:online,locks:{request:async(_name,_o,cb)=>{
      if(lock.held)return cb(null);lock.held=true;try{return await cb({});}finally{lock.held=false;}}}},
    fetch:async(_url,my)=>{network.push(JSON.parse(my.body));return {ok:true,headers:{get:()=>''},json:async()=>response};},
    loadMockModule:async()=>{if(failImport) throw Error('not deployed'); return {
      startPlayBatchInBrowser:()=>({record:async(...x)=>{batch.push(x);return true;},flush:async()=>{mockTime++;}}),
    };},
  };
  state.Math.random=()=>0;
  const c=vm.createContext(state);
  vm.runInContext(activation?src.replace('Object.freeze({})',"Object.freeze({game:['cpu']})"):src,c);
  return {start:c.start,fire:t=>listeners[t](),network,batch,disk,
    setResponse:x=>response=x,setImportFails:x=>failImport=x,online:x=>c.navigator.onLine=x,close:()=>mockTime};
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
  assert.equal(network.length,0,'toggle and failed import do not reroute');
  clock.now+=30_000;b.fire('online');await yieldToBrowser();
  assert.deepEqual(network,[{p_play_id:uuid(401),p_game_slug:'game'}]);
}
console.log('PASS: 90 legacy starts restored, old-tab trim, shared retry fence, v2 rollback drain, cross-mode/JST timestamp; no external network.');
