import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=(await readFile(new URL('../play-start.js',import.meta.url),'utf8')).replace(/^export /gm,'');
const shadow='chameleonjp-lab:play-start-retained:v2:';
const retry='chameleonjp-lab:play-start-legacy-retry:v2';
const id=n=>'10101010-1111-4111-8111-'+String(n).padStart(12,'0');
const origin=Date.parse('2026-12-31T14:59:59.999Z'), minute=60000;
function client(decide,random=0){
  const disk=new Map(),calls=[];
  let now=origin,tab;
  const row=n=>JSON.parse(disk.get(shadow+id(n))??'null');
  function reopen(){
    tab={
      navigator:{onLine:false},location:{origin:'https://chameleonjp.com'},
      Date:class extends Date{static now(){return now}},Math:Object.assign(Object.create(Math),{random:()=>random}),
      localStorage:{get length(){return disk.size},key:i=>[...disk.keys()][i],
        getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)},
      setTimeout(){},clearTimeout(){},fetch:async(_url,options)=>{
        const body=JSON.parse(options.body);
        calls.push({at:now,slug:body.p_game_slug,ids:body.p_play_ids??[body.p_play_id]});
        const result=decide(calls.at(-1),calls.length);
        return result?.status ? result : {ok:true,json:async()=>result};
      }
    };
    runInNewContext(source,tab);tab.recover();
  }
  reopen();
  function add(slug,n,time=now){
    assert.equal(tab.recordPlayStart(slug,{id:id(n),startedAt:time}),true);
  }
  async function slot(t,closing=false){
    now=origin+t;tab.navigator.onLine=true;
    const before=calls.length;
    await Promise.all([tab.drainLegacy(closing),tab.drainLegacy(closing)]);
    tab.navigator.onLine=false;
    assert.ok(calls.length-before<=1,'two wakes share a dispatch slot');
  }
  return {row,add,slot,calls,disk,reopen};
}
test('16 older parked starts cannot occupy all 121 windows across a JST boundary',async()=>{
  for(const random of [0,0.9999]){
    const c=client(p=>p.slug==='other',random);
    for(let i=0;i<16;i++)c.add('kakomare',i,origin-16+i);
    c.add('other',16);
    for(let t=1;t<=121;t++){
      c.reopen();await c.slot(t*minute);
      await c.slot((t+1)*minute-1,true);
    }
    const served=c.calls.filter(x=>x.slug==='other');
    assert.equal(served.length,1);
    assert.equal(served[0].at,origin+2*minute);
    assert.equal(c.row(16),null);
    for(let n=0;n<16;n++){
      assert.equal(c.row(n).id,id(n));assert.equal(c.row(n).time,origin-16+n);
    }
    for(let i=1;i<c.calls.length;i++)assert.ok(c.calls[i].at-c.calls[i-1].at>=minute);
  }
});
test('continuous new arrivals cannot suppress a ready sibling behind a parked entry',async()=>{
  const c=client(p=>p.slug==='a');
  c.add('a',1,origin-10);c.add('b',2,origin-9);c.add('b',3,origin-8);
  c.disk.set(shadow+id(2),JSON.stringify({...c.row(2),retryNotBefore:origin+15*minute,itemAttempts:7}));
  for(let i=1;i<=14;i++){
    c.add('a',100+i);c.reopen();await c.slot(i*minute);
  }
  assert.equal(c.calls[1].ids[0],id(3));
  assert.ok(!c.calls.some(p=>p.ids.includes(id(2))));
  assert.equal(c.row(2).retryNotBefore,origin+15*minute);
});
test('three continuously eligible slugs, even when all have refusals; FIFO inside each slug',async()=>{
  const c=client(()=>false);
  for(const [i,g] of ['a','b','c'].entries()){
    for(let j=9;j>=0;j--)c.add(g,100*i+j,origin-100+i*10+j);
  }
  for(let i=1;i<=6;i++){c.reopen();await c.slot(i*minute)}
  assert.deepEqual(c.calls.map(p=>p.slug),['a','b','c','a','b','c']);
  for(const [i,g] of ['a','b','c'].entries()){
    assert.equal(c.calls[i].ids[0],id(i*100));
    assert.equal(c.calls[i+3].ids[0],id(i*100)); // now eligible again
    assert.equal(c.row(i*100).slug,g);
  }
});
test('partial list removes only accepted siblings, empty reply parks the rest',async()=>{
  const c=client((p,n)=>p.slug==='other'?true:n===1?[id(2)]:[]);
  for(let i=1;i<=4;i++)c.add('liquid_reversi',i,origin-5+i);
  c.add('other',5);
  await c.slot(minute);assert.equal(c.row(2),null);
  for(const n of [1,3,4])assert.equal(c.row(n).time,origin-5+n);
  c.reopen();await c.slot(2*minute);assert.equal(c.row(5),null);
  await c.slot(3*minute);
  assert.deepEqual(c.calls.map(x=>x.slug),['liquid_reversi','other','liquid_reversi']);
  assert.deepEqual(c.calls[2].ids,[id(1),id(3),id(4)]);
  for(const n of [1,3,4])assert.ok(c.row(n).retryNotBefore>origin+3*minute);
});
test('global 503 deadline, retry identity, disappearing cursor slug and empty queue',async()=>{
  const c=client((_,n)=>n===2?{ok:false,status:503,headers:{get:()=>'600'}}:true);
  c.add('b',1,origin-2);c.add('a',2,origin-1);c.add('c',3);
  await c.slot(minute);c.reopen();await c.slot(2*minute);
  assert.equal(JSON.parse(c.disk.get(retry)).due,origin+12*minute);
  c.reopen();await c.slot(12*minute-1,true);assert.equal(c.calls.length,2);
  await c.slot(12*minute);await c.slot(13*minute);
  assert.deepEqual(c.calls.map(p=>p.ids[0]),[id(1),id(3),id(3),id(2)]);
  c.reopen();await c.slot(60*minute,true);assert.equal(c.calls.length,4);
});

