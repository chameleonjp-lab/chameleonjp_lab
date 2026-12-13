const DB = 'chameleonjp-lab-play-start-batch-v2';
const ACTIVE = Number.MAX_SAFE_INTEGER;
const MAX_TOTAL = 2147483647;
const MINUTE = 60_000;
const LEASE = 20_000;
const JST = 9 * 60 * MINUTE;
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const gameSlug = /^[a-z0-9][a-z0-9_-]{0,79}$/;

export function tokyoPlayDay(ms) {
  if (!Number.isFinite(ms) || ms < 0 || ms > 253402214399999) throw new RangeError('invalid time');
  return new Date(ms + JST).toISOString().slice(0, 10);
}
export function nextRetryAt(now, attempts, seconds = 0, random = Math.random) {
  const backoff = Math.min(15 * MINUTE, 15_000 * 2 ** Math.min(6, attempts));
  const sample = Math.max(0, Math.min(1, random()));
  const localWait = backoff * (0.75 + sample * 0.5);
  const maxServerWait = 3600_000;
  const serverFloor = Math.min(maxServerWait, Math.max(0, (Number(seconds) || 0) * 1000));
  if (localWait > serverFloor) return now + localWait;
  // A server-imposed floor must not synchronize every waiting browser.
  // Jitter only after that floor and keep the existing one-hour bound.
  const spread = Math.min(5_000, serverFloor / 10, maxServerWait - serverFloor);
  return now + serverFloor + Math.floor(spread * sample);
}
const req = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
function openStore(indexedDB, dbName) {
  if (!indexedDB) return Promise.reject(new Error('Durable play count storage unavailable'));
  const q = indexedDB.open(dbName, 1);
  q.onupgradeneeded = () => {
    const db = q.result;
    db.createObjectStore('meta');
    db.createObjectStore('starts');
    db.createObjectStore('buckets', { keyPath: 'key' }).createIndex('due', 'due');
  };
  return req(q).then(db => {
    db.onversionchange = () => db.close();
    return db;
  });
}
// Never initialize the outbox just to inspect it. Abort only our own
// version-zero upgrade; access errors are not evidence of missing data.
function openExisting(indexedDB, dbName) {
  return new Promise((resolve,reject)=>{
    if (!indexedDB) throw new Error('Durable play count storage unavailable');
    const q=indexedDB.open(dbName);
    let absent=false, blocked=false;
    q.onblocked=()=>{blocked=true;reject(new Error('Play count storage blocked'));};
    q.onupgradeneeded=e=>{
      q.transaction.abort();
      absent=e.oldVersion===0;
    };
    q.onerror=()=>{
      if(absent && q.error?.name==='AbortError') resolve(null);
      else reject(q.error);
    };
    q.onsuccess=()=>{if(blocked) q.result.close(); else resolve(q.result);};
  });
}
function transaction(db, stores, work) {
  const tx = db.transaction(stores, 'readwrite');
  const complete = new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Play count transaction aborted'));
  });
  return Promise.all([Promise.resolve().then(() => work(tx)).catch(error => {
    try { tx.abort(); } catch {}
    throw error;
  }), complete]).then(([value]) => value);
}

