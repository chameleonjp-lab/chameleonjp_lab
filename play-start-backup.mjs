// Separate IDB journal for first localStorage access/write failures. It does
// not send and never changes which collector owns an existing identity.
const dbName='chameleonjp-lab-play-start-fallback-v1';
const ask=q=>new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
let opening;
const open=()=>opening??=(async()=>{
 const q=globalThis.indexedDB.open(dbName,1);
 q.onupgradeneeded=()=>{q.result.createObjectStore('receipts',{keyPath:'id'});};
 const db=await ask(q);
 db.onversionchange=()=>{db.close();opening=undefined;};
 return db;
})().catch(error=>{opening=undefined;throw error;});
async function mutate(m,work){
 const tx=(await open()).transaction('receipts',m);
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??Error('fallback transaction aborted'));});
 const value=Promise.resolve().then(()=>work(tx.objectStore('receipts'))).catch(error=>{try{tx.abort();}catch{}throw error;});
 return (await Promise.all([value,done]))[0];
}
const matches=(a,b)=>a?.id===b.id&&a?.slug===b.slug&&a?.mode===b.mode&&a?.time===b.time&&a?.batch===b.batch;
export async function saveFallback(r){
 return mutate('readwrite',async s=>{
  const prior=await ask(s.get(r.id));
  if(prior)return matches(prior,r);
  await ask(s.add(r));return true;
 });
}
export const LEGACY_ITEM_BACKOFF = 1;
const throttleId='legacy-retry';
const turnId='legacy-turn-v2';
const legacySegment=/^[a-z0-9][a-z0-9_-]{0,79}$/;
const batchUsedId='batch-used';
export async function readFallbackState(){
 return mutate('readonly',async s=>{
  const all=await ask(s.getAll());
  return {
   batchUsed:all.some(r=>r.id===batchUsedId&&r.used===true),
   rows:all.filter(r=>r.id!==throttleId&&r.id!==batchUsedId&&r.id!==turnId),
  };
 });
}
export async function listFallback(){return (await readFallbackState()).rows;}
export async function markBatchUsed(){
 return mutate('readwrite',async s=>{
  if(!(await ask(s.get(batchUsedId)))?.used) await ask(s.put({id:batchUsedId,used:true}));
 });
}
export async function readLegacyRetry(){
 const retry=await mutate('readonly',s=>ask(s.get(throttleId)));
 if(!retry)return retry; // An advisory hint cannot recreate missing retry state.
 try{
  const separate=await mutate('readonly',s=>ask(s.get(turnId)));
  const picked=turnFields(retry,Date.now(),separate?.turn);
  return picked.turn&&(picked.turn.at!==retry.turn?.at||picked.turn.slug!==retry.turn?.slug)?{...retry,...picked}:retry;
 }catch{return retry;}
}
// A reservation replaces the throttle row. Carry the last confirmed turn
// through crashes, and reject stale or malformed hints from another tab.
function turnFields(previous,now,candidate){
 const valid=t=>Number.isSafeInteger(t?.at)&&t.at>=0&&t.at<=now&&
  typeof t.slug==='string'&&legacySegment.test(t.slug);
 const old=previous?.turn;
 const chosen=valid(old)&&(!valid(candidate)||old.at>=candidate.at)?old:candidate;
 return valid(chosen)?{turn:{at:chosen.at,slug:chosen.slug}}:{};
}
// Old modules can replace legacy-retry, but do not use this non-receipt key.
// Only a committed journal mutation may trigger this advisory write. Check
// the live queue inside the same write transaction as any hint deletion/put.
async function maintainLegacyTurn(turn,now=Date.now()){
 const value=turnFields(null,now,turn).turn;
 try{
  await mutate('readwrite',async s=>{
   const saved=await ask(s.get(turnId));
   if(!saved&&!value)return;
   const pending=(await ask(s.getAll())).filter(row=>row?.batch===false&&
    typeof row.id==='string'&&rotationUuid.test(row.id)&&
    typeof row.slug==='string'&&legacySegment.test(row.slug)&&
    typeof row.mode==='string'&&legacySegment.test(row.mode)&&
    Number.isSafeInteger(row.time)&&row.time>=0);
   if(!pending.length){
    if(saved)await ask(s.delete(turnId));
    return;
   }
   // A queue with no other game does not need a new round-robin hint.
   if(!value||!pending.some(row=>row.slug!==value.slug))return;
   const existing=turnFields(null,Math.max(now,Date.now()),saved?.turn).turn;
   if(existing?.at>=value.at)return;
   await ask(s.put({id:turnId,turn:value}));
  });
 }catch{} // An advisory fault never rolls back a receipt, deadline or lease.
}
// Claim only a receipt still in the journal, in the same write transaction.
export async function reserveLegacyRetry(row, now, due){
 return mutate('readwrite',async s=>{
  const entry=await ask(s.get(row.id));
  if(!matches(entry,row))return {gone:true};
  if(Number.isSafeInteger(entry.retryNotBefore)&&entry.retryNotBefore>now) return {parked:entry};
  const previous=await ask(s.get(throttleId));
  if(previous?.due>now)return {retry:previous};
  const value={id:throttleId,startedAt:now,due,attempts:previous?.attempts??0,...turnFields(previous,now)};
  await ask(s.put(value));return {claim:value};
 });
}
export async function finishLegacyRetry(claim,due,attempts,parked,turn){
 const result=await mutate('readwrite',async s=>{
  const value=await ask(s.get(throttleId));
  if(value?.startedAt!==claim.startedAt||value?.due!==claim.due||value.owner)return false;
  if(parked){
   const existing=await ask(s.get(parked.id));
   if(matches(existing,parked)&&(!Number.isSafeInteger(existing.retryNotBefore)||
      parked.retryNotBefore>=existing.retryNotBefore))
    await ask(s.put({...existing,retryNotBefore:parked.retryNotBefore,itemAttempts:parked.itemAttempts}));
  }
  await ask(s.put({id:throttleId,startedAt:value.startedAt,due,attempts,...turnFields(value,value.startedAt,turn)}));
  return true;
 });
 if(result)void maintainLegacyTurn(turn,claim.startedAt);
 return result;
}
export async function removeFallback(r){
 const removed=await mutate('readwrite',async s=>{
  if(!matches(await ask(s.get(r.id)),r))return false;
  await ask(s.delete(r.id));return true;
 });
 if(removed&&r.batch===false)void maintainLegacyTurn();
}


