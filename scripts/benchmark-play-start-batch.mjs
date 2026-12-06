import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'

const LEGACY = '/rest/v1/rpc/lab_record_play_start_v1'
const BATCH = '/rest/v1/rpc/lab_record_play_start_batch_v1'
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const epoch = Date.UTC(2026, 11, 6, 14, 54)
const dayFmt = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Tokyo', year:'numeric', month:'2-digit', day:'2-digit'})
const slugSet = new Set(['pilot_a', 'pilot_a_hard', 'pilot_b'])
const uuid = n => '06d80f77-a870-4200-8000-' + n.toString(16).padStart(12, '0')
const size = s => Buffer.byteLength(s, 'utf8')
const jst = epochMs => dayFmt.format(epochMs)
const env = {
  host: 'local.invalid',
  origin: 'https://example.invalid',
  publicKey: 'sb_publishable_' + 'x'.repeat(40),
}
function envelope(path, payload, response, status = 200) {
  const bytes = size(JSON.stringify(payload)), reply = response === undefined ? 0 : size(JSON.stringify(response))
  const to = [
    'POST ' + path + ' HTTP/1.1', 'host: ' + env.host, 'origin: ' + env.origin,
    'content-type: application/json', 'apikey: ' + env.publicKey, 'content-length: ' + bytes, '', '',
  ].join('\r\n')
  const from = [
    `HTTP/1.1 ${status} ${status === 200 ? 'OK' : 'Service Unavailable'}`,
    'content-type: application/json', 'access-control-allow-origin: ' + env.origin,
    'content-length: ' + reply, '', '',
  ].join('\r\n')
  return [bytes, size(to), reply, response === undefined ? 0 : size(from)]
}
function receiver({maxDelta = 10, slugs=slugSet} = {}) {
  const high = new Map(), bus = new Map(), locked = new Map()
  function handle(body, {enabled=true, now=0, busyFor=0} = {}) {
    const {p_producer_id: id, p_game_slug:slug, p_play_day: day, p_total: total} = body
    if (!UUID.test(id ?? '') || !slugs.has(slug) || !/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')
       || !Number.isSafeInteger(total) || total < 1 || total > 1_000_000) return {status:'invalid', accepted_total:null, retry_after_seconds:null}
    if (!enabled) return {status:'disabled', accepted_total:null, retry_after_seconds:30}
    const k = [id, slug, day].join(':')
    const seen = high.get(k) ?? 0
    if (seen >= total) return {status:'accepted', accepted_total:seen, retry_after_seconds:null}
    if ((locked.get(slug) ?? -1) > now) return {status:'retry', accepted_total:null, retry_after_seconds:1}
    const next = Math.min(total, seen + maxDelta)
    locked.set(slug, now + busyFor)
    high.set(k, next)
    bus.set(slug + ':' + day, (bus.get(slug + ':' + day) ?? 0) + next - seen)
    return {status:'accepted', accepted_total:next, retry_after_seconds:next < total ? 1 : null}
  }
  return {handle, totals:bus}
}
const bucketKey = ({p_producer_id, p_game_slug, p_play_day}) => [p_producer_id,p_game_slug,p_play_day].join(':')
const sum = a => Array.from(a.values()).reduce((x,y) => x + y, 0)
const request = (producer, slug, day, p_total) => ({p_producer_id:uuid(producer), p_game_slug:slug,p_play_day:day,p_total})
function collect() {
  const counters = {requests:0,responseBodies:0,requestBodyBytes:0,requestHeaderBytes:0,responseBodyBytes:0,responseHeaderBytes:0}
  return { counters, post(path, body, response, status) {
    const [qb,qh,rb,rh] = envelope(path,body,response,status)
    counters.requests++; if (response !== undefined) counters.responseBodies++
    counters.requestBodyBytes += qb; counters.requestHeaderBytes += qh
    counters.responseBodyBytes += rb; counters.responseHeaderBytes += rh
  }}
}
function steady() {
  const model = receiver(), old = collect(), next = collect()
  const totals = new Map(), expected = new Map(), fixture = []
  // 548 producers × 10 independently dirty one-minute buckets. Exactly 3,504 seven-start
  // buckets and 1,976 six-start buckets; the observed anchors set the fixture, not the result.
  for (let minute=0; minute<10; minute++) for (let producer=0; producer<548; producer++) {
    const slot = minute*548 + producer
    const slug = (producer % 20 < 11) ? 'pilot_a' : (producer % 2 ? 'pilot_a_hard' : 'pilot_b')
    const starts = slot % 137 < 88 ? 7 : 6
    // 88/137 of 5,480 = 3,520; 16 switched buckets for an exact 36,384 starts.
    const count = starts === 7 && slot < 16 ? 6 : starts
    fixture.push({minute,producer,slug,count})
  }
  let ids=0
  const t0=performance.now()
  for (const row of fixture) for (let i=0;i<row.count;i++) {
    const t = epoch + row.minute*60_000 + 1000 + ((row.producer*53+i*1379)%58_000)
    const day = jst(t), agg = row.slug+':'+day
    expected.set(agg, (expected.get(agg) ?? 0)+1)
    old.post(LEGACY,{p_play_id:uuid(10_000+ids++),p_game_slug:row.slug},true)
  }
  const t1=performance.now()
  for (const row of fixture) {
    const day=jst(epoch+row.minute*60_000)
    const b=request(row.producer,row.slug,day,0), key=bucketKey(b)
    b.p_total = (totals.get(key) ?? 0) + row.count
    totals.set(key,b.p_total)
    const ack = model.handle(b)
    assert.equal(ack.accepted_total,b.p_total)
    next.post(BATCH,b,ack)
  }
  const t2=performance.now()
  assert.equal(ids,36_384)
  assert.equal(next.counters.requests,5_480)
  assert.deepEqual(model.totals,expected)
  const combined = o => o.requestBodyBytes+o.requestHeaderBytes+o.responseBodyBytes+o.responseHeaderBytes
  return {
    fixture:{producers:548,minutes:10,modes:[...slugSet],events:ids,dirtyMinuteBuckets:next.counters.requests,jstDayTotals:Object.fromEntries(expected),calibration:'The 36,384 and 5,480 anchors are built into the fixture, not independently estimated from this simulation.'},
    legacy:{...old.counters,combinedBytes:combined(old.counters)},
    batch:{...next.counters,combinedBytes:combined(next.counters)},
    delta:{postReduction:1-next.counters.requests/old.counters.requests,byteReduction:1-combined(next.counters)/combined(old.counters)},
    cpuMilliseconds:{legacyEncodeAndFixture:t1-t0,batchEncodeAndMapReceiver:t2-t1,label:'Observed in-process wall-clock; loops perform different work. Not DB or WAN timing; do not compare as if they were.'},
  }
}

