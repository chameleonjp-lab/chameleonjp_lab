// One call at the point a new ordinary play actually begins, not on results.
const legacyPrefix = 'chameleonjp-lab:play-start:v1:';
const legacyShadow = 'chameleonjp-lab:play-start-retained:v2:';
const batchPrefix = 'chameleonjp-lab:play-start-batch-ingress:v2:';
const batchUsed = 'chameleonjp-lab:play-start-batch-used:v2';
const retryKey = 'chameleonjp-lab:play-start-legacy-retry:v2';
const path = 'https://mlpnjgezrnhdxsxolyzj.supabase.co/rest/v1/rpc/';
const publishableKey = 'sb_publishable_drzcy0v97knU6FgjqSgBHw_0A9XPdFM';
const officialOrigin = 'https://chameleonjp-lab.github.io';
const officialOrigins = new Set([officialOrigin, 'https://chameleonjp.com']);
// A result tied to a start ID must never move to the cumulative receiver.
// Older tabs, journals and retries retain their original transport.
const countOnlySince = 1798014960000; // 2026-12-23 17:36 JST
const countOnly = new Set(['kubitori_hyakushou', 'usagi_no_hoshihiroi', 'irregular', 'santa_-flyingdisc', 'korenanda',
  'inu_to_amayadori', 'rotation_reversi', 'porch_pirate']);
function cumulativeStart(slug, mode, options) {
  if (!countOnly.has(slug) || mode !== 'default' || options?.legacyOwned ||
      !Number.isSafeInteger(options?.startedAt) || options.startedAt < countOnlySince ||
      !uuidV4.test(options.id) || options.id !== options.id.toLowerCase()) return false;
  const route = globalThis.location?.pathname;
  // The Santa URL changed. Keep its established counter and queued start IDs.
  const folder = slug === 'santa_-flyingdisc' ? 'santa_flyingdisc' : slug;
  if (route !== '/'+folder+'/' && route !== '/'+folder+'/index.html' &&
      !(slug === 'porch_pirate' && route === '/porch_pirate/play.html')) return false;
  try {
    return !!globalThis.indexedDB?.open && !!globalThis.IDBKeyRange &&
      typeof globalThis.crypto?.randomUUID === 'function';
  } catch { return false; }
}
// Head Spinner only. Inclusive, 2026-12-18 23:25 JST. Keep the same cutoff on retry.
const spinnerSince = 1797603900000;
const BATCH_MODES = Object.freeze({});
const legacy = new Map();
const ingress = new Map();
const saved = new Set();
const disputedStarts = new Set();
const deferredPrimary = new Set();
const deferredLocalPair = new Set();
let primaryRetryTimer;

function primaryKeysReadable(id) {
  let store;
  try {
    store=globalThis.localStorage;
    if(!store)return !(deferredPrimary.has(id)||deferredLocalPair.has(id));
    // An unavailable store still uses the existing unduplicated journal path.
    void store.length;
  } catch { return !(deferredPrimary.has(id)||deferredLocalPair.has(id)); }
  try {
    for(const prefix of [legacyPrefix, legacyShadow, batchPrefix]) store.getItem(prefix+id);
    return true;
  } catch { return false; }
}

function armPrimaryRetry() {
  if((!deferredPrimary.size&&!deferredLocalPair.size)||primaryRetryTimer!==undefined)return;
  primaryRetryTimer=setTimeout(()=>{
    primaryRetryTimer=undefined;
    if(deferredLocalPair.size)pump();
    void recoverFallback();
  },30_000);
}