// A stable start identity is required from the game. The insertion of that ID and
// the cumulative increment are one transaction, also across tabs/reloads.
export function createIndexedPlayOutbox({ indexedDB, uuid, dbName = DB } = {}) {
  let ready;
  async function db() {
    try { return await (ready ??= openStore(indexedDB, dbName)); }
    catch (error) { ready = undefined; throw error; }
  }
  return {
    async append(slug, playId, current, mode = 'default') {
      if (typeof slug !== 'string' || !gameSlug.test(slug) || typeof mode !== 'string' || !gameSlug.test(mode) || typeof playId !== 'string' || !playId.trim() || playId.length > 160)
        throw new TypeError('Invalid game slug or play identity');
      const day = tokyoPlayDay(current);
      return transaction(await db(), ['meta', 'starts', 'buckets'], async tx => {
        const meta = tx.objectStore('meta'), starts = tx.objectStore('starts'), buckets = tx.objectStore('buckets');
        const identity = playId;
        if (await req(starts.get(identity))) return false;
        const producerKey = JSON.stringify(['producer', slug, mode]);
        let producer = await req(meta.get(producerKey));
        if (!producer) {
          producer = uuid();
          if (!uuidV4.test(producer)) throw new Error('Invalid producer identity');
          await req(meta.add(producer, producerKey));
        }
        const key = JSON.stringify([slug, mode, day]);
        const before = await req(buckets.get(key));
        const row = before ?? {key, slug, mode, day, producer, total:0, ack:0, attempts:0, due:current + MINUTE, leaseUntil:0};
        if (row.total >= MAX_TOTAL) throw new RangeError('Daily play count capacity reached');
        if (row.total === row.ack) row.due = current + MINUTE;
        row.total++;
        // Store an ordinal in the same commit as the increment. Old markers are
        // not assigned an ordinal retroactively; no historical status is inferred.
        const marker=mode==='default' && (slug==='iroate'||slug==='ironarabe')
          ? {version:1, key, slug, mode, producer, day, startedAt:current, ordinal:row.total} : 1;
        await req(starts.add(marker, identity));
        await req(buckets.put(row));
        return true;
      });
    },
    // Query one local bucket only. Never wake the sender, change ownership or
    // infer an individual receipt from a per-day aggregate.
    async inspectDay(slug,day,mode='default') {
      const unknown={status:'untracked'};
      if(typeof slug!=='string'||!gameSlug.test(slug)||typeof mode!=='string'||!gameSlug.test(mode)||
         typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)) return unknown;
      const key=JSON.stringify([slug,mode,day]);
      const cached=ready;
      const handle=await (cached ?? openExisting(indexedDB,dbName));
      let row;
      try {
        if(!handle?.objectStoreNames.contains('buckets')) return unknown;
        const tx=handle.transaction(['buckets'],'readonly');
        row=await req(tx.objectStore('buckets').get(key));
      } finally {
        if(!cached) handle?.close();
      }
      if(!row||row.key!==key||row.slug!==slug||row.mode!==mode||row.day!==day||
         !uuidV4.test(row.producer)||!Number.isSafeInteger(row.total)||row.total<1||row.total>MAX_TOTAL||
         !Number.isSafeInteger(row.ack)||row.ack<0||row.ack>row.total) return unknown;
      const counts={ack:row.ack,total:row.total};
      if(row.ack===row.total) return {status:'confirmed',...counts};
      if(row.terminal==='day_before_rollout') return {status:'held',reason:row.terminal,...counts};
      return {status:row.terminal?'terminal':'pending',...counts};
    },
    async confirmation(slug, playId, startedAt, mode='default') {
      const untracked={status:'untracked'};
      if (mode!=='default' || (slug!=='iroate' && slug!=='ironarabe') ||
          typeof playId!=='string' || !Number.isSafeInteger(startedAt)) return untracked;
      let day;
      try { day=tokyoPlayDay(startedAt); } catch { return untracked; }
      const key=JSON.stringify([slug,mode,day]);
      const tx=(await db()).transaction(['starts','buckets'],'readonly');
      const marker=await req(tx.objectStore('starts').get(playId));
      if(marker?.version!==1 || marker.key!==key || marker.slug!==slug || marker.mode!==mode ||
        marker.day!==day || marker.startedAt!==startedAt || !uuidV4.test(marker.producer) ||
        !Number.isSafeInteger(marker.ordinal) || marker.ordinal<1) return untracked;
      const row=await req(tx.objectStore('buckets').get(key));
      if(!row || row.producer!==marker.producer || row.slug!==slug || row.mode!==mode || row.day!==day ||
        !Number.isSafeInteger(row.ack) || !Number.isSafeInteger(row.total) || marker.ordinal>row.total ||
        row.ack<0 || row.ack>row.total) return untracked;
      // Preserve already-credited prefix even when a subsequent request made
      // the tail terminal. The UI should never convert a pending/retry to a success.
      if(row.ack>=marker.ordinal) return {status:'confirmed'};
      return row.terminal ? {status:'terminal'} : {status:'pending'};
    },
    async claim(now, owner, flushEarly) {
      return transaction(await db(), ['buckets','meta'], async tx => {
        const store = tx.objectStore('buckets'), meta = tx.objectStore('meta');
        const rows = await req(store.index('due').getAll(IDBKeyRange.upperBound(flushEarly ? ACTIVE - 1 : now)));
        const pacing = new Map();
        for (const row of rows) {
          if (row.total <= row.ack || row.terminal || row.leaseUntil > now ||
              (row.due > now && !(flushEarly && !row.attempts))) continue;
          const key = JSON.stringify(['pacing', row.slug, row.mode]);
          if (!pacing.has(key)) pacing.set(key, await req(meta.get(key)));
          const meter = pacing.get(key);
          if (meter?.due > now || meter?.leaseUntil > now) continue;
          row.leaseOwner = owner;
          row.leaseUntil = now + LEASE;
          await req(store.put(row));
          await req(meta.put({due:meter?.due??0,leaseOwner:owner,leaseUntil:row.leaseUntil,bucket:row.key},key));
          return row;
        }
        return null;
      });
    },
    async settle(sent, current, outcome, random) {
      return transaction(await db(), ['buckets','meta'], async tx => {
        const store = tx.objectStore('buckets'), meta = tx.objectStore('meta');
        const row = await req(store.get(sent.key));
        if (!row || !sent.leaseOwner || row.leaseOwner !== sent.leaseOwner ||
            row.producer!==sent.producer || row.slug!==sent.slug || row.mode!==sent.mode || row.day!==sent.day ||
            !Number.isSafeInteger(sent.total) || sent.total<1 || sent.total>row.total) return;
        const key = JSON.stringify(['pacing', row.slug, row.mode]);
        const meter = await req(meta.get(key));
        if (!meter || meter.leaseOwner!==sent.leaseOwner || meter.bucket!==sent.key) return;
        delete row.leaseOwner;
        row.leaseUntil = 0;
        if (outcome.status === 'accepted' && outcome.acceptedTotal >= row.ack
            && Number.isSafeInteger(outcome.acceptedTotal) && outcome.acceptedTotal <= row.total) {
          // A response can report a previously accepted higher watermark after
          // a lease expiry. Do not attribute the unseen tail to this request.
          const previousAck = row.ack;
          row.ack = Math.min(sent.total, outcome.acceptedTotal);
          const complete = row.ack === row.total;
          const partial = row.ack < sent.total;
          // A partial response that advances the watermark is not another stall.
          // Keep the server's retry floor and the per-mode pacing window.
          row.attempts = partial ? (row.ack > previousAck ? 1 : row.attempts + 1) : 0;
          row.due = complete ? ACTIVE : partial
            ? nextRetryAt(current, row.attempts, outcome.retryAfterSeconds, random) : current + MINUTE;
        } else if (outcome.status === 'invalid') {
          // Keep the terminal row intact for diagnosis; never retry or silently delete it.
          row.terminal = outcome.reason;
          row.due = ACTIVE;
        } else {
          row.attempts++;
          row.due = nextRetryAt(current, row.attempts, outcome.retryAfterSeconds, random);
        }
        await req(store.put(row));
        // The next day uses a different bucket but the same game/mode sender.
        // Keep first-close sending, not repeated close sends after a response.
        const retryAt = row.terminal || row.due===ACTIVE ? 0 : row.due;
        await req(meta.put({due:Math.max(meter.due,current+MINUTE,retryAt)},key));
        if(row.terminal==='day_before_rollout') return 'day_before_rollout';
      });
    },
  };
}

