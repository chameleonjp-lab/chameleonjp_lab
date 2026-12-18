import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveRotationGroup,settleRotationGroup,promoteUnleasedRotationRow} from './fixtures/rotation-idb-list-rehearsal.mjs';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const older=Date.parse('2026-12-09T14:59:59Z');
const row=(n,x={})=>({id:id(n),slug:'rotation_reversi',mode:'default',time:older+n,batch:false,...x});
const now=older+60_100;
function journal(initial){
  let rows=new Map(initial.map(r=>[r.id,{...r}])),next=Promise.resolve();
  const transaction=work=>{
    const call=next.then(async()=>{
      const draft=new Map([...rows].map(([k,v])=>[k,structuredClone(v)]));
      const ret=await work({get:async k=>draft.get(k),put:async r=>draft.set(r.id,structuredClone(r)),delete:async k=>draft.delete(k)});
      rows=draft;return ret;
    });
    next=call.catch(()=>{});return call;
  };
  return {transaction,get:k=>rows.get(k),put:r=>transaction(s=>s.put(r))};
}
const options=(candidates,token,t=now)=>({candidates,now:t,token});

test('three same-browser records use one reservation, retain exact original date',async()=>{
 const all=[row(1),row(2),row(3)],db=journal(all);
 const c=await reserveRotationGroup(db.transaction,options(all,'tabA'));
 assert.deepEqual(c.ids,all.map(r=>r.id));
 assert.deepEqual(c.lease.expected,all);
 assert.deepEqual((await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:c.ids,due:now+60_000})).deleted,c.ids);
 assert.ok(all.every(r=>!db.get(r.id)));
});

test('concurrent tabs do not both claim, receipts added after snapshot stay queued',async()=>{
 const base=[row(1),row(2)],db=journal(base);
 const a=reserveRotationGroup(db.transaction,options(base,'A'));
 const b=reserveRotationGroup(db.transaction,options(base,'B'));
 const [win,loser]=await Promise.all([a,b]);
 assert.equal(win.status,'reserved');assert.equal(loser.status,'cooldown');
 const arriving=row(3,{time:now});
 await db.put(arriving);
 await settleRotationGroup(db.transaction,{lease:win.lease,acknowledged:win.ids,due:now+60_000});
 assert.deepEqual(db.get(arriving.id),arriving);
});

test('partial ACK removes only the matching acknowledged original, no cross-mode sums',async()=>{
 const orig=[row(1),row(2),row(3,{slug:'elsewhere'}),row(4,{mode:'network'}),row(5,{retryNotBefore:now+1})];
 const db=journal(orig);
 const group=await reserveRotationGroup(db.transaction,options(orig,'tabA'));
 assert.deepEqual(group.ids,[id(1),id(2)]);
 const res=await settleRotationGroup(db.transaction,{lease:group.lease,acknowledged:[id(1)],due:now+90_000});
 assert.deepEqual(res.deleted,[id(1)]);
 for(const r of orig.slice(1))assert.deepEqual(db.get(r.id),r);
 assert.equal((await reserveRotationGroup(db.transaction,options([row(2)],'early',now+60_000))).status,'cooldown');
});

test('invalid/mixed ACK and stale completion cannot erase receipts',async()=>{
 const a=row(1),db=journal([a]);
 const c=await reserveRotationGroup(db.transaction,options([a],'tabA'));
 const short=await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:[a.id,id(99)],due:now+60_000});
 assert.equal(short.status,'invalid');assert.deepEqual(db.get(a.id),a);
 const newClaim=await reserveRotationGroup(db.transaction,options([a],'tabB',now+60_001));
 assert.equal(newClaim.status,'reserved');
 assert.equal((await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:[a.id],due:now+90_000})).status,'stale');
 assert.deepEqual(db.get(a.id),a);
});

