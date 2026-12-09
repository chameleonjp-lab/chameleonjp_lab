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
const batchUsedId='batch-used';
export async function readFallbackState(){
 return mutate('readonly',async s=>{
  const all=await ask(s.getAll());
  return {
   batchUsed:all.some(r=>r.id===batchUsedId&&r.used===true),
   rows:all.filter(r=>r.id!==throttleId&&r.id!==batchUsedId),
  };
 });
}
export async function listFallback(){return (await readFallbackState()).rows;}
export async function markBatchUsed(){
 return mutate('readwrite',async s=>{
  if(!(await ask(s.get(batchUsedId)))?.used) await ask(s.put({id:batchUsedId,used:true}));
 });
}
export async function readLegacyRetry(){return mutate('readonly',s=>ask(s.get(throttleId)));}
// Claim only a receipt still in the journal, in the same write transaction.
export async function reserveLegacyRetry(row, now, due){
 return mutate('readwrite',async s=>{
  const entry=await ask(s.get(row.id));
  if(!matches(entry,row))return {gone:true};
  if(Number.isSafeInteger(entry.retryNotBefore)&&entry.retryNotBefore>now) return {parked:entry};
  const previous=await ask(s.get(throttleId));
  if(previous?.due>now)return {retry:previous};
  const value={id:throttleId,startedAt:now,due,attempts:previous?.attempts??0};
  await ask(s.put(value));return {claim:value};
 });
}
export async function finishLegacyRetry(claim,due,attempts,parked){
 return mutate('readwrite',async s=>{
  const value=await ask(s.get(throttleId));
  if(value?.startedAt!==claim.startedAt||value?.due!==claim.due)return;
  if(parked){
   const existing=await ask(s.get(parked.id));
   if(matches(existing,parked)&&(!Number.isSafeInteger(existing.retryNotBefore)||
      parked.retryNotBefore>=existing.retryNotBefore))
    await ask(s.put({...existing,retryNotBefore:parked.retryNotBefore,itemAttempts:parked.itemAttempts}));
  }
  await ask(s.put({...value,due,attempts}));
 });
}
export async function removeFallback(r){
 return mutate('readwrite',async s=>{
  if(matches(await ask(s.get(r.id)),r))await ask(s.delete(r.id));
 });
}
