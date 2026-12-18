const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const spinnerDb = require('./spinner-db.cjs')

// Two milliseconds before JST midnight. Never change the on-disk rollout gate.
const since = Date.parse('2025-01-01T14:59:59.998Z')
const origin = 'https://chameleonjp.com'
const first = 'abcdecaf-1234-4567-89ab-0123456789ab'
const start = (page,startedAt,id = crypto.randomUUID(),extra = {}) => page.evaluate(
  options => window.record.durable('head_spinner',options), {id,startedAt,requireBatch:true,...extra})

async function openTab(context,site = origin,closed = false) {
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(site + '/fixture')
  await page.evaluate(async closed => {
    window.record = (await import(closed ? '/closed.js' : '/play-start.js')).recordPlayStart
    window.journal = await import('/play-start-backup.mjs')
    window.buckets = () => new Promise((resolve,reject) => {
      const open = indexedDB.open('chameleonjp-lab-play-start-batch-v2')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const query = db.transaction('buckets').objectStore('buckets').getAll()
        query.onsuccess = () => resolve(query.result)
        query.onerror = () => reject(query.error)
        db.close()
      }
    })
  },closed)
  return page
}

async function flush(page,advance = 0) {
  await page.evaluate(ms => {
    window.testNow += ms
    window.connected = true
    window.dispatchEvent(new Event('pagehide'))
  },advance)
}

// Playwright waitForFunction treats an async predicate's Promise as truthy.
async function waitForState(page,check) {
  const deadline = Date.now() + 12000
  while (Date.now() < deadline) {
    if (await page.evaluate(check)) return
    await new Promise(resolve => setTimeout(resolve,40))
  }
  assert.fail('Timed out waiting for IndexedDB: ' + check)
}

async function waitForCommit(page) {
  await waitForState(page,async () => {
    const state = await journal.readFallbackState()
    return state.batchUsed && !state.rows.length
  })
  return page.evaluate(() => buckets())
}