test('wrong-time identity and a newer same-ID replacement remain untouched',async()=>{
 const a=row(1),b=row(2),wrong=row(3,{time:older-100});
 const db=journal([a,b,row(3)]);
 const c=await reserveRotationGroup(db.transaction,options([a,b,wrong],'tabA'));
 assert.deepEqual(c.ids,[a.id,b.id]);
 const replacement=row(2,{time:older+201});
 await db.put(replacement);
 const result=await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:c.ids,due:now+60_000});
 assert.deepEqual(result.deleted,[a.id]);
 assert.deepEqual(db.get(b.id),replacement);assert.deepEqual(db.get(id(3)),row(3));
});


test('keep retry history when an acknowledgement names a replaced receipt',async()=>{
 const original=row(1),replacement=row(1,{time:older+200});
 const db=journal([original,{id:'legacy-retry',due:now,startedAt:now-60_000,attempts:4}]);
 const c=await reserveRotationGroup(db.transaction,options([original],'group'));
 await db.put(replacement);
 const result=await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:c.ids,due:now+60_000});
 assert.deepEqual(result.deleted,[]);
 assert.equal(db.get('legacy-retry').attempts,4);
 assert.deepEqual(db.get(original.id),replacement);
});

test('malformed or excessive legacy retry counters cannot shorten or jam later scheduling',async()=>{
 for(const attempts of ['4',-1,Infinity,9,3.5]){
  const original=row(1), db=journal([original,{id:'legacy-retry',due:now,startedAt:now-60_000,attempts}]);
  const c=await reserveRotationGroup(db.transaction,options([original],'group'));
  assert.equal(c.lease.attempts,0);
  assert.equal((await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:[],due:now+90_000})).status,'settled');
  assert.equal(db.get('legacy-retry').attempts,0);
  assert.equal(db.get('legacy-retry').due,now+90_000);
  assert.deepEqual(db.get(original.id),original);
 }
});

test('retry history resets on real partial progress, but not for the remaining record',async()=>{
 const all=[row(1),row(2)],db=journal([...all,{id:'legacy-retry',due:now,startedAt:now-60_000,attempts:4}]);
 const c=await reserveRotationGroup(db.transaction,options(all,'group'));
 assert.deepEqual((await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:[all[0].id],due:now+60_000})).deleted,[all[0].id]);
 assert.equal(db.get('legacy-retry').attempts,0);
 assert.deepEqual(db.get(all[1].id),all[1]);
});

test('maximum batch size is sixteen and early page close cannot send',async()=>{
 const items=Array.from({length:20},(_,n)=>row(n+1)),db=journal(items);
 assert.equal((await reserveRotationGroup(db.transaction,options(items,'early',older+50_000))).status,'empty');
 const c=await reserveRotationGroup(db.transaction,options(items,'normal'));
 assert.equal(c.ids.length,16);
 assert.equal(c.ids.includes(id(17)),false);
});

