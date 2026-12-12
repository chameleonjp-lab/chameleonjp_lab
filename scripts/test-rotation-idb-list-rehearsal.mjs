import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveRotationGroup,settleRotationGroup} from './fixtures/rotation-idb-list-rehearsal.mjs';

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
 let clock=now;
 const backupAPI=new Function('mutate','ask',methods+';return {reserveLegacyRetry,finishLegacyRetry,LEGACY_ITEM_BACKOFF};')(
  (_,work)=>work({get:key=>fallback.get(key),put:value=>fallback.set(value.id,value)}),async request=>request);
 const scope={legacy,legacyCooldown,minute:60_000,navigator:{onLine:true},ROTATION_REVERSI:'rotation_reversi',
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
 for(let n=0;n<3;n++){await send(false);clock+=60_001;}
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