let startupJournalChecked = false;
function holdDisputed(id, code) {
  if (!disputedStarts.has(id)) emit(code);
  disputedStarts.add(id);
  deferredPrimary.delete(id);
  deferredLocalPair.delete(id);
  legacy.delete(id);
  ingress.delete(id);
  journalLegacy.delete(id);
}
function canDrainStarts() {
  if (startupJournalChecked) return true;
  try {
    if (!globalThis.indexedDB) return true;
  } catch {
    // A blocked getter is different from an environment with no journal API.
  }
  void recoverFallback();
  return false;
}
const minute = 60_000;
const ROTATION_REVERSI = 'rotation_reversi';
const PORCH_PIRATE = 'porch_pirate';
const journalListSlugs = new Set([ROTATION_REVERSI, PORCH_PIRATE]);
// Unlike Rotation, these modes may still use the original single-ID receiver.
const optionalListModes = new Set([
  '100m_hashigo', 'sruatnec', 'bonnoumekkyaku_joyanokane',
  'kubitori_hyakushou', 'usagi_no_hoshihiroi', 'irregular', 'santa_-flyingdisc', 'korenanda',
  'elevator_jump_hard_ej6_lift5', 'elevator_jump_normal_ej6_lift5', 'galaxy_shark',
  'inu_to_amayadori', 'liquid_reversi', PORCH_PIRATE, 'mojisu_mahou', 'otoshidama_chinchiro', 'tsunawataru',
]);
let listUnavailableUntil = 0;
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validSegment = /^[a-z0-9][a-z0-9_-]{0,79}$/;
let alreadyUsed = false;
let legacyBusy = false;
let batchBusy;
let batchInstance;
let batchImportAttempt=0, batchImportTimer;
let timer;
let ingressRetryAt = 0;
let failures = 0;
let legacyCooldown = {due:0,attempts:0};
let fallbackImportAttempt = 0, fallbackImportDue = 0;
let fallbackModule, fallbackRecoveryTimer, fallbackAccessTimer, shadowBusy, fallbackWrites=Promise.resolve();
const journalLegacy=new Set();
const backupRow=(p,batch)=>({id:p.id,slug:p.slug,mode:p.mode??'default',time:p.time,batch});
function openFallback(){
  try{
    if(!globalThis.indexedDB)return Promise.resolve(null);
  }catch{
    // The journal may exist even when a quiet page cannot read the getter.
    if(fallbackAccessTimer===undefined)fallbackAccessTimer=setTimeout(()=>{
      fallbackAccessTimer=undefined;
      void recoverFallback();
    },30_000);
    return Promise.resolve(null);
  }
  if(fallbackAccessTimer!==undefined){clearTimeout(fallbackAccessTimer);fallbackAccessTimer=undefined;}
  if(!fallbackModule&&Date.now()<fallbackImportDue)return Promise.resolve(null);
  clearTimeout(fallbackRecoveryTimer);
  const load=fallbackImportAttempt===0?()=>import('./play-start-backup.mjs')
    :()=>import('./play-start-backup.mjs?retry='+fallbackImportAttempt);
  return fallbackModule??=load().catch(e=>{
    fallbackModule=undefined;
    fallbackImportAttempt++;
    const wait=backoff(fallbackImportAttempt,5_000);
    fallbackImportDue=Date.now()+wait;
    // A quiet reopen may have only IndexedDB records and no normal pump.
    // Limit automatic asset retries; later page lifecycle cues still recover.
    if(fallbackImportAttempt<=3)fallbackRecoveryTimer=setTimeout(()=>void recoverFallback(),wait);
    throw e;
  });
}
function fallbackTask(action){
  fallbackWrites=fallbackWrites.then(()=>openFallback()).then(m=>m&&action(m)).catch(()=>emit('fallback_store_deferred'));
  return fallbackWrites;
}
function primaryMatches(row){
  const keys=row.batch?[batchPrefix+row.id]:[legacyShadow+row.id,legacyPrefix+row.id];
  return keys.some(k=>{
    const r=readStoredStart(k,row.id,k.startsWith(batchPrefix));
    return r?.slug===row.slug&&(r.mode??'default')===row.mode&&r.time===row.time&&
      (!Number.isSafeInteger(row.retryNotBefore)||(r.retryNotBefore??0)>=row.retryNotBefore);
  });
}
// Persist a future deadline before giving LocalStorage ownership. Re-read the
// shared outbox in case another tab wrote a stricter floor after our IDB read.
function restoreJournalRetryFloor(retry) {
  if(!Number.isSafeInteger(retry?.due)||retry.due<=Date.now())return true;
  const read=()=>{
    try{
      const state=JSON.parse(localStorage.getItem(retryKey)||'null');
      if(Number.isSafeInteger(state?.due)&&Number.isSafeInteger(state?.attempts)&&
          state.attempts>=0&&state.attempts<=8)return state;
    }catch{}
    return null;
  };
  const local=read();
  const required=Math.max(retry.due,legacyCooldown.due,local?.due??0);
  const normalize=value=>Number.isSafeInteger(value)&&value>=0&&value<=8?value:0;
  const attempts=Math.max(retry.due===required?normalize(retry.attempts):0,
    legacyCooldown.due===required?normalize(legacyCooldown.attempts):0,
    local?.due===required?local.attempts:0);
  if(local?.due===required&&local.attempts===attempts&&local.initial!==true){
    legacyCooldown=local;return true;
  }
  delayLegacy(required,attempts);
  const savedFloor=read();
  if(savedFloor&&savedFloor.initial!==true&&
      (savedFloor.due>required||(savedFloor.due===required&&savedFloor.attempts>=attempts))){
    legacyCooldown=savedFloor;return true;
  }
  return false;
}
function recoverFallback(){
  if(shadowBusy)return shadowBusy;
  shadowBusy=(async()=>{
    await fallbackWrites;
    const module=await openFallback();
    if(!module)return;
    // An old cached journal module can still recover legacy UUIDs.
    const {rows,batchUsed:fromJournal}=typeof module.readFallbackState==='function'
      ?await module.readFallbackState():{rows:await module.listFallback(),batchUsed:false};
    let wake=!startupJournalChecked||(fromJournal&&!alreadyUsed);
    alreadyUsed ||= fromJournal;
    const journalIds=new Set(rows.map(row=>row?.id));
    for(const id of deferredPrimary){
      if(!journalIds.has(id)&&primaryKeysReadable(id)){deferredPrimary.delete(id);wake=true;}
    }
    const guardedRotation=typeof module.promoteRotationLegacyRow==='function';
    if(!rows.length&&!guardedRotation){
      startupJournalChecked=true;
      armPrimaryRetry();
      if(wake)pump();
      return;
    }
    recover();
    const retry=await module.readLegacyRetry();
    if(guardedRotation)restoreJournalRetryFloor(retry);
    else if(retry?.due>legacyCooldown.due)delayLegacy(retry.due,retry.attempts);
    for(const row of rows){
      if(disputedStarts.has(row.id))continue;
      if(!uuidV4.test(row?.id)||typeof row.slug!=='string'||!validSegment.test(row.slug)||
        typeof row.mode!=='string'||!validSegment.test(row.mode)||!Number.isSafeInteger(row.time)||row.time<0||
        typeof row.batch!=='boolean')continue;
      if(!primaryKeysReadable(row.id)){
        if(!deferredPrimary.has(row.id))emit('fallback_primary_check_deferred');
        deferredPrimary.add(row.id);
        continue;
      }
      deferredPrimary.delete(row.id);
      const same=(row.batch?ingress:legacy).get(row.id);
      const other=(row.batch?legacy:ingress).get(row.id);
      if(other||(same&&(same.slug!==row.slug||(same.mode??'default')!==row.mode||same.time!==row.time))){
        holdDisputed(row.id,'fallback_identity_conflict');continue;
      }
      const {batch,...play}=row;
      const keep=same&&(!Number.isSafeInteger(play.retryNotBefore)||
        (same.retryNotBefore??0)>=play.retryNotBefore)?same:play;
      if(!batch&&journalListSlugs.has(row.slug)&&row.mode==='default'&&guardedRotation){
        const handoff=await module.promoteRotationLegacyRow(row,Date.now(),(entry,currentRetry)=>{
          if(!restoreJournalRetryFloor(currentRetry))return false;
          const replay={...keep,...entry};
          return primaryMatches(entry)||(save(replay,false,false)&&primaryMatches(entry));
        });
        if(handoff==='leased'||handoff==='retained'){
          journalLegacy.add(row.id);
          legacy.set(row.id,keep);
          wake=true;
        }else{
          journalLegacy.delete(row.id);
          if(handoff==='missing'&&!retained(row.id,false))legacy.delete(row.id);
          wake=true;
        }
        continue;
      }
      const copied=primaryMatches(row)||(save(keep,batch,false)&&primaryMatches(row));
      if(batch){
        // Even if localStorage is denied, save() has queued this receipt in
        // memory. Keep the journal copy until the real outbox owns it.
        wake=true;
        continue;
      }
      if(!copied){
        journalLegacy.add(row.id);wake=true;
        continue;
      }
      wake=true;
      journalLegacy.delete(row.id);
      await module.removeFallback(row);
    }
    startupJournalChecked=true;
    armPrimaryRetry();
    if(wake)pump();
  })().catch(()=>emit('fallback_recovery_deferred')).finally(()=>{shadowBusy=undefined;});
  return shadowBusy;
}
function emit(code) {
  try { globalThis.window?.dispatchEvent?.(new CustomEvent('lab-play-count-warning',{detail:{code}})); } catch {}
}
function routes(key) {
  if (key.startsWith(legacyPrefix)) return [legacy,legacyPrefix];
  if (key.startsWith(legacyShadow)) return [legacy,legacyShadow];
  if (key.startsWith(batchPrefix)) return [ingress,batchPrefix];
  return null;
}
function readStoredStart(key,id,batched=false) {
  let value;
  try{value=JSON.parse(localStorage.getItem(key)??'null');}catch{return null;}
  if(!uuidV4.test(id)||value?.id!==id||typeof value.slug!=='string'||!validSegment.test(value.slug)||
    !Number.isSafeInteger(value.time)||value.time<0||
    (batched&&(typeof value.mode!=='string'||!validSegment.test(value.mode))))return null;
  return value;
}
function recover() {
  const keys = new Set();
  try {
    alreadyUsed ||= localStorage.getItem(batchUsed)==='1';
    const snapshot=Array.from({length:localStorage.length},(_,n)=>localStorage.key(n));
    const existingKeys=new Set(snapshot);
    for(const id of deferredLocalPair){
      if(primaryKeysReadable(id))deferredLocalPair.delete(id);
    }
    for (const key of snapshot) {
      const pair=key&&routes(key);
      if (!pair) continue;
      const [map,prefix]=pair;
      const id=key.slice(prefix.length);
      const exact=readStoredStart(key,id,map===ingress);
      if(disputedStarts.has(id)){
        map.delete(id);
        if(exact)keys.add(key);
        continue;
      }
      if(map===legacy){
        // A readable copy does not win just because its known twin cannot be read.
        if(existingKeys.has(legacyPrefix+id)&&existingKeys.has(legacyShadow+id)&&
           !primaryKeysReadable(id)){
          if(!deferredLocalPair.has(id))emit('legacy_pair_check_deferred');
          deferredLocalPair.add(id);
          keys.add(key);
          continue;
        }
        const original=prefix===legacyPrefix?exact:
          existingKeys.has(legacyPrefix+id)?readStoredStart(legacyPrefix+id,id):null;
        const shadow=prefix===legacyShadow?exact:
          existingKeys.has(legacyShadow+id)?readStoredStart(legacyShadow+id,id):null;
        if(original&&shadow&&(original.slug!==shadow.slug||
          (original.mode??'default')!==(shadow.mode??'default'))){
          holdDisputed(id,'start_identity_conflict');
        }
        if(disputedStarts.has(id)){
          legacy.delete(id);
          if(exact)keys.add(key);
          continue;
        }
      }
      // Prefer a valid retained copy; an unreadable shadow must not mask the
      // valid original from an older tab or be marked as a durable receipt.
      const value=prefix===legacyPrefix ? readStoredStart(legacyShadow+id,id)??exact : exact;
      if (value) {
        map.set(id,value);if(exact)keys.add(key);
        if (prefix===legacyPrefix) {
          // An older open tab can trim its own keys. Mirror every valid old
          // receipt we have seen, without changing the destination or UUID.
          const shadow=legacyShadow+id;
          try {
            if (localStorage.getItem(shadow)===null) localStorage.setItem(shadow,JSON.stringify(value));
            if (readStoredStart(shadow,id)) keys.add(shadow);
          } catch { emit('legacy_shadow_write_failed'); }
        }
      }
    }
    for (const key of saved) {
      if (keys.has(key)) continue;
      const [map,prefix]=routes(key);
      const id=key.slice(prefix.length);
      if(map!==legacy||(!keys.has(legacyPrefix+id)&&!keys.has(legacyShadow+id)))map.delete(id);
    }
    saved.clear();for(const key of keys)saved.add(key);
    const seen=JSON.parse(localStorage.getItem(retryKey)||'null');
    if(Number.isSafeInteger(seen?.due)&&Number.isSafeInteger(seen?.attempts)&&
      (seen.due>legacyCooldown.due||(seen.due===legacyCooldown.due&&legacyCooldown.initial===true&&seen.initial!==true)))
      legacyCooldown=seen;
  } catch { emit('legacy_storage_read_failed'); }
  armPrimaryRetry();
}
function save(play, batch, allowFallback=true) {
  const prefix=batch?batchPrefix:legacyShadow, map=batch?ingress:legacy;
  map.set(play.id,play);
  const k=prefix+play.id;
  try {
    const text=JSON.stringify(play);
    localStorage.setItem(k,text);
    if(localStorage.getItem(k)!==text) throw new Error('start persistence readback mismatch');
    saved.add(k);
    if (batch) localStorage.setItem(batchUsed,'1');
  } catch {
    emit('legacy_storage_write_failed');
    if(allowFallback)void fallbackTask(async m=>{if(!await m.saveFallback(backupRow(play,batch)))emit('fallback_identity_conflict');});
  }
  return saved.has(k);
}
function retained(id,batch) {
  return batch?saved.has(batchPrefix+id):saved.has(legacyShadow+id)||saved.has(legacyPrefix+id);
}
function remove(play, batch) {
  const keys=(batch?[batchPrefix]:[legacyShadow,legacyPrefix]).map(prefix=>prefix+play.id);
  (batch?ingress:legacy).delete(play.id);
  for (const key of keys) try {
    const stored=readStoredStart(key,play.id,batch);
    if(!batch&&(!stored||stored.slug!==play.slug||(stored.mode??'default')!==(play.mode??'default'))){
      saved.delete(key);continue;
    }
    localStorage.removeItem(key);saved.delete(key);
  } catch {}
  // Any in-tab fallback write must precede this exact receipt acknowledgement.
  void fallbackTask(m=>m.removeFallback(backupRow(play,batch)));
}
function delayLegacy(due,attempts,initial=false) {
  legacyCooldown=initial?{due,attempts,initial:true}:{due,attempts};
  try {localStorage.setItem(retryKey,JSON.stringify(legacyCooldown));} catch {}
}
function backoff(attempts,base,sample=Math.random()) {
  return Math.min(15*minute,base*2**Math.min(6,attempts-1))+Math.floor(sample*10_000);
}
function legacyRetryDelay(attempt,retryAfter) {
  const sample=Math.random();
  const local=backoff(attempt,minute,sample);
  const bound=3600_000;
  const floor=Math.min(retryAfter*1000,bound);
  if(local>floor)return local;
  // Preserve the server's minimum without synchronizing waiting clients.
  const spread=Math.min(10_000,floor/10,bound-floor);
  return floor+Math.floor(sample*spread);
}
function canSendLegacy(now,closing) {
  return now>=legacyCooldown.due||(closing&&legacyCooldown.initial===true&&legacyCooldown.attempts===0);
}
function storedIdentityMatches(play) {
  if (!primaryKeysReadable(play.id)) return false;
  const matching = [];
  for (const prefix of [legacyShadow,legacyPrefix]) {
    const row = readStoredStart(prefix+play.id,play.id);
    if (row) matching.push(row);
  }
  return matching.length > 0 && matching.every(row => row.slug === play.slug && row.time === play.time &&
    (row.mode??'default') === (play.mode??'default'));
}
function matchingStarts(first, now) {
  if(first.slug===PORCH_PIRATE&&(first.mode??'default')!=='default')return [first];
  if (first.slug !== ROTATION_REVERSI &&
      (!optionalListModes.has(first.slug) || now < listUnavailableUntil)) return [first];
  if (journalLegacy.has(first.id) || !storedIdentityMatches(first)) return [first];
  const group = [first], ids = new Set([first.id.toLowerCase()]);
  for (const play of legacy.values()) {
    if (group.length === 16) break;
    if (play.slug !== first.slug || (first.slug===PORCH_PIRATE&&(play.mode??'default')!=='default') || ids.has(play.id.toLowerCase()) || journalLegacy.has(play.id) || disputedStarts.has(play.id) || deferredPrimary.has(play.id) || deferredLocalPair.has(play.id) ||
        play.retryNotBefore > now || !storedIdentityMatches(play)) continue;
    group.push(play);
    ids.add(play.id.toLowerCase());
  }
  return group;
}
// A full refusal can be a busy minute. Keep the submitted IDs together:
// rotating only the first rejected ID would resend the rest every minute.
function deferRefusedStarts(group, retryAfter) {
  const attempt = Math.min(8, 1 + Math.max(...group.map(play =>
    Number.isSafeInteger(play.itemAttempts) ? Math.max(0,play.itemAttempts) : 0)));
  const minimum = Math.min(15*minute, 2**attempt * minute);
  const spread = Math.max(10_000, Math.min(2*minimum, 15*minute-minimum));
  const delay = minimum + Math.floor(Math.random()*spread);
  const retryNotBefore = Date.now() + Math.max(delay, Math.min(3600,retryAfter)*1000);
  for (const play of group) {
    if (!storedIdentityMatches(play)) continue;
    const current = readStoredStart(legacyShadow+play.id,play.id);
    if (current?.retryNotBefore > retryNotBefore) continue;
    save({...play,itemAttempts:attempt,retryNotBefore},false,false);
  }
}
// An IndexedDB-only receipt is reserved and acknowledged in the journal.
function rotationJournalList(first,now) {
  const eligible = play => journalListSlugs.has(first.slug) && play.slug === first.slug && (play.mode??'default') === 'default' &&
    journalLegacy.has(play.id) && !retained(play.id,false) && !retained(play.id,true) &&
    !disputedStarts.has(play.id) && !deferredPrimary.has(play.id) && !deferredLocalPair.has(play.id) &&
    primaryKeysReadable(play.id) && !ingress.has(play.id) && ![legacyShadow,legacyPrefix,batchPrefix].some(key=>
      readStoredStart(key+play.id,play.id,key===batchPrefix)) &&
    now >= play.time+minute && !(play.retryNotBefore>now);
  if (!eligible(first)) return null;
  const list=[first], seen=new Set([first.id.toLowerCase()]);
  for (const play of legacy.values()) {
    if(list.length===16)break;
    if(seen.has(play.id.toLowerCase())||!eligible(play))continue;
    seen.add(play.id.toLowerCase());list.push(play);
  }
  return list.map(play=>backupRow(play,false));
}
async function sendRotationJournalList(module,rows,now) {
  // An IDB failure after ownership is uncertain is not a reason to send again.
  try {
    const result=await module.reserveRotationLegacyList(rows,now,now+minute);
    const first=rows[0];
    if(result.gone){journalLegacy.delete(first.id);if(!retained(first.id,false))legacy.delete(first.id);return;}
    if(result.parked){legacy.set(first.id,{...legacy.get(first.id),retryNotBefore:result.parked.retryNotBefore,itemAttempts:result.parked.itemAttempts});return;}
    if(result.retry){delayLegacy(result.retry.due,result.retry.attempts);return;}
    const claim=result.claim;
    delayLegacy(claim.due,claim.attempts);
    const distinct=new Set(claim.rows.map(r=>r.id.toLowerCase()));
    let ack=null,retryAfter=0;
    const nativeSignal=globalThis.AbortSignal?.timeout?.(8000);
    const controller=!nativeSignal&&typeof AbortController==='function'?new AbortController():null;
    const deadline=controller?setTimeout(()=>controller.abort(),8000):undefined;
    try{
      const response=await fetch(path+'lab_record_play_start_list_v1',{
        method:'POST',credentials:'omit',redirect:'error',keepalive:true,
        headers:{apikey:publishableKey,'content-type':'application/json'},
        signal:nativeSignal??controller?.signal,
        body:JSON.stringify({p_game_slug:claim.rows[0].slug,p_play_ids:claim.rows.map(r=>r.id)}),
      });
      if(response.status===404&&claim.rows[0].slug===PORCH_PIRATE)listUnavailableUntil=Date.now()+60*minute;
      const retry=response.headers?.get('retry-after')??'';
      retryAfter=/^\d+$/.test(retry)?Number(retry):(Math.max(0,(Date.parse(retry)-Date.now())/1000)||0);
      const decision=response.ok?await response.json():null;
      if(Array.isArray(decision)&&new Set(decision).size===decision.length&&decision.every(id=>distinct.has(id))){
        ack=new Set(decision);
      }
    }catch{}finally{if(deadline!==undefined)clearTimeout(deadline);}
    const finishedAt=Date.now();
    const tries=ack===null?Math.min(8,claim.attempts+1):0;
    const interval=ack===null?legacyRetryDelay(tries,retryAfter):minute;
    const due=Math.max(claim.due,finishedAt+interval);
    const rejected=ack===null?[]:claim.rows.filter(row=>!ack.has(row.id.toLowerCase())).map(row=>{
      const itemAttempts=Math.min(8,(Number.isSafeInteger(row.itemAttempts)?Math.max(0,row.itemAttempts):0)+1);
      return {id:row.id,itemAttempts,retryNotBefore:Math.max(due,finishedAt+backoff(itemAttempts,2*minute),finishedAt+Math.min(3600,retryAfter)*1000)};
    });
    const ackIds=claim.rows.filter(row=>ack?.has(row.id.toLowerCase())).map(row=>row.id);
    const settled=await module.finishRotationLegacyList(claim,due,tries,ackIds,rejected);
    if(!settled.owned){await recoverFallback();return;}
    delayLegacy(due,settled.attempts);
    for(const id of settled.removed){
      journalLegacy.delete(id);
      if(!retained(id,false))legacy.delete(id);
    }
    for(const item of rejected){
      const row=legacy.get(item.id);
      if(row&&journalLegacy.has(item.id))legacy.set(item.id,{...row,...item});
    }
  }catch{emit('fallback_store_deferred');}
}
async function sendOneV1(closing) {
  recover();
  // The per-record IDB handoff awaits a transaction between rows. A wake
  // in the middle of that scan must not send a partial prefix, even if
  // some rows already reached LocalStorage and no IDB-only row is visible yet.
  const recovering=shadowBusy;
  if(!closing&&recovering&&[...legacy.values()].some(play=>journalListSlugs.has(play.slug))){
    await recovering;
    // Durable handoffs that joined this scan queue one more read in .then().
    // Let those callbacks run even if this sender joined first. Wait for
    // that snapshot only, without polling, starting extra reads or waiting
    // forever for unrelated starts that arrive later.
    await Promise.resolve();
    const handoffScan=shadowBusy;
    if(handoffScan && handoffScan!==recovering)await handoffScan;
    recover();
  }
  if (navigator.onLine===false||!canSendLegacy(Date.now(),closing)) return;
  const now=Date.now();
  const next=[...legacy.values()].filter(play=>
    !deferredPrimary.has(play.id) && !deferredLocalPair.has(play.id) &&
    (!Number.isSafeInteger(play.retryNotBefore)||play.retryNotBefore<=now) &&
    // Closing/reopening must not send the first Rotation start before its window.
    ((play.slug!==ROTATION_REVERSI&&play.slug!=='kubitori_hyakushou'&&play.slug!=='usagi_no_hoshihiroi'&&play.slug!=='irregular'&&play.slug!=='santa_-flyingdisc'&&play.slug!=='korenanda'&&play.slug!=='100m_hashigo'&&play.slug!=='sruatnec'&&play.slug!=='bonnoumekkyaku_joyanokane')||now>=play.time+minute))
    .sort((a,b)=>a.time-b.time)[0];
  if (!next) return;
  let tries=legacyCooldown.attempts, claim, module;
  if(journalLegacy.has(next.id)){
    module=await openFallback();
    if(!module)return;
    if(typeof module.reserveRotationLegacyList==='function'&&typeof module.finishRotationLegacyList==='function'&&typeof globalThis.crypto?.randomUUID==='function'){
      const list=rotationJournalList(next,now);
      if(list?.length>1&&(next.slug===ROTATION_REVERSI||now>=listUnavailableUntil))return sendRotationJournalList(module,list,now);
    }
    const result=await module.reserveLegacyRetry(backupRow(next,false),now,now+minute);
    if(result.gone){journalLegacy.delete(next.id);if(!retained(next.id,false))legacy.delete(next.id);return;}
    if(result.parked){
      legacy.set(next.id,{...next,retryNotBefore:result.parked.retryNotBefore,itemAttempts:result.parked.itemAttempts});
      return;
    }
    if(result.retry){delayLegacy(result.retry.due,result.retry.attempts);return;}
    claim=result.claim;
    tries=claim.attempts;
  }
  const settle=async(due,attempts,parked)=>{
    if(claim)await module.finishLegacyRetry(claim,due,attempts,parked);
    delayLegacy(due,attempts);
  };
  // Clear the never-attempted marker before any request. Subsequent close
  // signals cannot bypass the reservation, cooldown or failure backoff.
  delayLegacy(now+minute,tries);
  const group = claim ? [next] : matchingStarts(next, now);
  const useList = next.slug === ROTATION_REVERSI || group.length > 1;
  let retryAfter=0, ambiguousFalse=false, accepted=false, allRefused=false;
  // Keep the legacy slot available when older WebViews lack the static timeout helper.
  const nativeSignal=globalThis.AbortSignal?.timeout?.(8000);
  const controller=!nativeSignal&&typeof AbortController==='function'?new AbortController():null;
  const deadline=controller?setTimeout(()=>controller.abort(),8000):undefined;
  try {
    const response=await fetch(path+(useList?'lab_record_play_start_list_v1':'lab_record_play_start_v1'),{
      method:'POST',credentials:'omit',redirect:'error',keepalive:true,
      headers:{apikey:publishableKey,'content-type':'application/json'},
      signal:nativeSignal??controller?.signal,
      body:JSON.stringify(useList ? {p_game_slug:next.slug,p_play_ids:group.map(play=>play.id)} :
        {p_game_slug:next.slug,p_play_id:next.id}),
    });
    const h=response.headers?.get('retry-after')??'';
    retryAfter=/^\d+$/.test(h)?Number(h):(Math.max(0,(Date.parse(h)-Date.now())/1000)||0);
    const decision=response.ok ? await response.json() : null;
    if (useList) {
      if (response.status === 404 && next.slug !== ROTATION_REVERSI) {
        listUnavailableUntil = Date.now() + 60*minute;
      }
      const sent = new Set(group.map(play=>play.id.toLowerCase()));
      if (Array.isArray(decision) && decision.length <= sent.size &&
          new Set(decision).size === decision.length && decision.every(id=>sent.has(id))) {
        allRefused = decision.length === 0;
        const acknowledged = new Set(decision);
        for (const play of group.slice(1)) {
          if (acknowledged.has(play.id.toLowerCase()) && storedIdentityMatches(play)) remove(play,false);
        }
        // A late partial response cannot re-create or replace another tab's receipt.
        if (claim || storedIdentityMatches(next)) {
          accepted = acknowledged.has(next.id.toLowerCase());
          ambiguousFalse = !accepted;
        }
      }
    } else {
      ambiguousFalse=decision===false;
      allRefused=ambiguousFalse;
      accepted=decision===true;
    }
    // A legacy false conflates admission pressure and invalid inputs; never
    // discard a valid recorded start just because the server returned false.
  } catch {} finally {
    if(deadline!==undefined)clearTimeout(deadline);
  }
  if(accepted){
    await settle(Date.now()+minute,0);
    journalLegacy.delete(next.id);
    remove(next,false);
    return;
  }
  if (allRefused && !claim && optionalListModes.has(next.slug) &&
      !journalLegacy.has(next.id) && (useList || retained(next.id,false))) {
    deferRefusedStarts(group,retryAfter);
    await settle(Date.now()+minute,0);
    return;
  }
  if(ambiguousFalse){
    // An obsolete slug must not permanently block unrelated valid starts.
    // Park only this entry but keep its original UUID and contents.
    const itemAttempts=Math.min(8,(Number.isSafeInteger(next.itemAttempts)?Math.max(0,next.itemAttempts):0)+1);
    const later={...next,itemAttempts,retryNotBefore:Date.now()+backoff(itemAttempts,2*minute)};
    legacy.set(next.id,later);
    try{const key=legacyShadow+next.id;localStorage.setItem(key,JSON.stringify(later));saved.add(key);}
    catch{emit('legacy_storage_write_failed');}
    const nowAfter=Date.now();
    const keepInJournal=claim&&module.LEGACY_ITEM_BACKOFF===1;
    await settle(keepInJournal ? nowAfter+minute : Math.max(nowAfter+minute,claim?later.retryNotBefore:0),
      0,keepInJournal?{...backupRow(later,false),retryNotBefore:later.retryNotBefore,itemAttempts}:undefined);
    return;
  }
  const attempt=Math.min(8,tries+1);
  await settle(Date.now()+legacyRetryDelay(attempt,retryAfter),attempt);
}
async function drainLegacy(closing) {
  if(legacyBusy||!legacy.size||navigator.onLine===false||!canSendLegacy(Date.now(),closing)||!canDrainStarts())return;
  legacyBusy=true;
  try {
    if (navigator.locks?.request)
      await navigator.locks.request(legacyPrefix+'send',{ifAvailable:true},lock=>lock?sendOneV1(closing):undefined);
    else await sendOneV1(closing);
  } finally {legacyBusy=false;}
}
let ingressClosePending = false;
async function drainBatch(closing) {
  if (batchBusy) {
    if (closing) ingressClosePending = true;
    return batchBusy;
  }
  if((!alreadyUsed&&!ingress.size)||Date.now()<ingressRetryAt||!canDrainStarts())return;
  clearTimeout(batchImportTimer);
  batchBusy=(async()=>{
    if(!batchInstance){
      let mod;
      try {
        mod=await (batchImportAttempt===0?import('./play-start-batch.mjs'):import('./play-start-batch.mjs?retry='+batchImportAttempt));
      } catch(e) {batchImportAttempt++;throw e;}
      const {startPlayBatchInBrowser}=mod;
      batchInstance=startPlayBatchInBrowser({window,endpoint:path+'lab_record_play_start_batch_v1',publishableKey,report:({code})=>emit(code)});
    }
    for(const play of [...ingress.values()]){
      if(disputedStarts.has(play.id)||deferredPrimary.has(play.id)||deferredLocalPair.has(play.id))continue;
      await batchInstance.record(play.slug,play.id,play.time,play.mode);
      // Persist a wake marker only after the canonical outbox commit. A later
      // tab can then rediscover any unacknowledged count without localStorage.
      let marked=false;
      try {localStorage.setItem(batchUsed,'1');marked=localStorage.getItem(batchUsed)==='1';} catch {}
      try {
        const module=await openFallback();
        if(module){await module.markBatchUsed();marked=true;}
      } catch {}
      if(!marked)throw new Error('No durable batch wake marker');
      alreadyUsed=true;
      remove(play,true);
    }
    if(closing || ingressClosePending) await batchInstance.flush(true);
    ingressRetryAt=0;failures=0;
  })().catch(()=>{
    failures=Math.min(8,failures+1);
    const wait=backoff(failures,15_000);
    ingressRetryAt=Date.now()+wait;
    // A returning tab can have an existing outbox but no ingress rows to
    // keep the general pump alive. Retry loading its sender, not a new start.
    if(!batchInstance&&batchImportAttempt>0&&batchImportAttempt<=3)
      batchImportTimer=setTimeout(()=>void drainBatch(false),wait);
    emit('batch_ingress_deferred');
  }).finally(()=>{ingressClosePending=false;batchBusy=undefined;});
  return batchBusy;
}
function pump(closing=false) {
  clearTimeout(timer);recover();
  void drainLegacy(closing).catch(()=>emit('legacy_send_deferred'));
  void drainBatch(closing);
  if(!closing&&(legacy.size||ingress.size))timer=setTimeout(pump,5000);
}
export const PLAY_START_DURABLE_HANDOFF = 1;
// Rotation must never hand off to an older client that submits individual starts.
export const ROTATION_PLAY_START_LIST = 1;

