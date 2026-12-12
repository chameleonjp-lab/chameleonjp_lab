// Rehearsal only. This module is not imported by the deployed play-start client.
const leaseKey = 'legacy-retry';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const match = (a,b)=>a?.id===b.id && a?.slug===b.slug && a?.mode===b.mode &&
  a?.time===b.time && a?.batch===b.batch;
const acceptable = r=>typeof r?.id==='string'&&uuid.test(r.id)&&typeof r?.slug==='string'&&
  typeof r?.mode==='string'&&Number.isSafeInteger(r.time)&&r.time>=0&&r.batch===false;

// transaction(work) must serialize and commit read/modify/write before resolving.
// Candidates must be a trusted snapshot of the intended IDB-only queue, in age order.
export async function reserveRotationGroup(transaction,{candidates,now,token}) {
  if(!Array.isArray(candidates)||!Number.isSafeInteger(now)||now<0||
      now>Number.MAX_SAFE_INTEGER-60_000||typeof token!=='string'||!token)
    throw new TypeError('invalid reservation');
  return transaction(async store=>{
    const previous=await store.get(leaseKey);
    if(previous?.due>now)return {status:'cooldown',due:previous.due};
    // Revalidate the candidate identities inside the lease transaction. A fresh
    // record after the caller's snapshot cannot be included by an old request.
    const expected=[],seen=new Set();
    for(const row of candidates.slice(0,64).filter(acceptable).sort((a,b)=>a.time-b.time)) {
      if(expected.length===16)break;
      if(row.slug!=='rotation_reversi'||row.time>now||
          (expected.length&&row.mode!==expected[0].mode))continue;
      const id=row.id.toLowerCase();
      if(seen.has(id))continue;
      const stored=await store.get(row.id);
      if(!match(stored,row)||(Number.isSafeInteger(stored.retryNotBefore)&&stored.retryNotBefore>now))continue;
      seen.add(id);
      // Only store the identity fields that are captured and echoed in completion.
      expected.push({id:row.id,slug:row.slug,mode:row.mode,time:row.time,batch:false});
    }
    if(!expected.length||now-expected[0].time<60_000)return {status:'empty'};
    const retryAttempts=previous?.attempts;
    const attempts=Number.isInteger(retryAttempts)&&retryAttempts>=0&&retryAttempts<=8?retryAttempts:0;
    const lease={id:leaseKey,token,startedAt:now,due:now+60_000,expected,attempts};
    await store.put(lease);
    return {status:'reserved',lease,ids:expected.map(x=>x.id)};
  });
}

export async function settleRotationGroup(transaction,{lease,acknowledged,due}){
  if(!Array.isArray(acknowledged)||!Number.isSafeInteger(due)||due<0)
    throw new TypeError('invalid completion');
  return transaction(async store=>{
    const held=await store.get(leaseKey);
    if(!Array.isArray(held?.expected)||held.token!==lease?.token||
       held.startedAt!==lease?.startedAt||held.due!==lease?.due)
      return {status:'stale',deleted:[]};
    const sent=new Set(held.expected.map(x=>x.id.toLowerCase()));
    const ack=new Set();
    for(const id of acknowledged){
      if(typeof id!=='string'||!sent.has(id.toLowerCase())||ack.has(id.toLowerCase()))
        return {status:'invalid',deleted:[]};
      ack.add(id.toLowerCase());
    }
    const deleted=[];
    for(const row of held.expected){
      if(!ack.has(row.id.toLowerCase()))continue;
      const live=await store.get(row.id);
      if(!match(live,row))continue;
      await store.delete(row.id);
      deleted.push(row.id);
    }
    // Keep the cooldown after the lease; an empty verified reply is not an ACK.
    // This data is written in the same transaction as any deletions.
    await store.put({id:leaseKey,due:Math.max(held.due,due),startedAt:held.startedAt,attempts:deleted.length?0:held.attempts});
    return {status:'settled',deleted,unremoved:held.expected.length-deleted.length};
  });
}

// Write the primary copy synchronously inside the same journal transaction
// that checks a pending lease. The caller must wait for commit before using
// the primary route. Like the reservation, this is a rehearsal, not rollout.
export async function promoteUnleasedRotationRow(transaction,{row,now,copyAndVerify}){
  if(!acceptable(row)||row.slug!=='rotation_reversi'||!Number.isSafeInteger(now)||
      now<0||typeof copyAndVerify!=='function')throw new TypeError('invalid promotion');
  return transaction(async store=>{
    const saved=await store.get(row.id);
    if(!match(saved,row))return 'missing';
    const lease=await store.get(leaseKey);
    if(Array.isArray(lease?.expected)&&lease.due>now&&lease.expected.some(item=>item.id.toLowerCase()===row.id.toLowerCase()))
      return 'leased';
    if(copyAndVerify(saved)!==true)return 'retained';
    await store.delete(row.id);
    return 'promoted';
  });
}