test('current sender vs rehearsal: same 3 IndexedDB receipts, request/response body bytes',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../play-start.js',import.meta.url),'utf8');
 const backup=readFileSync(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
 const sender=source.slice(source.indexOf('function canSendLegacy('),source.indexOf('async function drainLegacy('));
 const methods=backup.slice(backup.indexOf('const matches='),backup.indexOf('export async function removeFallback')).replace(/export /g,'');
 assert.ok(sender.includes('function sendOneV1')&&methods.includes('reserveLegacyRetry'),'read the existing code, not a separate imitation');
 const receipts=[row(1),row(2),row(3)];
 const legacy=new Map(receipts.map(r=>[r.id,r])),fallback=new Map(legacy),journalLegacy=new Set(legacy.keys());
 const legacyCooldown={due:0,attempts:0,initial:true},log=[];
 let finishRecovery;
 const shadowBusy=new Promise(resolve=>{finishRecovery=resolve;});
 let clock=now;
 const backupAPI=new Function('mutate','ask',methods+';return {reserveLegacyRetry,finishLegacyRetry,LEGACY_ITEM_BACKOFF};')(
  (_,work)=>work({get:key=>fallback.get(key),put:value=>fallback.set(value.id,value)}),async request=>request);
 const scope={legacy,legacyCooldown,shadowBusy,minute:60_000,navigator:{onLine:true},ROTATION_REVERSI:'rotation_reversi',journalListSlugs:new Set(['rotation_reversi','porch_pirate']),
  journalLegacy,disputedStarts:new Set(),deferredPrimary:new Set(),deferredLocalPair:new Set(),recover(){},
  Date:{now:()=>clock,parse:Date.parse},openFallback:()=>backupAPI,backupRow:r=>r,
  delayLegacy:(due,attempts)=>Object.assign(legacyCooldown,{due,attempts,initial:false}),
  readStoredStart:()=>null,legacyShadow:'shadow-',legacyPrefix:'legacy-',path:'https://invalid.example/',
  publishableKey:'fixture',retained:()=>false,globalThis:{},setTimeout:()=>1,clearTimeout(){},
  fetch:async(_path,{body})=>{
   const packet=JSON.parse(body),reply=JSON.stringify(packet.p_play_ids);
   log.push({body,reply});
   return {ok:true,json:async()=>JSON.parse(reply)};
  },
  remove:r=>{legacy.delete(r.id);fallback.delete(r.id);},
 };
 const send=new Function(...Object.keys(scope),sender+';return sendOneV1;')(...Object.values(scope));
 const first=send(false);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(log.length,0,'do not send while Rotation journal recovery is between rows');
 finishRecovery();
 await first;clock+=60_001;
 for(let n=1;n<3;n++){await send(false);clock+=60_001;}
 assert.equal(legacy.size,0);
 assert.equal(log.length,3);
 assert.deepEqual(log.flatMap(x=>JSON.parse(x.body).p_play_ids),receipts.map(r=>r.id));
 const db=journal(receipts);
 const packed=await reserveRotationGroup(db.transaction,options(receipts,'rehearsal'));
 const next=[{body:JSON.stringify({p_game_slug:'rotation_reversi',p_play_ids:packed.ids}),reply:JSON.stringify(packed.ids)}];
 const outcome=await settleRotationGroup(db.transaction,{lease:packed.lease,acknowledged:JSON.parse(next[0].reply),due:now+60_000});
 assert.deepEqual(outcome.deleted,log.flatMap(x=>JSON.parse(x.body).p_play_ids));
 const bytes=(rows,key)=>rows.reduce((n,row)=>n+Buffer.byteLength(row[key],'utf8'),0);
 assert.deepEqual({requests:[log.length,next.length],upload:[bytes(log,'body'),bytes(next,'body')],download:[bytes(log,'reply'),bytes(next,'reply')]},
  {requests:[3,1],upload:[264,166],download:[120,118]});
});

test('lost group ACK and old-tab retry count each original only once in the isolated receiver',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
 const methods=source.slice(source.indexOf('const matches='),source.indexOf('export async function removeFallback')).replace(/export /g,'');
 const all=[row(1,{time:older}),row(2,{time:older+1}),row(3,{time:older+2})],db=journal(all);
 const oldTab=new Function('mutate','ask',methods+';return {reserveLegacyRetry,finishLegacyRetry};')(
  (_,operation)=>db.transaction(operation),async request=>request);
 // The fake receiver exercises its explicit idempotent-ID contract, not production SQL.
 const ledger=new Map(all.map(x=>[x.id,x.time])),accepted=new Map();
 let increments=0;
 const receive=ids=>ids.map(key=>{
   assert.ok(ledger.has(key));
   if(!accepted.has(key)){accepted.set(key,ledger.get(key));increments++;}
   return key;
 });
 const first=await reserveRotationGroup(db.transaction,options(all,'lost-reply'));
 const delayed=receive(first.ids);
 assert.equal(increments,3);
 assert.ok(all.every(r=>db.get(r.id)));
 assert.equal((await oldTab.reserveLegacyRetry(all[0],now+15_000,now+75_000)).retry.due,now+60_000);
 const tick=now+60_001;
 const {claim}=await oldTab.reserveLegacyRetry(all[0],tick,tick+60_000);
 assert.equal(claim.startedAt,tick);
 const stale=await settleRotationGroup(db.transaction,{lease:first.lease,acknowledged:delayed,due:tick+60_000});
 assert.equal(stale.status,'stale');
 assert.deepEqual(stale.deleted,[]);
 assert.equal(db.get('legacy-retry').startedAt,tick);
 assert.deepEqual(receive([all[0].id]),[all[0].id]);
 await db.transaction(store=>store.delete(all[0].id)); // Acknowledged original receipt.
 await oldTab.finishLegacyRetry(claim,tick+60_000,0);
 const later=tick+60_001;
 const last=await reserveRotationGroup(db.transaction,options(all,'new-tab',later));
 assert.deepEqual(last.ids,all.slice(1).map(r=>r.id));
 const res=await settleRotationGroup(db.transaction,{lease:last.lease,acknowledged:receive(last.ids),due:later+60_000});
 assert.deepEqual(res.deleted,last.ids);
 assert.equal(increments,3);
 assert.deepEqual([...accepted],all.map(r=>[r.id,r.time]));
 assert.ok(all.every(r=>!db.get(r.id)));
});