function identifyStart(slug,options) {
  if(!officialOrigins.has(globalThis.location?.origin)||typeof slug!=='string'||!validSegment.test(slug))return false;
  const mode=options?.mode??'default';
  if(typeof mode!=='string'||!validSegment.test(mode))return false;
  const requireBatch=options?.requireBatch===true;
  if(requireBatch&&(options?.legacyOwned===true||typeof options?.id!=='string'||!Number.isSafeInteger(options?.startedAt))){
    emit('batch_handoff_identity_required');return false;
  }
  const spinner=slug==='head_spinner';
  if(spinner&&(!requireBatch||mode!=='default'||!Number.isSafeInteger(spinnerSince)||
    spinnerSince<=0||options.startedAt<spinnerSince||location.origin!=='https://chameleonjp.com'))return false;
  const suppliedId=options?.id??globalThis.crypto?.randomUUID?.();
  if(typeof suppliedId!=='string'||!uuidV4.test(suppliedId)){emit('start_identity_invalid');return false;}
  // The spinner receiver gets only totals. Deduplicate UUID spellings before local storage.
  const id=spinner ? suppliedId.toLowerCase() : suppliedId;
  const now=Date.now(), startedAt=options?.startedAt??now;
  // A game may have kept a local receipt while this module or the network
  // was unavailable. Carry its original day, not the day of redistribution.
  if(!Number.isSafeInteger(startedAt)||startedAt<0||startedAt>now+minute) {
    emit('start_time_invalid');return false;
  }
  recover();
  if(disputedStarts.has(id)){emit('start_identity_conflict');return false;}
  if(deferredPrimary.has(id)||deferredLocalPair.has(id)){emit('fallback_primary_check_deferred');return false;}
  const legacyOwned=options?.legacyOwned===true;
  const legacyPrevious=legacy.get(id), batchPrevious=ingress.get(id);
  const previous=legacyPrevious??batchPrevious;
  if((legacyOwned&&batchPrevious)||(previous&&(previous.slug!==slug||(previous.mode??'default')!==mode||
      (options?.startedAt!=null&&previous.time!==startedAt&&!(legacyOwned&&legacyPrevious))))){
    emit('start_identity_conflict');return false;
  }
  // If an older module was already attempted, its copy might be accepted
  // and gone. Only replay that UUID via legacy, never as another scalar
  // credit. A still-present legacy copy keeps its existing timestamp.
  // Receipt acknowledgements still mean local ownership, not server acceptance.
  const batched=!legacyOwned&&(previous?!!batchPrevious:spinner||cumulativeStart(slug,mode,options)||
    Object.hasOwn(BATCH_MODES,slug)&&BATCH_MODES[slug].includes(mode));
  // A caller already committed to the batched path cannot silently move its
  // pending receipt to V1 when a mode is disabled or a cached policy is stale.
  if(requireBatch&&!batched){
    emit('batch_handoff_deferred');return false;
  }
  return {play:previous??{id,slug,mode,time:startedAt},previous,batched,now};
}
function wakeCapturedStart(batched,now){
  if(batched)alreadyUsed=true;
  else if(!legacyCooldown.due)delayLegacy(now+minute,0,true);
  pump();
}