export async function sendCumulativePlay({fetch, endpoint, publishableKey}, row) {
  // Some Safari/WebView versions support aborting fetch but lack the static timeout helper.
  const nativeSignal = globalThis.AbortSignal?.timeout?.(8000);
  const controller = !nativeSignal && typeof AbortController === 'function' ? new AbortController() : null;
  const deadline = controller ? setTimeout(() => controller.abort(), 8000) : undefined;
  try {
    const response = await fetch(endpoint, {
      method:'POST', credentials:'omit', redirect:'error', keepalive:true,
      headers:{apikey:publishableKey,'content-type':'application/json'},
      signal:nativeSignal ?? controller?.signal,
      body:JSON.stringify({
        p_producer_id:row.producer, p_game_slug:row.slug, p_play_day:row.day, p_total:row.total,
      }),
    });
    if (!response.ok) {
      const header = response.headers?.get('retry-after');
      const retrySeconds = /^\d+$/.test(header ?? '') ? Number(header)
        : header ? Math.max(0, (Date.parse(header) - Date.now()) / 1000) : 0;
      // Gateway or authentication errors may be transient during staged deployment.
      // Only a recognized JSON result from a successful RPC can stop a journal entry.
      return {status:'retry', retryAfterSeconds:[429,503].includes(response.status) ? retrySeconds : 0};
    }
    const data = await response.json();
    const retryAfterSeconds = Number.isSafeInteger(data?.retry_after_seconds) ? data.retry_after_seconds : 0;
    if (data?.status === 'accepted' && Number.isSafeInteger(data.accepted_total)
        && data.accepted_total >= 0 && data.accepted_total <= MAX_TOTAL)
      return {status:'accepted', acceptedTotal:data.accepted_total, retryAfterSeconds};
    if (data?.status === 'invalid' && ['invalid_input','day_before_rollout'].includes(data.reason))
      return {status:'invalid', reason:data.reason};
    // Older servers used the same code for dates just ahead and before cutover.
    // Retain the entry without guessing which reason the old server intended.
    if (data?.status === 'invalid' && data.reason === 'day_outside_rollout')
      return {status:'retry', retryAfterSeconds:Math.max(300,retryAfterSeconds)};
    return {status:'retry', retryAfterSeconds:data?.status === 'disabled' ? Math.max(300,retryAfterSeconds) : retryAfterSeconds};
  } finally {
    if (deadline !== undefined) clearTimeout(deadline);
  }
}