test('receipt-day model: midnight changes the day split, not the lifetime count',()=>{
 const midnight=Date.parse('2026-12-10T00:00:00+09:00');
 const ids=[id(1),id(2),id(3)];
 const start=midnight-65_000;
 const inputs=ids.map((key,i)=>({key,startedAt:start+i*1000}));
 // In checked-in SQL on the review branch, only the first accepted receipt time is stored.
 // This clock model is not SQL execution and does not assert the deployed version.
 const compare=packets=>{
  const accepted=new Map();
  for(const [admittedAt,keys] of packets)for(const key of keys)if(!accepted.has(key))accepted.set(key,admittedAt);
  const values=[...accepted.values()];
  return {before:values.filter(x=>x<midnight).length,after:values.filter(x=>x>=midnight).length,total:values.length};
 };
 assert.ok(inputs.every(x=>x.startedAt<midnight));
 const split=inputs.map(({key},i)=>[start+60_000*(i+1),[key]]);
 const group=[start+60_000,ids];
 const offlineAfter=[midnight+30_000,ids];
 assert.deepEqual(compare(split),{before:1,after:2,total:3});
 assert.deepEqual(compare([group]),{before:3,after:0,total:3});
 assert.deepEqual(compare([offlineAfter]),{before:0,after:3,total:3});
 assert.deepEqual(compare([group,offlineAfter]),{before:3,after:0,total:3});
});