export function recordPlayStart(slug,options) {
  const item=identifyStart(slug,options);
  if(!item)return false;
  const {play,previous,batched,now}=item;
  // Porch writes its own V1 fallback when the synchronous handoff fails.
  // Never leave an unacknowledged V2 copy in memory in that case.
  const porchHandoff=batched && slug===PORCH_PIRATE;
  const copied=previous&&retained(play.id,batched)||save(play,batched,!porchHandoff);
  if (porchHandoff && !copied) { ingress.delete(play.id); return false; }
  wakeCapturedStart(batched,now);
  return copied;
}

// Game-side journals may clear their copy only after this promise returns
// true. This acknowledges a local transaction, never a server count.
async function recordPlayStartDurable(slug,options) {
  if(typeof options?.id!=='string'||!Number.isSafeInteger(options?.startedAt))return false;
  const item=identifyStart(slug,options);
  if(!item)return false;
  const {play,batched,now}=item;
  const receipt=backupRow(play,batched);
  const committed=await fallbackTask(async module=>{
    const ok=await module.saveFallback(receipt);
    if(!ok)emit('fallback_identity_conflict');
    return ok;
  });
  // false is an identity conflict. Missing journal access affects every row.
  if(slug==='head_spinner'&&committed==null)throw new Error('Journal unavailable');
  if(committed!==true)return false;
  // Wait for any earlier recovery snapshot, then rescan to include this row.
  // Do not queue an uncommitted receipt in a per-tab in-memory sender.
  if(batched)alreadyUsed=true;
  else if(!legacyCooldown.due)delayLegacy(now+minute,0,true);
  void recoverFallback().then(()=>recoverFallback());
  return true;
}
// Callers must check this capability before relying on requireBatch.
// Older modules may ignore the option and choose the legacy transport.
Object.defineProperties(recordPlayStart,{
  spinnerSince:{value:spinnerSince},
  batchOnlyProtocol:{value:1},
  durable:{value:recordPlayStartDurable},
});
function resumePendingStarts() {
  pump();
  const remaining=ingressRetryAt-Date.now();
  if(remaining>0&&!batchInstance&&!batchBusy&&(alreadyUsed||ingress.size)&&navigator.onLine!==false){
    // An explicit wake during the import backoff may be the only wake we
    // receive. Arm one retry at the deadline without resuming idle polling.
    clearTimeout(batchImportTimer);
    batchImportTimer=setTimeout(()=>{
      if(navigator.onLine!==false)void drainBatch(false);
    },remaining);
  }
  void recoverFallback();
}
if(typeof window!=='undefined'&&officialOrigins.has(window.location.origin)) {
  window.addEventListener('online',resumePendingStarts);
  window.addEventListener('pageshow',event=>{
    if(event.persisted)resumePendingStarts();
    else void recoverFallback();
  });
  window.addEventListener('pagehide',()=>pump(true));
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')resumePendingStarts();
    else pump(document.visibilityState==='hidden');
  });
  pump();void recoverFallback();
}

