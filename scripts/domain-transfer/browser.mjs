// Use in-memory origins only. No external requests or real player data.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import { source, target, records, decode, limit } from './records.mjs';
import { seed } from './fixtures.mjs';

const path = '/chameleonjp_lab/records/';
const files = new Map([
  ['index.html', 'text/html'],
  ['indexed.mjs', 'text/javascript'],
  ['pending.mjs', 'text/javascript'],
  ['records.mjs', 'text/javascript'],
  ['languages.mjs', 'text/javascript'],
  ['page.mjs', 'text/javascript'],
  ['style.css', 'text/css'],
]);
const narrow = { width: 402, height: 700 };
const wide = { width: 874, height: 402 };
const read = (page) => page.evaluate(() => ({ ...localStorage }));
const fill = (page, data) =>
  page.evaluate((rows) => {
    for (const [k, v] of Object.entries(rows)) localStorage.setItem(k, v);
  }, data);
async function fit(page) {
  for (const viewport of [wide, narrow]) {
    await page.setViewportSize(viewport);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator('#action').evaluate((b) => b.getBoundingClientRect().height >= 44));
  }
}

async function verify(engine) {
  const browser = await engine.launch(
    engine === chromium && process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  try {
    const context = await browser.newContext({
      viewport: narrow,
      hasTouch: true,
      locale: 'ja-JP',
      acceptDownloads: true,
      serviceWorkers: 'block',
    });
    const errors = [],
      others = [];
    const lookalike = target + '.example';
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const name = url.pathname.slice(path.length) || 'index.html';
      if (
        request.method() !== 'GET' ||
        ![source, target, lookalike].includes(url.origin) ||
        !url.pathname.startsWith(path) ||
        !files.has(name) ||
        (url.search && !(name === 'index.html' && url.search === '?lang=ja'))
      ) {
        others.push(request.method() + ' ' + url.pathname);
        return route.abort();
      }
      return route.fulfill({
        body: await readFile(new URL(name, import.meta.url)),
        contentType: files.get(name) + ';charset=utf-8',
      });
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(err.message));
    page.setDefaultTimeout(25000);
    await page.goto(lookalike + path);
    assert(await page.locator('#panel').isHidden());
    await page.goto(source + path);
    await fill(page, seed);
    assert(await page.locator('#upload').isHidden());
    await page.locator('#scan').tap();
    const inputs = page.locator('#items input');
    const action = page.locator('#action');
    await inputs.first().waitFor();
    assert.equal(await inputs.count(), records.length);
    assert(await action.isDisabled());
    await fit(page);
    const download = async () => {
      const result = page.waitForEvent('download');
      await action.tap();
      return readFile(await (await result).path());
    };
    const other = await context.newPage();
    await other.goto(source + path);
    const first = records[0].key;
    await inputs.first().check();
    const changed = JSON.parse(seed[first]);
    changed.progress.parts++;
    await fill(other, { [first]: JSON.stringify(changed) });
    await action.tap();
    await page.getByText(/記録が変わりました/).waitFor();
    assert.match(await page.locator('#message').textContent(), /記録が変わりました/);
    assert(await action.isDisabled());
    assert((await page.locator('#items').textContent()).includes('126個'));
    await fill(other, { [first]: seed[first] });
    await page.locator('#scan').tap();
    await inputs.first().check();
    assert.equal(decode((await download()).toString()).length, 1);
    await inputs.evaluateAll((nodes) => nodes.filter((n) => !n.checked).forEach((n) => n.click()));
    const file = await download();
    assert.equal(decode(file.toString()).length, records.length);
    assert(!file.toString().includes('private-'));
    assert.deepEqual(await read(page), seed);
    await page.goto(target + path);
    assert(await page.locator('#scan').isHidden());
    assert.deepEqual(await read(page), {});
    const upload = (buffer) =>
      page.locator('#file').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer });
    for (const bad of [Buffer.from('{"format":"unknown"}'), Buffer.alloc(limit + 1), Buffer.from([0xff])]) {
      await upload(bad);
      await page.getByText(/読み込めません/).waitFor();
      assert(await action.isDisabled());
      assert.deepEqual(await read(page), {});
    }
    await upload(file);
    await inputs.first().waitFor();
    await inputs.first().check();
    await upload(Buffer.from('bad'));
    await page.getByText(/読み込めません/).waitFor();
    assert(await action.isDisabled());
    const existing = { maron_hikou_best_score: '999', unrelated: 'keep' };
    await fill(page, existing);
    await upload(file);
    await inputs.first().waitFor();
    assert.deepEqual(await read(page), existing);
    assert.equal(await page.locator('#items input:disabled').count(), 1);
    await fit(page);
    await inputs.evaluateAll((nodes) => nodes.forEach((n) => n.click()));
    const between = { iroAteBestTime: 'recent' };
    await other.goto(target + path);
    await fill(other, between);
    await other.close();
    await action.tap();
    await page.getByText(/件の復元/).waitFor();
    assert((await page.locator('#message').textContent()).includes(records.length - 2 + '件の復元'));
    const saved = await read(page);
    assert.equal(saved['porch-paint-trap:v1'], '[4,18,2400,7000,17215,580]');
    assert.equal(saved.iroAteBestTime, between.iroAteBestTime);
    assert.equal(saved.maron_hikou_best_score, '999');
    assert.equal(saved.unrelated, 'keep');
    assert.equal(Object.keys(saved).length, records.length + 1);
    assert(!JSON.stringify(saved).includes('private-'));
    await page.reload();
    await upload(file);
    await inputs.first().waitFor();
    assert.equal(await page.locator('#items input:enabled').count(), 0);
    assert(await action.isDisabled());
    assert.deepEqual(await read(page), saved);
    await page.goto(source + path);
    assert.deepEqual(await read(page), seed);
    // Simulate rollback on an empty browser. A file from the wrong site is rejected.
    await page.goto(target + path);
    await page.locator('#switch').tap();
    await page.locator('#scan').tap();
    await page.locator('#all').tap();
    const returning = await download();
    assert.equal(decode(returning.toString(), target).length, records.length - 1);
    await page.goto(source + path);
    await page.evaluate(() => localStorage.removeItem('paripari.best'));
    await page.locator('#switch').tap();
    await upload(file);
    await page.getByText(/読み込めません/).waitFor();
    await upload(returning);
    await inputs.first().waitFor();
    assert.equal(await page.locator('#items input:enabled').count(), 1);
    await page.locator('#all').tap();
    await action.tap();
    assert.deepEqual(await read(page), seed);
    await page.locator('#switch').tap();
    const locales = await page.locator('#lang option').evaluateAll((nodes) => nodes.map((n) => n.value));
    assert.equal(locales.length, 15);
    for (const code of locales) {
      await page.selectOption('#lang', code);
      await page.locator('#scan').click();
      assert.equal(await page.locator('html').getAttribute('lang'), code);
      await inputs.first().waitFor();
      assert.equal(await inputs.count(), records.length);
      await page.locator('#items').getByText(code === 'ja' ? '置き配トラップ' : 'Porch Pirate Trap').waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.selectOption('#lang', 'ja');
    // The read-only check works before the move and never restores anything.
    await page.locator('#check').click();
    await page.locator('#copy').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: file });
    await page.locator('#report').getByText(`✓ ${records.length}`).waitFor();
    assert.deepEqual(await read(page), seed);
    assert(await action.isDisabled());
    const report = page.locator('#report');
    async function compare(buffer, expected) {
      await page.locator('#copy').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer });
      await report.getByText(expected).waitFor({ timeout: 4000 });
      const text = await report.textContent();
      assert(!text.includes('private-'));
      return text;
    }
    // A readable file may be stale, incomplete by choice, or impossible to compare.
    await fill(page, { [first]: JSON.stringify(changed) });
    const outdated = await compare(file, /現在の記録と違います/);
    assert(outdated.includes('カコマレ'));
    assert(!outdated.startsWith('✓'));
    assert.equal((await read(page))[first], JSON.stringify(changed));
    await fill(page, { [first]: seed[first] });
    const packet = JSON.parse(file.toString());
    packet.entries = packet.entries.filter(r => r.id === 'porch-pirate');
    const subset = await compare(Buffer.from(JSON.stringify(packet)), /ファイルに含まれない記録/);
    assert(subset.includes('置き配トラップ'));
    assert(subset.includes('カコマレ'));
    await page.setViewportSize({ width: 320, height: 568 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize(narrow);
    assert(!subset.startsWith('✓'));
    await fill(page, { [first]: 'unreadable' });
    const unknown = await compare(file, /照合できません/);
    assert(!unknown.startsWith('✓'));
    assert.equal((await read(page))[first], 'unreadable');
    await fill(page, { [first]: seed[first] });
    await compare(file, /現在の記録と一致/);
    assert.deepEqual(await read(page), seed);
    assert(await action.isDisabled());
    await page.locator('#copy').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: returning });
    await page.locator('#report').getByText(/読み込めません/).waitFor();
    // Use the two v1 database layouts with synthetic identities that must never leave the browser.
    const seedDb = await page.evaluate(async () => {
      const { addIndexed, lookup } = await import('./indexed.mjs');
      const values = [
        { id: 'chameleon', data: { buildings: 20, rankAverage: 9980 } },
        { id: 'brightness', data: 1 },
        { id: 'time-attack-0', data: 2400 },
        { id: 'time-attack-1', data: 1289 },
      ];
      for (const row of values) if (!(await addIndexed(row)).saved) throw new Error(row.id);
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('kamereoru', 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = reject;
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put({
          '': { ...values[0].data, playId: 'private-play' },
          'private-name': { buildings: 50, rankAverage: 9990 },
        }, 'localBest');
        tx.oncomplete = resolve;
        tx.onabort = reject;
      });
      db.close();
      return (await lookup()).entries;
    });
    assert.equal(seedDb.length, 4);
    await page.locator('#scan').click();
    await inputs.nth(records.length + 3).waitFor();
    await page.locator('#all').click();
    const withDb = await download();
    assert.equal(decode(withDb.toString()).length, records.length + 4);
    assert(!withDb.toString().includes('private-'));
    await page.locator('#check').click();
    const incomplete = await compare(file, /ファイルに含まれない記録/);
    assert(incomplete.includes('カメレオる'));
    const complete = await compare(withDb, /現在の記録と一致/);
    assert(complete.startsWith('✓ ' + (records.length + 4)));
    await download();
    assert.equal(await report.textContent(), '');
    assert.deepEqual(await read(page), seed);
    await page.goto(target + path);
    await upload(withDb);
    await inputs.first().waitFor();
    assert.equal(await page.locator('#items input:enabled').count(), 4);
    await page.locator('#all').click();
    await action.click();
    await page.getByText(/4件の復元/).waitFor();
    assert.deepEqual(await page.evaluate(async () => {
      const { lookup, addIndexed } = await import('./indexed.mjs');
      if ((await addIndexed({ id: 'time-attack-1', data: 123 })).saved) throw new Error('overwrote best');
      return (await lookup()).entries;
    }), seedDb);
    assert.deepEqual(await read(page), saved);
    // A profile without transferable records. An unresolved receipt should
    // still be visible. Open only fixed same-site links, never send anything.
    await page.goto(source + path);
    await page.evaluate(async () => {
      localStorage.clear();
      for (const name of ['kamereoru', 'kamereoru-time-attack']) {
        await new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase(name);
          request.onsuccess = resolve;
          request.onerror = request.onblocked = reject;
        });
      }
      localStorage.setItem('chameleonjp_lab_language', 'en');
    });
    await page.goto(source + path + '?lang=ja');
    assert.equal(await page.locator('html').getAttribute('lang'), 'ja');
    await page.evaluate(() => localStorage.removeItem('chameleonjp_lab_language'));
    await page.locator('#scan').click();
    await page.getByText(/確認できた範囲で/).waitFor();
    assert(await page.locator('#reminder').isHidden());
    const pending = {
      'sandoicchi:play-start-handoff:v1:private-run': 'private-value',
      'johba_score_receipt_v1:private-id': JSON.stringify({ status: 'sent' }),
      'koroshine:score-pending:v1:private-id': JSON.stringify({ state: 'pending', name: 'private-user' }),
    };
    await fill(page, pending);
    const dbRows = [
      [
        'chameleonjp-lab-play-start-batch-v2',
        {
          buckets: [
            { slug: 'uchikaeru', total: 3, ack: 2 },
            { slug: 'kanijan', total: 1, ack: 1 },
          ],
        },
      ],
      [
        'chameleonjp-lab-play-start-fallback-v1',
        {
          receipts: [{ id: 'legacy-retry' }, { id: 'batch-used' }, { slug: 'uchikaeru', id: 'private-id' }],
        },
      ],
      ['tsunawataru-guest-start-v2', { state: { current: { last: 1, ack: 1 } }, receipts: [{ seq: 1 }] }],
      ['mojisu-counted-starts:v2', { meta: { s: { last: 2, ack: 1 } }, entries: [{ seq: 1 }, { seq: 2 }] }],
      [
        'elevator-jump-start-receipts:v2',
        { meta: { s: { last: 2, ack: 2 } }, entries: [{ seq: 1 }, { seq: 2 }] },
      ],
      [
        'otoshidama-start-receipts:v2',
        { meta: { s: { last: 2, ack: 2 }, r: { ack: 1 } }, entries: [{ seq: 1 }, { seq: 2 }] },
      ],
      ['haken-no-santaclaus-start-batch-v1', { ledger: [{ streams: { a: { rows: [] } } }] }],
      ['tomatooku.completed-results.v1', { results: [{ state: 'accepted', token: 'private-key' }] }],
      ['chameleonjp-lab:pre-client-start-backup:v1:binkarabin', { receipts: ['private-key'] }],
      ['unrelated', { seats: ['private-key'] }],
    ];
    const snapshot = async (create) =>
      page.evaluate(
        async ({ dbRows, create }) => {
          const ask = (request) =>
            new Promise((resolve, reject) => {
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            });
          const result = {};
          for (const [name, stores] of dbRows) {
            const request = indexedDB.open(name);
            request.onupgradeneeded = () => {
              if (!create) return request.transaction.abort();
              for (const [key, rows] of Object.entries(stores)) {
                const store = request.result.createObjectStore(key);
                if (Array.isArray(rows)) rows.forEach((r, i) => store.add(r, i + 1));
                else for (const [id, value] of Object.entries(rows)) store.add(value, id);
              }
            };
            const db = await ask(request);
            result[name] = {};
            for (const key of Object.keys(stores)) {
              result[name][key] = await ask(db.transaction(key).objectStore(key).getAll());
            }
            db.close();
          }
          return result;
        },
        { dbRows, create },
      );
    const before = await snapshot(true);
    await page.locator('#scan').click();
    await page.locator('#queues.warning').waitFor();
    assert(await page.locator('#preview').isHidden());
    const flagged = page.locator('#games a');
    assert.deepEqual(await flagged.evaluateAll((nodes) => nodes.map((a) => a.pathname)), [
      '/mojisu_mahou/',
      '/koroshine/',
      '/uchikaeru/',
      '/binkarabin/',
      '/sandoicchi/',
      '/otoshidama_chinchiro/',
    ]);
    assert(
      await flagged.evaluateAll((nodes) =>
        nodes.every((a) => a.origin === location.origin && a.rel.includes('noopener')),
      ),
    );
    assert(!(await page.locator('#summary').textContent()).includes('一部の送信状況'));
    assert(!(await page.locator('body').textContent()).includes('private-'));
    assert.deepEqual(await read(page), pending);
    assert.deepEqual(await snapshot(false), before);
    await fill(page, { 'tsunawataru.v1.bestCm': '124' });
    await page.locator('#again').click();
    await inputs.first().check();
    const late = { 'inubo:v2:guestStart:private': 'private-token' };
    await fill(page, late);
    await action.click();
    await page.getByText(/記録が変わりました/).waitFor();
    assert(await action.isDisabled());
    assert.equal(await flagged.count(), 7);
    await inputs.first().check();
    assert(await page.locator('#reminder').isVisible());
    const safe = await download();
    assert.deepEqual(decode(safe.toString()), [{ id: 'tsuna-distance', data: 124 }]);
    assert(await page.locator('#queues.warning').isVisible());
    assert.deepEqual(await read(page), { ...pending, ...late, 'tsunawataru.v1.bestCm': '124' });
    assert.deepEqual(await snapshot(false), before);
    // Start the missing-API check on a fresh page, independent of download focus and scrolling.
    // Keep the same profile and the real IDB factory for all other operations.
    await page.reload();
    await page.locator('#scan').click();
    await page.locator('#queues.warning').waitFor();
    assert.doesNotMatch(await page.locator('#summary').textContent(), /一部の送信状況/);
    await page.evaluate(() => {
      const factory = window.indexedDB;
      Object.defineProperty(factory, 'databases', { value: undefined, configurable: true });
      Object.defineProperty(window, 'indexedDB', { value: factory, configurable: true });
    });
    assert.equal(await page.evaluate(() => typeof indexedDB.databases), 'undefined');
    await page.locator('#again').click();
    await page.locator('#summary').filter({hasText: /一部の送信状況/}).waitFor();
    assert.deepEqual(await snapshot(false), before);
    assert.deepEqual(others, []);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      'file export, import, existing records, stale preview and both viewports passed',
    );
  } finally {
    await browser.close();
  }
}
for (const engine of [chromium, webkit]) await verify(engine);