// Claim a list as one durable send window, without changing the older
// single-row protocol or admitting rows owned by the cumulative receiver.
const journalListIds = new Set(['rotation_reversi','porch_pirate']);
const rotationUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validRotationRow = row=>journalListIds.has(row?.slug)&&row.batch===false&&row.mode==='default'&&
 typeof row.id==='string'&&rotationUuid.test(row.id)&&Number.isSafeInteger(row.time)&&row.time>=0;
export async function reserveRotationLegacyList(rows, now, due){
 if(!Array.isArray(rows)||rows.length===0||rows.length>16||
    !Number.isSafeInteger(now)||!Number.isSafeInteger(due)||due<=now)throw new Error('Invalid Rotation list reservation');
 const ids = new Set();
 for(const row of rows){
  if(!validRotationRow(row)||row.slug!==rows[0].slug||ids.has(row.id.toLowerCase())||row.time>now-60000)
    throw new Error('Invalid Rotation journal row');
  ids.add(row.id.toLowerCase());
 }
 return mutate('readwrite',async s=>{
  const picked=[];
  for(const expected of rows){
   const entry=await ask(s.get(expected.id));
   if(!matches(entry,expected)){if(expected===rows[0])return {gone:true};continue;}
   if(Number.isSafeInteger(entry.retryNotBefore)&&entry.retryNotBefore>now){
    if(expected===rows[0])return {parked:entry};
    continue;
   }
   picked.push(entry);
  }
  const previous=await ask(s.get(throttleId));
  if(previous?.due>now)return {retry:previous};
  const previousAttempts=previous?.attempts;
  const attempts=Number.isInteger(previousAttempts)&&previousAttempts>=0&&previousAttempts<=8?previousAttempts:0;
  const value={id:throttleId,startedAt:now,due,attempts,
   owner:crypto.randomUUID(),expected:picked,...turnFields(previous,now)};
  await ask(s.put(value));
  return {claim:{...value,rows:picked}};
 });
}
export async function finishRotationLegacyList(claim,due,attempts,ack=[],parked=[],turn){
 if(!Number.isSafeInteger(due)||due<claim.due||!Number.isSafeInteger(attempts)||attempts<0||attempts>8)
  throw new Error('Invalid Rotation settlement');
 const accepted=new Set(ack), pauses=new Map(parked.map(p=>[p.id,p]));
 const result=await mutate('readwrite',async s=>{
  const value=await ask(s.get(throttleId));
  if(!claim.owner||value?.owner!==claim.owner||value?.due!==claim.due||value?.startedAt!==claim.startedAt)
   return {owned:false,removed:[]};
  if(!Array.isArray(value.expected))return {owned:false,removed:[]};
  const reserved=new Set(value.expected.map(row=>row.id));
  if(accepted.size!==ack.length||ack.some(id=>!reserved.has(id))||parked.some(row=>!reserved.has(row.id)||accepted.has(row.id)))
   return {owned:false,removed:[]};
  const removed=[];
  for(const row of value.expected){
   const entry=await ask(s.get(row.id));
   if(!matches(entry,row))continue;
   if(accepted.has(row.id)){
    await ask(s.delete(row.id));
    removed.push(row.id);
   }else{
    const next=pauses.get(row.id);
    if(next&&Number.isSafeInteger(next.retryNotBefore)&&next.retryNotBefore>=due&&
       Number.isSafeInteger(next.itemAttempts)&&next.itemAttempts>=1&&next.itemAttempts<=8&&
       next.retryNotBefore>=(entry.retryNotBefore??0))
     await ask(s.put({...entry,retryNotBefore:next.retryNotBefore,itemAttempts:next.itemAttempts}));
   }
  }
  const persistedAttempts=removed.length?0:Math.max(value.attempts,attempts);
  await ask(s.put({id:throttleId,startedAt:value.startedAt,due,attempts:persistedAttempts,...turnFields(value,value.startedAt,turn)}));
  return {owned:true,removed,attempts:persistedAttempts};
 });
 if(result.owned)void maintainLegacyTurn(turn,claim.startedAt);
 return result;
}

// Promotion and reservation share the same transaction ordering. A tab
// recovering access to LocalStorage may not take an ID from an active list.
export async function promoteRotationLegacyRow(row,now,copyAndVerify){
 if(!validRotationRow(row)||!Number.isSafeInteger(now)||now<0||typeof copyAndVerify!=='function')
  throw new TypeError('invalid Rotation journal promotion');
 const result=await mutate('readwrite',async s=>{
  const entry=await ask(s.get(row.id));
  if(!matches(entry,row))return 'missing';
  const value=await ask(s.get(throttleId));
  if(value?.due>now&&Array.isArray(value.expected)&&value.expected.some(x=>x.id.toLowerCase()===row.id.toLowerCase()))
   return 'leased';
  if(copyAndVerify(entry,value)!==true)return 'retained';
  await ask(s.delete(row.id));
  return 'promoted';
 });
 if(result==='promoted')void maintainLegacyTurn();
 return result;
}