function adversity() {
  const model=receiver(), day='2026-12-07', first=request(333,'pilot_a',day,18)
  const r=(n,opts)=>model.handle({...first,p_total:n},opts)
  assert.equal(r(18).accepted_total,10);assert.equal(r(18).accepted_total,18)
  const deliveryLostAfterCommit=r(22);assert.equal(deliveryLostAfterCommit.accepted_total,22)
  assert.equal(r(22).accepted_total,22); assert.equal(r(20).accepted_total,22)
  assert.equal(model.totals.get('pilot_a:'+day),22)
  // A new play while the snapshot is in-flight cannot be acknowledged by the older reply.
  let stored=22, ack=18; const frozen=stored
  stored++ // e.g. another tab commits local IndexedDB during a network request
  ack=Math.max(ack,r(frozen).accepted_total)
  assert.equal(stored-ack,1)
  assert.equal(r(stored).accepted_total,23)
  assert.equal(r(44,{enabled:false}).status,'disabled')
  assert.equal(model.totals.get('pilot_a:'+day),23)
  assert.equal(r(-1).status,'invalid');assert.equal(r(1e8).status,'invalid')
  assert.equal(model.handle({...first,p_game_slug:'not_on_roster'}).status,'invalid')
  // Delayed old-day delivery after Tokyo midnight goes to the recorded day.
  assert.equal(jst(epoch+5*60_000),'2026-12-06')
  assert.equal(jst(epoch+6*60_000),'2026-12-07')
  assert.equal(model.handle(request(333,'pilot_a','2026-12-06',9)).accepted_total,9)
  assert.equal(sum(model.totals),32)

  // Instantaneous 192-send modeled burst across 3 modes. Learn overload behavior with a
  // simulated 5 ms critical section, disconnection and uncertain acknowledgements.
  const burst=receiver(), count=192, startsPer=6, criticalMs=5, trial=collect()
  const queue=Array.from({length:count},(_,i)=>({i,now:0,attempt:0}))
  let timedOut=0, afterCommitLost=0, contention=0, completed=0, latest=0
  const lostFor=new Set()
  while(queue.length) {
    queue.sort((a,b)=>(a.now-b.now)||(a.i-b.i))
    const e=queue.shift()
    const body=request(1_000+e.i,[...slugSet][e.i%3],day,startsPer)
    assert.ok(e.attempt<20)
    let ack
    if (e.attempt === 0 && e.i%19===0) { // connection drops before any commit
      timedOut++;trial.post(BATCH,body,undefined,503)
    } else {
      ack=burst.handle(body,{now:e.now,busyFor:criticalMs})
      if (ack.status === 'retry') contention++
      if (ack.status === 'accepted' && e.i%31===0 && !lostFor.has(e.i)) {
        afterCommitLost++;lostFor.add(e.i);ack=undefined // server committed, but client lost response
      }
      trial.post(BATCH,body,ack,ack ? 200:503)
    }
    if (ack?.status==='accepted' && ack.accepted_total>=startsPer) {
      completed++;latest=Math.max(latest,e.now)
    } else {
      queue.push({...e,now:e.now+1000*2**Math.min(e.attempt,6)+(e.i*137)%541,attempt:e.attempt+1})
    }
  }
  assert.equal(completed,count);assert.equal(sum(burst.totals),count*startsPer)
  assert.equal(afterCommitLost,7);assert.equal(timedOut,11);assert.ok(contention>0)
  return {
    claims:'In-memory deterministic model only; no HTTP connection or PostgreSQL call.',
    cases:['18→22 (+4), replay 22 (+0), out-of-order 20 (+0)','new start during in-flight snapshot remains pending','disabled and invalid requests leave totals intact','late prior-day count posts to its recorded JST day','lost ACK and lost pre-commit delivery recover without double-counting','busy game returns retry; seeded jittered exponential retry drains all genuine records'],
    configuration:{producers:count,modes:3,totalStarts:count*startsPer,simulatedCriticalSectionMs:criticalMs},
    measured:{...trial.counters,simulatedTransportTimeouts:timedOut,simulatedLostRepliesAfterCommit:afterCommitLost,simulatedRetriableBusy:contention,simulatedDrainMilliseconds:latest,finalCounted:sum(burst.totals)}
  }
}
console.log(JSON.stringify({steady:steady(),adversity:adversity()},null,2))