test('PostgreSQL: fresh group uses one receipt timestamp, lost ACK does not re-date the originals',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const {readFileSync}=await import('node:fs');
 const db=await PGlite.create();
 const keys=[id(101),id(102),id(103)];
 const previous='2026-12-09T23:59:59+09:00';
 try {
  await db.exec(`create schema private; create role anon; create role authenticated;
    create table public.games(game_slug text primary key,is_active boolean not null);
    create function private.get_game_player_counts_v1(text) returns table(play_count int) language sql as 'select 0';
    create table private.takkeu_guest_plays_v1(id int);
    create table private.iroate_guest_plays_v1(id int);
    create table private.ironarabe_guest_plays_v1(id int);`);
  for(const name of ['lab-counted-starts-v1','legacy-start-receipt-list-v1']){
   await db.exec(readFileSync(new URL('../docs/chameleonjp-lab/sql/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.exec(`insert into public.games values ('rotation_reversi',true);
   insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) values ('rotation_reversi',0);`);
  const receive=async(ids)=>(await db.query('select public.lab_record_play_start_list_v1($1,$2::uuid[]) as reply',['rotation_reversi',ids])).rows[0].reply;
  assert.deepEqual(await receive(keys),keys);
  const first=(await db.query("select count(*)::int as total,count(distinct started_at)::int as receipt_stamps from private.lab_counted_starts_v1")).rows[0];
  assert.deepEqual(first,{total:3,receipt_stamps:1});
  // Fixture age represents IDs previously accepted before a Tokyo midnight.
  // Only the test ages rows; the receiver uses its unchanged real SQL clock.
  await db.query("update private.lab_counted_starts_v1 set started_at=$1::timestamptz",[previous]);
  const before=(await db.query("select play_id, (started_at at time zone 'Asia/Tokyo')::date::text as jst_day from private.lab_counted_starts_v1 order by play_id")).rows;
  assert.deepEqual(await receive([keys[2],keys[0],keys[1],keys[2]]),[keys[2],keys[0],keys[1]]);
  const after=(await db.query("select play_id, (started_at at time zone 'Asia/Tokyo')::date::text as jst_day from private.lab_counted_starts_v1 order by play_id")).rows;
  assert.deepEqual(before,keys.map(play_id=>({play_id,jst_day:'2026-12-09'})));
  assert.deepEqual(after,before);
  // Fill the real recent-receipt cap up to 118. Duplicate and obsolete rows
  // must not use the two available admission slots.
  const filler=Array.from({length:118},(_,i)=>id(1000+i));
  await db.query("insert into private.lab_counted_starts_v1(play_id,game_slug) select x,'rotation_reversi' from unnest($1::uuid[]) x",[filler]);
  const extra=[id(201),id(202),id(203)];
  assert.deepEqual(await receive(extra),extra.slice(0,2));
  assert.deepEqual(await receive([extra[2],keys[0],extra[1]]),[keys[0],extra[1]]);
  const parked=(await db.query("select count(*)::int as n from private.lab_counted_starts_v1 where play_id=$1::uuid",[extra[2]])).rows[0];
  assert.equal(parked.n,0);
  // Move only fixture rows outside the real one-minute window; no DB clock change.
  await db.exec("update private.lab_counted_starts_v1 set started_at=started_at-interval '70 seconds' where started_at>=now()-interval '1 minute'");
  assert.deepEqual(await receive([extra[2],extra[1],extra[0]]),[extra[2],extra[1],extra[0]]);
  assert.deepEqual((await db.query("select count(*)::int as n from private.lab_counted_starts_v1 where play_id=any($1::uuid[])",[extra])).rows[0],{n:3});
  console.log('isolated PostgreSQL admits 2 of 3 at the limit; retained retry converges to exactly 3 after expiry');
 } finally {await db.close();}
});

test('an overlapping primary handoff cannot consume a leased receipt; failed write preserves it',async()=>{
 const a=row(1),b=row(2),db=journal([a,b]);
 const primary=new Map();
 const promote=(r,t,enabled)=>promoteUnleasedRotationRow(db.transaction,{row:r,now:t,copyAndVerify:saved=>{
  if(!enabled)return false;
  primary.set(saved.id,saved);
  return primary.get(saved.id).time===r.time;
 }});
 const [, outcome]=await Promise.all([reserveRotationGroup(db.transaction,options([a],'tabA')),promote(a,now,true)]);
 assert.equal(outcome,'leased');
 assert.equal(primary.has(a.id),false);
 assert.deepEqual(db.get(a.id),a);
 assert.equal(await promote({...b,time:b.time+1},now,true),'missing');
 assert.equal(await promote(b,now,false),'retained');
 assert.deepEqual(db.get(b.id),b);
 await assert.rejects(promoteUnleasedRotationRow(db.transaction,{row:b,now,copyAndVerify:()=>{throw Error('quota');}}),/quota/);
 assert.deepEqual(db.get(b.id),b);
 assert.equal(await promote(b,now,true),'promoted');
 assert.deepEqual(primary.get(b.id),b);
 assert.equal(db.get(b.id),undefined);
});

test('replacement with the same ID cannot use the primary route while that ID is in flight',async()=>{
 const old=row(1),db=journal([old]);
 const c=await reserveRotationGroup(db.transaction,options([old],'tabA'));
 const replacement=row(1,{time:old.time+1});
 await db.put(replacement);
 let writes=0;
 const outcome=await promoteUnleasedRotationRow(db.transaction,{row:replacement,now:now+1,copyAndVerify:()=>{
  writes++;
  return true;
 }});
 assert.equal(outcome,'leased');
 assert.equal(writes,0);
 assert.deepEqual((await settleRotationGroup(db.transaction,{lease:c.lease,acknowledged:c.ids,due:now+60_000})).deleted,[]);
 assert.deepEqual(db.get(old.id),replacement);
});

test('a Rotation wake waits even when only already-promoted primary rows are visible',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../play-start.js',import.meta.url),'utf8');
 const start=source.indexOf('async function sendOneV1(closing) {');
 const end=source.indexOf('  if (navigator.onLine===false',start);
 assert.ok(start>=0&&end>start);
 let unblock,completed=false;
 const shadowBusy=new Promise(resolve=>{unblock=resolve;});
 const legacy=new Map([[id(1),row(1)]]),journalLegacy=new Set();
 const scope={legacy,journalLegacy,shadowBusy,ROTATION_REVERSI:'rotation_reversi',journalListSlugs:new Set(['rotation_reversi','porch_pirate']),recover(){}};
 const send=new Function(...Object.keys(scope),source.slice(start,end)+'\n}\nreturn sendOneV1;')(...Object.values(scope));
 const pending=send(false).then(()=>{completed=true;});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(completed,false,'already-promoted rows are not a complete snapshot');
 unblock();
 await pending;
 assert.equal(completed,true);
});

test('a handoff queued during a Rotation scan must fill the first reservation',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../play-start.js',import.meta.url),'utf8');
 const sender=source.slice(source.indexOf('function canSendLegacy('),source.indexOf('async function drainLegacy('));
 for(const queuedFirst of [true,false]){
  const rows=Array.from({length:17},(_,i)=>row(i+1));
  const legacy=new Map(),journalLegacy=new Set(),requests=[];
  const expose=items=>items.forEach(r=>{legacy.set(r.id,r);journalLegacy.add(r.id);});
  expose(rows.slice(0,14));
  const api={
   async reserveRotationLegacyList(group){
    requests.push(group.map(r=>r.id));
    return {retry:{due:now+60_000,attempts:1}}; // observe selection without a network request
   },
   async finishRotationLegacyList(){assert.fail('unowned reservation');},
  };
  const scope={
   legacy,journalLegacy,legacyCooldown:{due:0,attempts:0},minute:60_000,
   journalListSlugs:new Set(['rotation_reversi','porch_pirate']),ROTATION_REVERSI:'rotation_reversi',
   disputedStarts:new Set(),deferredPrimary:new Set(),deferredLocalPair:new Set(),ingress:new Map(),
   legacyShadow:'shadow-',legacyPrefix:'legacy-',batchPrefix:'batch-',primaryKeysReadable:()=>true,
   retained:()=>false,readStoredStart:()=>null,backupRow:r=>r,openFallback:async()=>api,
   recover(){},delayLegacy(){},emit:assert.fail,navigator:{onLine:true},Date:{now:()=>now},
   globalThis:{crypto:{randomUUID:()=>id(99)}}
  };
  // Use the actual selection and reservation logic. Release both reads by
  // hand, trying both orders of the callbacks attached to the first read.
  const client=new Function(...Object.keys(scope),'let shadowBusy;\n'+sender+
   '\nreturn {sendOneV1,scan:p=>{shadowBusy=p;}};')(...Object.values(scope));
  const first=Promise.withResolvers(),second=Promise.withResolvers();
  client.scan(first.promise);
  const queue=()=>first.promise.then(()=>client.scan(second.promise));
  if(queuedFirst)queue();
  const sent=client.sendOneV1(false);
  if(!queuedFirst)queue();
  first.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests,[],'14 of 17 receipts is an incomplete scan');
  expose(rows.slice(14));
  second.resolve();
  await sent;
  assert.deepEqual(requests,[rows.slice(0,16).map(r=>r.id)]);
  assert.equal(legacy.size,17,'a reservation without acknowledgement must not delete receipts');
 }
});