export function createPlayBatchSender({store, send, now = Date.now, uuid, random = Math.random,
                                        online = () => true, report = () => {}}) {
  let run, closePending = false, closeInFlight = false;
  async function drain(flushEarly) {
    const owner = uuid();
    for (let i=0; i < (flushEarly ? 1 : 4); i++) {
      const row = await store.claim(now(), owner, flushEarly);
      if (!row) break;
      let result;
      try { result = await send(row); }
      catch { result = {status:'retry'}; }
      // Only the owner of a committed hold emits the existing warning event.
      if(await store.settle(row, now(), result, random)==='day_before_rollout')
        report({code:'day_before_rollout'});
      // If the document is closing, don't spend time on more regular buckets.
      if (closePending) break;
    }
  }
  function flush(flushEarly = false) {
    if (!online()) return run;
    if (run) {
      if (flushEarly && !closeInFlight) closePending = true;
      return run;
    }
    closeInFlight = flushEarly;
    run = (async () => {
      try {
        try { await drain(flushEarly); }
        catch (error) { report({code:'outbox_flush_failed', error}); }
        if (closePending && online()) {
          closePending = false;
          closeInFlight = true;
          await drain(true);
        }
      } catch (error) {
        report({code:'outbox_flush_failed', error});
      } finally {
        closePending = closeInFlight = false;
        run = undefined;
      }
    })();
    return run;
  }
  return {
    async record(slug, playId, startedAt = now(), mode = 'default') {
      try { return await store.append(slug, playId, startedAt, mode); }
      catch(error) { report({code:'outbox_write_failed', error}); throw error; }
    },
    flush,
  };
}

export function startPlayBatchInBrowser({window, endpoint, publishableKey, report}) {
  const uuid = () => window.crypto.randomUUID();
  const store = createIndexedPlayOutbox({indexedDB:window.indexedDB, uuid});
  const batch = createPlayBatchSender({
    store, uuid, online:() => window.navigator.onLine, report,
    send:row => sendCumulativePlay({fetch:window.fetch.bind(window),endpoint,publishableKey},row),
  });
  const pump = window.setInterval(() => void batch.flush(), 3_000);
  const onOpen = () => void batch.flush();
  const onClose = () => void batch.flush(true);
  const onVisibility = () => window.document.visibilityState === 'hidden' ? onClose() : onOpen();
  window.addEventListener('online', onOpen);
  window.addEventListener('pagehide', onClose);
  window.document.addEventListener('visibilitychange', onVisibility);
  onOpen();
  return {
    record:batch.record, flush:batch.flush, confirmation:store.confirmation, inspectDay:store.inspectDay,
    disconnect() {
      window.clearInterval(pump);
      window.removeEventListener('online', onOpen);
      window.removeEventListener('pagehide', onClose);
      window.document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

