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

for (const useJournal of [false,true]) {
  const game=useJournal?'rotation_reversi':'liquid_reversi';
  async function fixture(decide,{withLocalStorage=false}={}) {
    if (!useJournal) {
      const c=client(decide);
      return {...c,raw(n,time){c.disk.set(shadow+id(n),JSON.stringify({id:id(n),slug:game,time}));}};
    }
    const rows=new Map(),calls=[],disk=new Map(),blockedHandoff=new Set();
    const journal=(await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8')).replace(/^export /gm,'');
    const request=result=>{
      const req={result};queueMicrotask(()=>req.onsuccess());return req;
    };
    const store={
      get:k=>request(structuredClone(rows.get(k))),
      getAll:()=>request(structuredClone([...rows.values()])),
      put:r=>request(rows.set(r.id,structuredClone(r))),
      delete:k=>request(rows.delete(k)),
    };
    const indexedDB={open:()=>request({transaction(){
      const tx={objectStore:()=>store};setImmediate(()=>tx.oncomplete());return tx;
    }})};
    let now=origin;
    function add(slug,n,time=origin,mode='default',batch=false) {
      rows.set(id(n),{id:id(n),slug,time,batch,mode});
    }
    const addLocal=(slug,n,time,mode='default')=>disk.set(shadow+id(n),JSON.stringify({id:id(n),slug,time,mode}));
    const localRow=n=>JSON.parse(disk.get(shadow+id(n))??'null');
    const localStorage={get length(){return disk.size},key:i=>[...disk.keys()][i],
      getItem:k=>disk.get(k)??null,removeItem:k=>disk.delete(k),
      setItem(k,v){if(blockedHandoff.has(k))throw Error('local copy unavailable for this ID');disk.set(k,v);}};
    async function boot(delta) {
      now=origin+delta;
      const tab={indexedDB,...(withLocalStorage?{localStorage}:{}),navigator:{onLine:false},AbortSignal,crypto:{randomUUID:()=>id(9000)},
        location:{origin:'https://chameleonjp.com'},Date:class extends Date{static now(){return now}},
        Math:Object.assign(Object.create(Math),{random:()=>0}),setTimeout(){},clearTimeout(){},
        fetch:async(_url,options)=>{
          const body=JSON.parse(options.body);
          calls.push({at:now,slug:body.p_game_slug,ids:body.p_play_ids??[body.p_play_id],isList:Array.isArray(body.p_play_ids)});
          return {ok:true,json:async()=>decide(calls.at(-1),calls.length)};
        }};
      tab.journal=runInNewContext(journal+';({readFallbackState,readLegacyRetry,removeFallback,reserveLegacyRetry,finishLegacyRetry,LEGACY_ITEM_BACKOFF,reserveRotationLegacyList,finishRotationLegacyList,promoteRotationLegacyRow})',tab);
      runInNewContext(source.replace(/import\('\.\/play-start-backup\.mjs[^)]*\)/g,'Promise.resolve(journal)'),tab);
      await tab.recoverFallback();
      return tab;
    }
    async function slot(delta,closing=false) {
      const tab=await boot(delta);tab.navigator.onLine=true;
      const before=calls.length;
      await Promise.all([tab.drainLegacy(closing),tab.drainLegacy(closing)]);
      await runInNewContext('fallbackWrites',tab);
      assert.ok(calls.length-before<=1,'two wakes share a dispatch slot');
    }
    async function claim(n,from,due) {
      const tab=await boot(from);
      return tab.journal.reserveRotationLegacyList([rows.get(id(n))],origin+from,origin+due);
    }
    return {calls,add,slot,claim,addLocal,localRow,row:n=>rows.get(id(n))??null,raw:(n,time)=>add(game,n,time),
      preventPromotion:n=>blockedHandoff.add(shadow+id(n)),allowPromotion:n=>blockedHandoff.delete(shadow+id(n))};
  }
  test(game+': late starts fill each 16-entry list in original time order across partial receipt and reopen',async()=>{
    const c=await fixture((p,n)=>p.slug==='other'||(!useJournal&&p.ids.length===1)?true:n===1?[id(1),id(3)]:p.ids);
    const sequence=Array.from({length:19},(_,k)=>k+1);
    for(const n of [...sequence].reverse())c.add(game,n,origin-20+n);
    c.add('other',20,origin);
    c.reopen?.();
    await c.slot(minute);
    assert.deepEqual(c.calls[0].ids,sequence.slice(0,16).map(id));
    assert.equal(c.row(1),null);assert.equal(c.row(3),null);
    for(const n of sequence.filter(n=>n!==1&&n!==3))assert.equal(c.row(n).time,origin-20+n);
    c.reopen?.();await c.slot(2*minute-1,true);
    assert.equal(c.calls.length,1);await c.slot(2*minute);assert.equal(c.row(20),null);
    c.reopen?.();await c.slot(3*minute);
    assert.deepEqual(c.calls.map(p=>p.slug),[game,'other',game]);
    const pending=sequence.filter(n=>n!==1&&n!==3);
    assert.deepEqual(c.calls[2].ids,pending.slice(0,16).map(id));
    assert.equal(c.row(19).time,origin-1);
    c.reopen?.();await c.slot(4*minute);
    assert.deepEqual(c.calls[3].ids,[id(19)]);
    c.reopen?.();await c.slot(5*minute,true);assert.equal(c.calls.length,4);
  });
  test(game+': same-time IDs keep the old storage order without sending malformed time rows',async()=>{
    for(const order of [[32,31],[31,32]]){
      const c=await fixture(p=>p.ids);
      for(const n of order)c.add(game,n,origin-10);
      c.raw(40,-1);c.raw(41,'1');c.raw(42,null);
      c.reopen?.();await c.slot(minute);
      assert.deepEqual(c.calls.map(p=>p.ids),[order.map(id)]);
      assert.deepEqual([c.row(40)?.time,c.row(41)?.time,c.row(42)?.time],[-1,'1',null]);
    }
  });
  if(useJournal) {
    test('equal-time journal ID cannot steal or enter the first retained LocalStorage list',async()=>{
      const c=await fixture(p=>p.ids,{withLocalStorage:true});
      const time=origin-25;
      c.addLocal(game,208,time);c.addLocal(game,211,time);
      c.add(game,202,time);c.preventPromotion(202);
      c.add(game,201,time,'default',true);
      await c.slot(minute);
      assert.deepEqual(c.calls.map(p=>p.ids),[[id(208),id(211)]]);
      assert.equal(c.localRow(208),null);assert.equal(c.localRow(211),null);
      assert.equal(c.row(202).time,time);assert.equal(c.localRow(202),null);
      assert.equal(c.row(201).batch,true);
      await c.slot(2*minute-1,true);assert.equal(c.calls.length,1);
      c.allowPromotion(202);await c.slot(2*minute);
      assert.deepEqual(c.calls.map(p=>p.ids),[[id(208),id(211)],[id(202)]]);
      assert.equal(c.row(202),null);assert.equal(c.localRow(202),null);
      assert.equal(c.row(201).time,time);
    });
    test('active journal lease blocks LocalStorage promotion and dispatch until its exact deadline',async()=>{
      const c=await fixture(p=>p.ids,{withLocalStorage:true});
      const time=origin-25;
      c.addLocal(game,208,time);c.addLocal(game,211,time);
      c.add(game,202,time);c.preventPromotion(202);
      const lease=(await c.claim(202,minute,2*minute)).claim;
      assert.deepEqual(Array.from(lease.rows,r=>r.id),[id(202)]);
      c.allowPromotion(202);
      await c.slot(2*minute-1,true);
      assert.equal(c.calls.length,0);
      assert.equal(c.localRow(202),null);assert.equal(c.row(202).time,time);
      assert.equal(c.localRow(208).time,time);assert.equal(c.localRow(211).time,time);
      await c.slot(2*minute);
      assert.deepEqual(c.calls.map(p=>p.ids),[[id(208),id(211),id(202)]]);
      assert.equal(c.localRow(202),null);assert.equal(c.row(202),null);
    });
    test('older journal-owned list wins without taking later LocalStorage or unripe journal rows',async()=>{
      const c=await fixture(p=>p.ids,{withLocalStorage:true});
      const time=origin-25;
      c.add(game,225,time);c.add(game,217,time+1);c.preventPromotion(225);c.preventPromotion(217);
      c.addLocal(game,214,time+5);
      c.add(game,219,origin+1);c.preventPromotion(219);
      await c.slot(minute);
      assert.deepEqual(c.calls.map(p=>p.ids),[[id(225),id(217)]]);
      assert.equal(c.row(225),null);assert.equal(c.row(217),null);
      assert.equal(c.localRow(214).time,time+5);assert.equal(c.row(219).time,origin+1);
    });
    test('Porch Pirate still selects first mode before assembling only default-mode lists',async()=>{
      const slug='porch_pirate', c=await fixture(p=>p.isList?p.ids:true,{withLocalStorage:true});
      const time=origin-25;
      c.addLocal(slug,250,time,'night');
      c.addLocal(slug,249,time);c.addLocal(slug,248,time+1);
      c.addLocal(slug,246,time+2,'night');
      await c.slot(minute);await c.slot(2*minute);await c.slot(3*minute);
      assert.deepEqual(c.calls.map(({ids,isList})=>[ids,isList]),[
        [[id(250)],false],[[id(249),id(248)],true],[[id(246)],false],
      ]);
    });
  }
}

test('equal times across games do not change which game gets the first turn',async()=>{
  const c=client(p=>p.slug==='liquid_reversi'?p.ids:true);
  c.add('other',80,origin-10);
  c.add('liquid_reversi',32,origin-10);c.add('liquid_reversi',31,origin-10);
  c.reopen();await c.slot(minute);c.reopen();await c.slot(2*minute);
  assert.deepEqual(c.calls.map(p=>[p.slug,p.ids]),[['other',[id(80)]],['liquid_reversi',[id(32),id(31)]]]);
});


// Private regression candidate: prove a previous bundle cannot erase new order metadata.
test('IDB advisory turn survives a legacy writer without changing retry authority',async()=>{
  const journalSource=(await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8')).replace(/^export /gm,'');
  const key='legacy-turn-v2', lease='legacy-retry', epoch=Date.parse('2027-01-01T00:00:00+09:00');
  const first={id:id(901),slug:'first_game',mode:'default',batch:false,time:epoch-120000};
  const next={id:id(902),slug:'second_game',mode:'default',batch:false,time:epoch-110000};
  const saved=new Map([[first.id,first],[next.id,next]]);
  let now=epoch, failSideGet=false, failSidePut=false, failPrimary=false, abortCount=0;
  const req=(action,fail=false)=>{
    const r={};
    queueMicrotask(()=>{
      if(fail){r.error=Error('simulated IDB request fault');r.onerror?.();return;}
      r.result=action();r.onsuccess?.();
    });
    return r;
  };
  const store={
    get:k=>req(()=>structuredClone(saved.get(k)),(k===key&&failSideGet)||(k===lease&&failPrimary)),
    getAll:()=>req(()=>structuredClone([...saved.values()])),
    put:r=>req(()=>saved.set(r.id,structuredClone(r)),r.id===key&&failSidePut),
    delete:k=>req(()=>saved.delete(k))
  };
  const indexedDB={open:(name,version)=>{
    assert.equal(name,'chameleonjp-lab-play-start-fallback-v1');assert.equal(version,1);
    return req(()=>({transaction(){
      let cancelled=false;
      const tx={objectStore:()=>store,abort(){cancelled=true;abortCount++;queueMicrotask(()=>tx.onabort?.());}};
      setImmediate(()=>{if(!cancelled)tx.oncomplete?.();});
      return tx;
    }}));
  }};
  const j=runInNewContext(journalSource+';({readFallbackState,readLegacyRetry,reserveLegacyRetry,finishLegacyRetry,reserveRotationLegacyList,finishRotationLegacyList})',
    {indexedDB,crypto:{randomUUID:()=>id(998)},Date:class extends Date{static now(){return now;}}});
  const idle=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate);};
  const aa={at:epoch,slug:first.slug};
  const one=(await j.reserveLegacyRetry(first,now,now+minute)).claim;
  assert.equal((await j.readLegacyRetry()).turn,undefined,'an entirely fresh store stays FIFO');
  assert.equal(await j.finishLegacyRetry(one,now+minute,0,undefined,aa),true);await idle();
  assert.deepEqual(saved.get(key),{id:key,turn:aa});
  assert.deepEqual(Array.from((await j.readFallbackState()).rows.map(r=>r.id)),[first.id,next.id]);

  now+=minute;
  // Archival v1 writer replaces the lease with exactly these fields, omitting turn.
  const oldLease={id:lease,startedAt:now,due:now+minute,attempts:3};
  saved.set(lease,oldLease);
  assert.deepEqual(structuredClone((await j.readLegacyRetry()).turn),aa);
  saved.set(lease,{...oldLease,turn:{at:aa.at,slug:'invalid slug'}});
  assert.deepEqual(structuredClone((await j.readLegacyRetry()).turn),aa,'invalid inline hint cannot mask a valid separate hint at the same time');
  saved.set(lease,oldLease);
  const blocked=(await j.reserveLegacyRetry(next,now,now+minute)).retry;
  assert.deepEqual(blocked,oldLease,'a sidecar is never used to bypass an active lease');
  assert.equal(await j.finishLegacyRetry(one,now+minute,0,undefined,aa),false);
  assert.deepEqual(saved.get(key).turn,aa,'a stale settlement cannot change the hint');

  failSideGet=true;
  assert.deepEqual(await j.readLegacyRetry(),oldLease,'optional read failure leaves the original lease');
  failSideGet=false;
  failPrimary=true;
  await assert.rejects(j.readLegacyRetry(),'a mandatory read failure is not masked by a hint');
  failPrimary=false;
  now+=minute;
  const two=(await j.reserveLegacyRetry(next,now,now+minute)).claim;
  const bb={at:now,slug:next.slug};
  failSidePut=true;
  assert.equal(await j.finishLegacyRetry(two,now+minute,0,undefined,bb),true);
  await idle();
  assert.ok(abortCount>=3);
  assert.deepEqual(saved.get(key).turn,aa);
  assert.deepEqual(structuredClone((await j.readLegacyRetry()).turn),bb,'newer authoritative turn wins over an older hint');
  assert.equal(saved.get(lease).due,now+minute);
  assert.deepEqual(saved.get(first.id),first);assert.deepEqual(saved.get(next.id),next);

  saved.delete(lease);
  assert.equal(await j.readLegacyRetry(),undefined,'orphaned advisory metadata never recreates a lease');
  failSidePut=false;
  const three=(await j.reserveLegacyRetry(next,now,now+minute)).claim;
  saved.set(key,{id:key,turn:{at:now+1,slug:'future_hint'}});
  assert.equal((await j.readLegacyRetry()).turn,undefined,'a future hint is ignored');
  assert.equal(await j.finishLegacyRetry(three,now+minute,0,undefined,bb),true);await idle();
  assert.deepEqual(saved.get(key).turn,bb);
  now+=minute;
  const r1={...first,id:id(903),slug:'rotation_reversi'};
  const r2={...next,id:id(904),slug:'rotation_reversi'};
  saved.set(r1.id,r1);saved.set(r2.id,r2);
  const list=(await j.reserveRotationLegacyList([r1,r2],now,now+minute)).claim;
  const cc={at:now,slug:r1.slug};
  const wrong=await j.finishRotationLegacyList({...list,owner:id(999)},now+minute,0,[r1.id],[],cc);
  assert.equal(wrong.owned,false);assert.equal(saved.has(r1.id),true);
  const ok=await j.finishRotationLegacyList(list,now+minute,0,[r2.id],[],cc);
  assert.equal(ok.owned,true);assert.deepEqual(Array.from(ok.removed),[r2.id]);await idle();
  assert.equal(saved.has(r2.id),false);assert.deepEqual(saved.get(r1.id),r1);
  assert.deepEqual(saved.get(key).turn,cc);
});

function queuedJournal(source, initial, epoch) {
  let saved=new Map(initial.map(row=>[row.id,structuredClone(row)]));
  let tail=Promise.resolve(), hold, failDelete=false;
  const turnKey='legacy-turn-v2', retryKey='legacy-retry';
  const mutate=(_mode, work)=>{
    const op=tail.then(async()=>{
      const draft=structuredClone(saved);
      const value=await work({
        get:key=>structuredClone(draft.get(key)),
        async getAll() {
          const values=structuredClone([...draft.values()]);
          if(hold){const gate=hold;hold=undefined;gate.entered=true;await gate.released;}
          return values;
        },
        add:row=>draft.set(row.id,structuredClone(row)),
        put:row=>draft.set(row.id,structuredClone(row)),
        delete:key=>{
          if(key===turnKey&&failDelete)throw Error('advisory-only write failure');
          draft.delete(key);
        }
      });
      saved=draft;return value;
    });
    tail=op.catch(()=>{});
    return op;
  };
  let next=700;
  const journal=runInNewContext(source.slice(source.indexOf('const matches='))+
    ';({saveFallback,readLegacyRetry,removeFallback,finishLegacyRetry,reserveLegacyRetry,reserveRotationLegacyList,finishRotationLegacyList,promoteRotationLegacyRow})',
    {ask:async value=>value,mutate,Date:class extends Date{static now(){return epoch+10*minute;}},crypto:{randomUUID:()=>id(next++)}});
  return {
    journal, retryKey, turnKey, get:key=>structuredClone(saved.get(key)),
    keys:()=>[...saved.keys()], wait:async()=>{await new Promise(setImmediate);await tail;},
    injectLegacy:async row=>mutate('readwrite', s=>s.put(row)),
    failHintDelete:(yes)=>{failDelete=yes;},
    holdSnapshot() {
      let release;const released=new Promise(r=>{release=r;});
      const gate={released,release,entered:false};hold=gate;return gate;
    }
  };
}
const cleanupInput=async()=>{
  const body=(await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8')).replace(/^export /gm,'');
  const t=Date.parse('2027-01-01T00:00:00+09:00');
  const row=(n,slug='rotation_reversi',extra={})=>({id:id(n),slug,time:t-2*minute+n,mode:'default',batch:false,...extra});
  return {body,t,row};
};
test('an IDB close with only Rotation left does not create a second housekeeping key',async()=>{
  const {body,t,row}=await cleanupInput();
  const [a,b,c]=[row(701),row(702),row(703)];
  const q=queuedJournal(body,[a,b,c],t), j=q.journal;
  const {claim}=await j.reserveRotationLegacyList([a,b],t,t+minute);
  const done=await j.finishRotationLegacyList(claim,t+minute,0,[a.id,b.id],[],{at:t,slug:a.slug});
  assert.equal(done.owned,true);assert.deepEqual(Array.from(done.removed),[a.id,b.id]);await q.wait();
  assert.deepEqual(q.keys(),[c.id,q.retryKey]);
  assert.deepEqual(q.get(c.id),c);assert.equal(q.get(q.retryKey).due,t+minute);
});
test('last exact legacy deletion retires only turn metadata; rejected or replacement rows still protect the queue',async()=>{
  const {body,t,row}=await cleanupInput();
  const a=row(711,'a_older'),b=row(712,'z_sibling'),batch=row(713,'batch_only',{batch:true});
  const marker={id:'batch-used',used:true}, malformed={id:'not-a-receipt',batch:false};
  const q=queuedJournal(body,[a,b,batch,marker,malformed],t),j=q.journal;
  const claim=(await j.reserveLegacyRetry(a,t,t+minute)).claim;
  assert.equal(await j.finishLegacyRetry(claim,t+minute,0,undefined,{at:t,slug:a.slug}),true);await q.wait();
  assert.deepEqual(q.get(q.turnKey)?.turn,{at:t,slug:a.slug});
  await q.injectLegacy({id:q.retryKey,startedAt:t,due:t+600_000,attempts:1});
  assert.deepEqual(structuredClone((await j.readLegacyRetry()).turn),{at:t,slug:a.slug});
  const blocked=await j.reserveLegacyRetry(b,t+599_999,t+659_999);
  assert.equal(blocked.retry.due,t+600_000);
  const actual=(await j.reserveLegacyRetry(b,t+600_000,t+660_000)).claim;
  const replacement={...b,time:b.time+1};await q.injectLegacy(replacement);
  assert.equal(await j.finishLegacyRetry(claim,t+minute,0,undefined,{at:t,slug:'wrong'}),false);
  await j.removeFallback(b);await q.wait();
  assert.deepEqual(q.get(b.id),replacement);
  const removed=await j.removeFallback(a);assert.equal(removed,undefined);await q.wait();
  assert.ok(q.get(q.turnKey),'one exact legacy record still needs its persisted history');
  q.failHintDelete(true);
  await j.removeFallback(replacement);await q.wait();
  assert.equal(q.get(b.id),undefined,'optional deletion failure cannot restore or stall the receipt');
  assert.ok(q.get(q.turnKey));assert.equal(q.get(q.retryKey).due,actual.due);
  q.failHintDelete(false);
  const other=row(714,'other');
  await j.saveFallback(other);await j.removeFallback(other);await q.wait();
  assert.equal(q.get(q.turnKey),undefined);
  assert.deepEqual(q.get(batch.id),batch);assert.deepEqual(q.get(marker.id),marker);
  assert.deepEqual(q.get(malformed.id),malformed);
  assert.equal(q.get(q.retryKey).due,t+660_000);
});
test('advisory cleanup observes write ordering without erasing a concurrent receipt or another lease',async()=>{
  const {body,t,row}=await cleanupInput();
  const a=row(721,'a_older'),b=row(722,'other'),incoming=row(723,'later');
  const state={id:'legacy-retry',startedAt:t+minute,due:t+2*minute,attempts:2,owner:id(999)};
  const hint={id:'legacy-turn-v2',turn:{at:t,slug:'a_older'}};
  const q=queuedJournal(body,[a,state,hint],t),j=q.journal;
  const rm=j.removeFallback(a), added=j.saveFallback(b);await Promise.all([rm,added]);await q.wait();
  assert.deepEqual(q.get(b.id),b);
  assert.deepEqual(q.get(q.turnKey),hint,'addition committed before the cleanup sees a live queue');
  assert.deepEqual(q.get(q.retryKey),state);
  const gate=q.holdSnapshot();
  await j.removeFallback(b);
  await new Promise(setImmediate);
  assert.equal(gate.entered,true,'cleanup must read the roster inside the same write transaction');
  const push=j.saveFallback(incoming);gate.release();await push;await q.wait();
  assert.deepEqual(q.get(incoming.id),incoming,'a new receipt that follows the empty transaction survives');
  assert.deepEqual(q.get(q.retryKey),state,'the last receipt does not authorize deleting another owner’s lease');
  assert.equal(q.get(q.turnKey),undefined);
});
test('bulk ACK and promotion of the last legacy rows clear only idle hints',async()=>{
  const {body,t,row}=await cleanupInput();
  const a=row(731),b=row(732),hint={id:'legacy-turn-v2',turn:{at:t-1,slug:'other'}};
  const q=queuedJournal(body,[a,b,hint],t),j=q.journal;
  const {claim}=await j.reserveRotationLegacyList([a,b],t,t+minute);
  const stale=await j.finishRotationLegacyList({...claim,owner:id(998)},t+minute,0,[a.id,b.id],[],{at:t,slug:a.slug});
  assert.equal(stale.owned,false);await q.wait();
  assert.deepEqual(q.get(q.turnKey),hint);assert.deepEqual(q.get(a.id),a);
  const done=await j.finishRotationLegacyList(claim,t+minute,0,[a.id,b.id],[],{at:t,slug:a.slug});
  assert.equal(done.owned,true);assert.deepEqual(Array.from(done.removed),[a.id,b.id]);await q.wait();
  assert.deepEqual(q.keys(),[q.retryKey]);assert.equal(q.get(q.retryKey).due,t+minute);

  const lease={id:q.retryKey,due:t+minute,startedAt:t,attempts:0,owner:id(996),expected:[a]};
  const p=queuedJournal(body,[a,hint,lease],t);let calls=0;
  assert.equal(await p.journal.promoteRotationLegacyRow(a,t+minute-1,()=>{calls++;return true;}),'leased');
  assert.equal(calls,0);assert.deepEqual(p.get(p.turnKey),hint);
  assert.equal(await p.journal.promoteRotationLegacyRow(a,t+minute,()=>false),'retained');await p.wait();
  assert.deepEqual(p.get(a.id),a);assert.deepEqual(p.get(p.turnKey),hint);
  assert.equal(await p.journal.promoteRotationLegacyRow(a,t+minute,(copy)=>{assert.deepEqual(copy,a);return true;}),'promoted');await p.wait();
  assert.deepEqual(p.keys(),[p.retryKey]);assert.deepEqual(p.get(p.retryKey),lease);
});