module.exports = async function checkStarts(browser,engine) {
  const source = readFileSync('play-start.js','utf8')
  const gate = 'const spinnerSince = '+Date.parse('2026-12-18T23:25:00+09:00')+';'
  assert.equal(source.split(gate).length,2,'one reviewed production gate')
  const db = await spinnerDb()
  const context = await browser.newContext({serviceWorkers:'block'})
  const posts = []
  try {
    await db.exec("update private.lab_play_batch_modes_v1 set accepting=true where game_slug='head_spinner'")
    await context.addInitScript(time => {
      window.testNow = time
      Date.now = () => window.testNow
      Object.defineProperty(navigator,'onLine',{get:() => !!window.connected})
    },since + 10000)
    await context.route('**/*',async route => {
      const req = route.request()
      const path = new URL(req.url()).pathname
      if (req.method() === 'POST') {
        posts.push({path,body:req.postDataJSON()})
        if (path !== '/rest/v1/rpc/lab_record_play_start_batch_v1') return route.abort()
        const {p_producer_id,p_game_slug,p_play_day,p_total} = req.postDataJSON()
        const result = await db.query('select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as reply',
          [p_producer_id,p_game_slug,p_play_day,p_total])
        // Lose the second response AFTER the receiver has committed.
        if (posts.length === 2) return route.abort()
        return route.fulfill({json:result.rows[0].reply,headers:{'access-control-allow-origin':'*'}})
      }
      if (path === '/fixture') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture</title>'})
      if (path === '/closed.js' || path === '/play-start.js') {
        const body = source.replace(gate, 'const spinnerSince = '+(path === '/closed.js' ? null : since)+';')
        return route.fulfill({contentType:'text/javascript',body})
      }
      if (['/play-start-backup.mjs','/play-start-batch.mjs'].includes(path))
        return route.fulfill({contentType:'text/javascript',path:path.slice(1)})
      return route.abort()
    })

    const closed = await openTab(context,origin,true)
    assert.equal(await closed.evaluate(() => record.spinnerSince),null)
    assert.equal(await start(closed,since),false)
    assert.deepEqual(await closed.evaluate(() => journal.listFallback()),[])
    await closed.close()
    const wrong = await openTab(context,'https://chameleonjp-lab.github.io')
    assert.equal(await start(wrong,since),false)
    await wrong.close()
    const denied = await context.newPage()
    await denied.goto(origin + '/fixture')
    await denied.evaluate(async () => {
      Object.defineProperty(window,'indexedDB',{value:undefined})
      window.record = (await import('/play-start.js')).recordPlayStart
    })
    await assert.rejects(start(denied,since),/Journal unavailable/)
    await denied.close()
    const a = await openTab(context)
    const b = await openTab(context)
    assert.equal(await a.evaluate(() => record.spinnerSince),since)
    for (const extra of [{mode:'other'},{legacyOwned:true},{requireBatch:false},{id:'invalid'},
                         {startedAt:String(since)},{startedAt:since+70001}])
      assert.equal(await start(a,since,undefined,extra),false)
    assert.equal(await start(a,since-1),false)
    assert.deepEqual(await a.evaluate(() => journal.listFallback()),[])
    assert.deepEqual(await Promise.all([start(a,since,first),start(b,since,first)]),[true,true])
    assert.equal(await start(b,since,first.toUpperCase()),true)
    const [duplicate] = await waitForCommit(a)
    assert.equal(duplicate.total,1,'same UUID across tabs and case variants counts once')
    for (let i=0;i<30;i++) assert.equal(await start(i%2 ? a : b,since+1),true)
    const rows = await waitForCommit(a)
    assert.equal(rows.length,1)
    assert.equal(rows[0].day,'2025-01-01')
    assert.equal(rows[0].total,31,'all distinct starts must be retained')
    assert.equal(rows[0].ack,0)
    assert.deepEqual(posts,[])
    console.log(engine,'closed, origin, denied storage, boundary -1/0/+1 ms, duplicate UUID and two tabs PASS')

    await Promise.all([flush(a),flush(b)])
    await waitForState(a,async () => (await buckets())[0].ack === 30)
    assert.equal(posts.length,1)
    const [partial] = await a.evaluate(() => buckets())
    assert.equal(partial.total,31)
    assert.ok(partial.due >= since + 70000)
    await flush(a,90000)
    await waitForState(a,async () => (await buckets())[0].attempts === 2)
    assert.equal((await a.evaluate(() => buckets()))[0].ack,30)
    assert.equal((await db.query('select play_count from private.lab_play_batch_days_v1')).rows[0].play_count,31)
    await a.close()
    await b.close()

    const reopened = await openTab(context)
    await flush(reopened,180000)
    await waitForState(reopened,async () => (await buckets())[0].ack === 31)
    assert.equal(await start(reopened,since,first),true)
    assert.equal(await start(reopened,since+2),true)
    const days = await waitForCommit(reopened)
    assert.deepEqual(days.map(row => [row.day,row.total]),[['2025-01-01',31],['2025-01-02',1]])
    await flush(reopened,90000)
    await waitForState(reopened,async () => (await buckets())[1].ack === 1)
    const request = (p_play_day,p_total) => ({path:'/rest/v1/rpc/lab_record_play_start_batch_v1',
      body:{p_producer_id:rows[0].producer,p_game_slug:'head_spinner',p_play_day,p_total}})
    assert.deepEqual(posts,[request('2025-01-01',31),request('2025-01-01',31),request('2025-01-01',31),request('2025-01-02',1)])
    const totals = await db.query('select play_day::text,play_count from private.lab_play_batch_days_v1 order by play_day')
    assert.deepEqual(totals.rows,[{play_day:'2025-01-01',play_count:31},{play_day:'2025-01-02',play_count:1}])
    console.log(engine,'partial 30/31, lost response, reopen, JST midnight, isolated DB 31 + 1 PASS')
  } finally {
    await context.close()
    await db.close()
  }
}
