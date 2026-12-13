// Local adapter/receiver test, NOT the game UI or a deployed rollout.
// node scripts/test-medjed-receiver-browser.mjs <game checkout> chromium|webkit
// Game main 38ac887243a92525dd3520211957aea2394d087a; Lab 52f62dc363f32f2e57e28c51e4abbea6d782034c.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { chromium, webkit } from 'playwright';

const [game, engine] = process.argv.slice(2);
assert.ok(game && ['chromium', 'webkit'].includes(engine));
async function pinned(file, sha) {
  const bytes = await readFile(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, String(file));
  return bytes.toString('utf8');
}
const client = await pinned(resolve(game, 'ranking-client.js'), 'ee91ec9364b00e3ddfe0c0231525459f6b0e11949d4ab622071e0c8363c95843');
const legacy = await pinned(resolve(game, 'supabase/medjed-ranking-v1.sql'), 'cfb57d0bfb4851a7e8ccfc296f1902b92defe10cc10ddb73964e054ec1384cb8');
const intake = await pinned(new URL('../docs/chameleonjp-lab/sql/medjed-start-batch-intake-v1.sql', import.meta.url),
  '8b0e9ac58415d7bee39dacec064a45f1e61ae74a2baeabe2a519401a35b2e0ee');
const base = 'https://medjed-receiver.invalid';
const off = client.replace(/https:\/\/[a-z0-9]+\.supabase\.co/g, base)
  .replace(/const apiKey = '[^']+';/, "const apiKey = 'fixture';");
assert.ok(!off.includes('.supabase.co') && !off.includes('sb_publishable_'));
assert.match(off, /const batchDiagnosticsEnabled = false;/);
assert.equal(off.split('const batchEnabled = false;').length, 2);
const staged = off.replace('const batchEnabled = false;', 'const batchEnabled = true;');
const t = Date.parse('2025-12-31T23:59:59+09:00'), due = t + 120000;
const db = new PGlite();
const query = async (s, v = []) => (await db.query(s, v)).rows;
const stats = async () => (await query('select * from public.medjed_stats_v1()'))
  .map(row => [Number(row.total_play_count), Number(row.player_count)]).flat();
