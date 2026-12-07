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
export async function listFallback(){return mutate('readonly',s=>ask(s.getAll()));}
export async function removeFallback(r){
 return mutate('readwrite',async s=>{
  if(matches(await ask(s.get(r.id)),r))await ask(s.delete(r.id));
 });
}