test('a future cursor cannot override the first eligible FIFO dispatch',async()=>{
  const c=client(()=>true);
  c.disk.set(retry,JSON.stringify({due:origin,attempts:0,turn:{at:origin+minute+1,slug:'a'}}));
  c.reopen();
  c.add('a',11,origin-2);c.add('b',12,origin-1);
  await c.slot(minute);
  assert.equal(c.calls[0].ids[0],id(11),'ignore a future cursor');
  c.reopen();await c.slot(2*minute);
  assert.equal(c.calls[1].ids[0],id(12));
});

// Real journal functions over a sequential request stub. This does not prove
// IndexedDB crash durability or simulate competing native transactions.
for(const interrupted of [false,true])test('journal single and list survive '+(interrupted?'an interrupted reservation and stale completion':'a fresh module'),async()=>{
  const journal=(await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8')).replace(/^export /gm,'');
  for(const game of ['kakomare','rotation_reversi']){
    const rows=new Map(),posts=[];
    let now=origin,tab;
    const request=result=>{
      const r={result};queueMicrotask(()=>r.onsuccess());return r;
    };
    const store={
      get:k=>request(structuredClone(rows.get(k))),
      getAll:()=>request(structuredClone([...rows.values()])),
      put:r=>request(rows.set(r.id,structuredClone(r))),
      delete:k=>request(rows.delete(k))
    };
    const indexedDB={open:()=>request({transaction(){
      const tx={objectStore:()=>store};setImmediate(()=>tx.oncomplete());return tx;
    }})};
    const start=(slug,n,time)=>rows.set(id(n),{id:id(n),slug,time,batch:false,mode:'default'});
    const boot=async()=>{
      tab={indexedDB,navigator:{onLine:false},crypto:{randomUUID:()=>id(99)},AbortSignal,
        location:{origin:'https://chameleonjp.com'},Date:class extends Date{static now(){return now}},
        Math:Object.assign(Object.create(Math),{random:()=>0}),setTimeout(){},clearTimeout(){},
        fetch:async(_,opts)=>{
          const body=JSON.parse(opts.body);posts.push(body);
          return {ok:true,json:async()=>body.p_game_slug==='other'?true:body.p_play_ids?[id(2)]:false};
        }
      };
      tab.journal=runInNewContext(journal+';({readFallbackState,readLegacyRetry,removeFallback,reserveLegacyRetry,finishLegacyRetry,LEGACY_ITEM_BACKOFF,reserveRotationLegacyList,finishRotationLegacyList,promoteRotationLegacyRow})',tab);
      runInNewContext(source.replace(/import\('\.\/play-start-backup\.mjs[^)]*\)/g,'Promise.resolve(journal)'),tab);
      await tab.recoverFallback();tab.navigator.onLine=true;
    };
    start(game,1,origin-3);start(game,2,origin-2);start(game,3,origin-1);start('other',4,origin);
    if(interrupted){
      now+=minute;await boot();
      // A different tab already took the slot after this one had read its queue.
      const winner={slug:game,at:now-minute};
      rows.set('legacy-retry',{id:'legacy-retry',due:now,attempts:0,turn:winner});
      const other=tab.journal;
      const reserve=()=>game==='kakomare'
        ?other.reserveLegacyRetry(rows.get(id(1)),now,now+minute)
        :other.reserveRotationLegacyList([rows.get(id(1)),rows.get(id(2))],now,now+minute);
      const finish=(claim,turn)=>game==='kakomare'
        ?other.finishLegacyRetry(claim,claim.due,0,undefined,turn)
        :other.finishRotationLegacyList(claim,claim.due,0,[],[],turn);
      const first=(await reserve()).claim;
      assert.deepEqual(rows.get('legacy-retry').turn,winner,'reservation retains prior turn');
      await tab.drainLegacy(false);
      assert.equal(posts.length,0);
      assert.equal(runInNewContext('lastTurn?.slug',tab),game,'retry observes newer journal cursor');
      now+=minute;
      const second=(await reserve()).claim;
      assert.deepEqual(rows.get('legacy-retry').turn,winner);
      // Neither a crashed tab nor a late callback can rewrite the next lease.
      const leased=structuredClone(rows.get('legacy-retry'));
      await finish(first,{slug:'stale',at:first.startedAt});
      assert.deepEqual(rows.get('legacy-retry'),leased);
      now+=minute-1;await boot();await tab.drainLegacy(true);assert.equal(posts.length,0);
      now++;await boot();await tab.drainLegacy(false);
      assert.equal(posts.length,1);
      assert.equal(posts[0].p_play_id,id(4),'resume chooses the next eligible slug');
      const settled=structuredClone(rows.get('legacy-retry'));
      assert.equal(settled.turn.slug,'other');
      await finish(second,{slug:'stale',at:second.startedAt});
      assert.deepEqual(rows.get('legacy-retry'),settled);
      // A later network error must not downgrade the committed cursor.
      now+=minute;const third=(await reserve()).claim;
      await finish(third,winner);
      assert.deepEqual(rows.get('legacy-retry').turn,settled.turn);
      assert.equal(rows.get(id(1)).time,origin-3);
      continue;
    }
    now+=minute;await boot();await tab.drainLegacy(false);
    assert.equal(posts.length,1);assert.equal(rows.get('legacy-retry').turn.slug,game);
    assert.equal(rows.get(id(1)).time,origin-3);
    if(game==='rotation_reversi'){
      assert.deepEqual(posts[0].p_play_ids,[id(1),id(2),id(3)]);
      assert.ok(!rows.has(id(2)));assert.equal(rows.get(id(3)).time,origin-1);
      // Simulate a new, older-than-other receipt recovered from storage.
      start(game,5,origin-1);
    }
    now+=minute-1;await boot();await tab.drainLegacy(true);assert.equal(posts.length,1);
    now++;await boot();await tab.drainLegacy(false);
    assert.equal(posts[1].p_play_id,id(4));
    assert.equal(rows.get('legacy-retry').turn.slug,'other');
    assert.equal(rows.get(id(1)).time,origin-3);
  }
});