const board = async () => query('select display_name,score,wave from public.medjed_board_v1(0,30)');
const batch = 'medjed_start_batch_v1', start = 'medjed_start_v1', finish = 'medjed_finish_v1';
async function receive(rpc, p) {
  let rows;
  if (rpc === batch) {
    rows = await query('select public.medjed_start_batch_v1($1::uuid,$2::bigint,$3::jsonb) as ack',
      [p.p_producer_id, p.p_from, JSON.stringify(p.p_runs)]);
  } else if (rpc === start) {
    rows = await query('select public.medjed_start_v1($1,$2,$3,$4) as ack',
      [p.p_run_id, p.p_player_id, p.p_display_name, p.p_client_version]);
  } else {
    assert.equal(rpc, finish);
    rows = await query('select public.medjed_finish_v1($1,$2,$3,$4,$5) as ack',
      [p.p_run_id, p.p_player_id, p.p_score, p.p_wave, p.p_cleared]);
  }
  return rows[0].ack;
}
let browser;
try {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(legacy);
  await db.exec(intake);
  assert.deepEqual(await query('select accepting,first_day from medjed_ranking_private.batch_policy_v1'),
    [{ accepting:false, first_day:null }]);
  await db.exec("update medjed_ranking_private.batch_policy_v1 set accepting=true,first_day='2025-12-31'; set role anon;");
  assert.deepEqual(await stats(), [0,0]);
  browser = await (engine === 'webkit' ? webkit : chromium).launch();
  const ctx = await browser.newContext({serviceWorkers:'block'});
  const calls = [], errors = [];
  await ctx.routeWebSocket('**/*', ws => { errors.push('unexpected socket'); return ws.close(); });
  await ctx.addInitScript(at => {
    window.clock = at;
    Date.now = () => window.clock;
    // Observe invocation, not delayed arrival at the route. Fix jitter to 1.0.
    Math.random = () => 0.5;
    const send = window.fetch.bind(window);
    window.dispatches = [];
    window.fetch = (url, options) => {
      window.dispatches.push([Date.now(), new URL(url).pathname.split('/').at(-1), options.body]);
      return send(url, options);
    };
    const interval = window.setInterval.bind(window);
    window.setInterval = (fn, ms, ...args) => ms === 5000 ? 0 : interval(fn, ms, ...args);
  }, t);
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    try {
      assert.equal(url.origin, base);
      if (req.method() === 'GET') {
        if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
        assert.ok(['/off','/staged'].includes(url.pathname));
        return route.fulfill({contentType:'text/html', body:'<!doctype html><script>' +
          (url.pathname === '/off' ? off : staged) + '</script>'});
      }
      assert.equal(req.method(), 'POST');
      assert.equal(req.headers().apikey, 'fixture');
      const rpc = url.pathname.split('/').at(-1);
      assert.equal(url.href, base + '/rest/v1/rpc/' + rpc);
      const body = req.postDataJSON();
      const ack = await receive(rpc, body);
      calls.push({rpc, body, ack});
      // SQL commits, but neither the first batch receipt nor the first score receipt reaches the game.
      if (rpc === batch && calls.length === 1) {
        return route.fulfill({status:503, headers:{'Retry-After':'120'}, body:''});
      }
      if (rpc === batch && calls.filter(c => c.rpc === batch).length === 2) {
        // The real SQL receipt is 1; corrupt ONLY the delivered cursor, beyond the sent prefix.
        assert.equal(ack.accepted_through, 1);
        return route.fulfill({json:{...ack, accepted_through:2}});
      }
      if (rpc === finish && calls.filter(c => c.rpc === finish).length === 1) return route.abort();
      return route.fulfill({json:ack});
    } catch (error) { errors.push(String(error)); return route.abort(); }
  });
  const open = async path => {
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e)));
    await p.goto(base + path);
    return p;
  };
  const journal = p => p.evaluate(async () => {
    const read = r => new Promise((ok, fail) => { r.onsuccess=()=>ok(r.result); r.onerror=()=>fail(r.error); });
    const db = await read(indexedDB.open('medjed-start-receipts:v2'));
    try {
      const tx = db.transaction(['meta','entries']);
      return await Promise.all([read(tx.objectStore('meta').get('s')), read(tx.objectStore('entries').getAll())]);
    } finally { db.close(); }
  });
  const saved = p => p.evaluate(() => Object.keys(localStorage)
    .filter(k => /^medjed_ranking_(?:batch_)?pending_v1:/.test(k)).map(k => JSON.parse(localStorage.getItem(k))));
  const flush = (page, at) => page.evaluate(async time => { window.clock=time; await MedjedRanking.flush(); }, at);
  const dispatches = page => page.evaluate(() => window.dispatches);
  const a = await open('/staged');
  const named = await a.evaluate(async () => {
    const r = MedjedRanking.start('メジェド');
    MedjedRanking.finish(r,91,3,false);
    try { await MedjedRanking.send(r); } catch (e) { if (!e.retryable) throw e; }
    return r;
  });
  assert.deepEqual(errors, []);
  assert.equal(named.batch, true);
  assert.deepEqual(await saved(a), [named]);
  const [meta, entries] = await journal(a);
  assert.deepEqual([meta.ack,meta.last,meta.due,meta.failures], [0,1,due,1]);
  assert.deepEqual(entries.map(e=>[e.id,e.day,e.seq]), [[named.id,'2025-12-31',1]]);
  const packet = {p_producer_id:meta.producer,p_from:1,p_runs:[{run_id:named.id,player_id:named.playerId,
    display_name:named.name,client_version:named.clientVersion,play_day:'2025-12-31'}]};
  assert.deepEqual(calls.map(c=>[c.rpc,c.body]), [[batch,packet]]);
  const wire = JSON.stringify(packet);
  assert.deepEqual(await dispatches(a),[[t,batch,wire]]);
  assert.equal(calls[0].ack.accepted_through,1);
  assert.deepEqual(await stats(),[1,0]);
  assert.deepEqual(await board(),[]);
  await a.close();

  // A new OFF play must use V1. Do not move the prior batch-owned receipt into V1.
  const b = await open('/off');
  const guest = await b.evaluate(async now => {
    window.clock=now;
    const run=MedjedRanking.start('');
    await MedjedRanking.send(run);
    return run;
  },t+60000);
  assert.equal(guest.batch,false);
  assert.equal(guest.playerId,named.playerId);
  assert.notEqual(guest.id,named.id);
  await flush(b,due-1);
  assert.deepEqual(calls.map(c=>c.rpc),[batch,start]);
  assert.deepEqual(calls[1].body,{p_run_id:guest.id,p_player_id:guest.playerId,p_display_name:null,p_client_version:guest.clientVersion});
  assert.deepEqual(await stats(),[2,0]);
  assert.deepEqual(await saved(b),[named]);
  assert.deepEqual(await journal(b),[meta,entries]);
  const guestSend = [t+60000,start,JSON.stringify(calls[1].body)];
  assert.deepEqual(await dispatches(b),[guestSend]);
  await flush(b,due);
  assert.deepEqual(errors,[]);
  assert.deepEqual(await dispatches(b),[guestSend,[due,batch,wire]]);
  assert.deepEqual(calls.slice(2),[calls[0]]);
  const [deferred, held] = await journal(b);
  assert.deepEqual(deferred,{...meta,due:due+60000,failures:2});
  assert.deepEqual(held,entries);
  assert.deepEqual(await saved(b),[named]);
  assert.deepEqual(await stats(),[2,0]);
  assert.deepEqual(await board(),[]);
  await b.close();

  const retry = await open('/off');
  const at = deferred.due;
  await flush(retry,at-1);
  assert.deepEqual(await dispatches(retry),[]);
  assert.deepEqual(await journal(retry),[deferred,entries]);
  assert.deepEqual(await saved(retry),[named]);
  assert.equal(calls.length,3);
  await flush(retry,at);
  assert.deepEqual(errors,[]);
  const score = {p_run_id:named.id,p_player_id:named.playerId,p_score:91,p_wave:3,p_cleared:false};
  assert.deepEqual(await dispatches(retry),[[at,batch,wire],[at,finish,JSON.stringify(score)]]);
  assert.deepEqual(calls.slice(3),[calls[0],{rpc:finish,body:score,ack:true}]);
  assert.deepEqual(await saved(retry),[{...named,started:true}]);
  assert.deepEqual(await stats(),[2,1]);
  assert.deepEqual(await board(),[{display_name:named.name,score:91,wave:3}]);
  await retry.close();
  const c = await open('/off');
  await flush(c,at+5000);
  await flush(c,at+120000);
  assert.deepEqual(await dispatches(c),[[at+5000,finish,JSON.stringify(score)]]);
  assert.deepEqual(calls.slice(5),[{rpc:finish,body:score,ack:true}]);
  assert.deepEqual(await saved(c),[]);
  const [final,rows] = await journal(c);
  assert.deepEqual([final.ack,final.last,final.due,final.failures],[1,1,0,0]);
  assert.deepEqual(rows,entries);
  assert.deepEqual(await stats(),[2,1]);
  assert.deepEqual(await board(),[{display_name:named.name,score:91,wave:3}]);
  await ctx.close();
  assert.deepEqual(errors,[]);
  await db.exec('reset role');
  assert.deepEqual(await query('select producer_id,ordinal::int,run_id,payload from medjed_ranking_private.batch_slots_v1'),
    [{producer_id:meta.producer,ordinal:1,run_id:named.id,payload:packet.p_runs[0]}]);
  assert.deepEqual(await query('select run_id,play_day::text from medjed_ranking_private.batch_days_v1'),
    [{run_id:named.id,play_day:'2025-12-31'}]);
  assert.deepEqual(await query('select id,player_id,display_name,score,wave,cleared from medjed_ranking_private.runs order by score nulls last'),
    [{id:named.id,player_id:named.playerId,display_name:named.name,score:91,wave:3,cleared:false},
     {id:guest.id,player_id:guest.playerId,display_name:null,score:null,wave:null,cleared:null}]);
  console.log(engine+': isolated Medjed OFF recovery, two starts, one score, one original JST slot');
} finally { await browser?.close(); await db.close(); }
