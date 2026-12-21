import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const base = new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const homeUrl = 'https://chameleonjp.com/';
const dist = new URL('../dist/', import.meta.url);
const { games } = JSON.parse(await readFile(new URL('../catalog/games.json', import.meta.url), 'utf8'));
const liveRows = games.filter(game => ['iroate', 'liquid_reversi'].includes(game.game_slug));
const mediaTypes = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', mp3: 'audio/mpeg' };

async function verifyAdContent(browser, serve, scenario) {
  const phone = scenario !== 'empty';
  const page = await browser.newPage({
    viewport: phone ? { width: 402, height: 874 } : { width: 1280, height: 800 },
    isMobile: phone, hasTouch: phone
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let requests = 0;
  await page.clock.install();
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/rest/v1/games') return route.fulfill({ status: 503 });
    if (url.href === 'https://fixture.invalid/external') {
      return route.fulfill({contentType: 'text/html', body: '<div id="external">Ad</div>'});
    }
    if (url.hostname !== 'adm.shinobi.jp') return serve(route);
    requests++;
    if (scenario === 'external') {
      return route.fulfill({contentType: 'application/javascript',
        body: `document.write('<iframe width="320" height="100" src="https://fixture.invalid/external"></iframe>')`});
    }
    // A successful response may be empty, or leave only nested frames and beacons.
    const body = scenario === 'empty' ? '' : `
      const child = document.createElement('iframe');
      child.width = 320; child.height = 100;
      document.body.append(child);
      const doc = child.contentDocument;
      doc.body.innerHTML = '<iframe width="320" height="100" style="border:0"></iframe>';
      const target = doc.querySelector('iframe').contentDocument;
      target.body.innerHTML = '<img width="1" height="1" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=">';
      if (${scenario === 'pending'}) setTimeout(() => {
        target.open();
        target.write('<body>');
        setTimeout(() => target.close(), 6000);
      }, 6000);
      if (${scenario === 'late'}) setTimeout(() => {
        target.body.innerHTML = '<div id="late" style="width:320px;height:100px;background:teal">Ad</div>';
      }, 6000);`;
    return route.fulfill({contentType: 'application/javascript', body});
  });
  await page.goto(base.href);
  const slot = page.locator('#supporterAd');
  await slot.scrollIntoViewIfNeeded();
  const outer = slot.locator('iframe').contentFrame();
  await outer.frameLocator('iframe').locator('body').waitFor({state:'attached'});
  await outer.locator('body').evaluate(async () => {
    if (document.readyState !== 'complete') await new Promise(resolve => window.addEventListener('load', resolve, {once:true}));
  });
  await page.clock.fastForward(7000);
  assert.ok(await slot.isVisible());
  await page.clock.fastForward(5000);
  if (scenario === 'pending') {
    assert.ok(await slot.isVisible());
    await page.clock.fastForward(3000);
    await outer.frameLocator('iframe').frameLocator('iframe').frameLocator('iframe').locator('body').evaluate(async () => {
      if (document.readyState !== 'complete') await new Promise(resolve => window.addEventListener('load', resolve, {once:true}));
    });
    await page.clock.fastForward(11000);
  }
  if (scenario === 'external') {
    const ad = outer.frameLocator('iframe').frameLocator('iframe').locator('#external');
    await ad.waitFor({ timeout: 3000 });
  } else if (scenario === 'late') {
    const ad = outer.frameLocator('iframe').frameLocator('iframe').frameLocator('iframe').locator('#late');
    await ad.waitFor({ timeout: 3000 });
  } else {
    await slot.waitFor({state:'detached', timeout:3000});
    await page.setViewportSize({width:874,height:402});
  }
  assert.equal(await page.locator('#supporterList a:visible').count(), 3);
  assert.equal(requests, 1);
  assert.deepEqual(errors, []);
  await page.close();
}

async function verifySponsor(browser, serve, phone) {
  const [width, height, tag] = phone
    ? [320, 100, '2478af3c29f73284c44952d795f0af96']
    : [728, 90, 'f0a4153772da8b08fd8afc796356afd5'];
  const page = await browser.newPage({
    viewport: phone ? { width: 402, height: 874 } : { width: 1280, height: 800 },
    isMobile: phone, hasTouch: phone
  });
  const requests = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === homeUrl) return route.fulfill({ contentType: 'text/html', body: '<title>Chameleon JP</title>' });
    if (url.pathname === '/rest/v1/games') return route.fulfill({ status: 503 });
    if (url.href === 'https://fixture.invalid/creative.js') {
      return route.fulfill({ contentType: 'application/javascript',
        body: `document.write('<img id="test-banner" src="https://fixture.invalid/banner.svg" alt="Test">')` });
    }
    if (url.href === 'https://fixture.invalid/banner.svg') {
      return route.fulfill({contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="teal"/></svg>`});
    }
    if (url.hostname !== 'adm.shinobi.jp') return serve(route);
    requests.push(url.href);
    // Reproduce the synchronous tag, its blank child and protocol-relative creative.
    return route.fulfill({ contentType: 'application/javascript', body: `
      const child = document.createElement('iframe');
      child.width = ${width};
      child.height = ${height};
      document.body.append(child);
      const doc = child.contentWindow.document;
      doc.open();
      doc.write('<style>body{margin:0}</style><body><script src="//fixture.invalid/creative.js"></script>');
      doc.close();
    ` });
  });
  await page.goto(base.href + '?lang=en');
  const slot = page.locator('#supporterList > #supporterAd:first-child');
  const frame = slot.locator('iframe');
  assert.deepEqual(requests, []);
  assert.equal(await frame.count(), 0);
  await slot.scrollIntoViewIfNeeded();
  const tagFrame = frame.contentFrame().frameLocator('iframe');
  const banner = tagFrame.frameLocator('iframe').locator('#test-banner');
  await banner.waitFor({ timeout: 5000 });
  assert.deepEqual(await banner.evaluate(async img => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }), [width, height]);
  assert.ok(await frame.evaluate(el => el.src.startsWith('data:text/html') && !el.hasAttribute('srcdoc')));
  assert.ok(await tagFrame.locator('body').evaluate(() => {
    const blocked = read => {
      try { read(); return false; } catch (error) { return error.name === 'SecurityError'; }
    };
    return self.origin === 'null' && blocked(() => top.document) && blocked(() => localStorage.length);
  }), 'the ad must not be able to read the page or player storage');
  await slot.locator('iframe[title="Advertisement"]').waitFor({ timeout: 3000 });
  const home = page.locator('#supporterList').getByRole('link', { name: 'Chameleon JP Home', exact: true });
  assert.equal(await home.count(), 1);
  assert.equal(await home.getAttribute('href'), homeUrl);
  for (const [w, h] of (phone ? [[402,874], [320,568], [390,844], [430,932], [874,402]] : [[1280,800], [728,600]])) {
    await page.setViewportSize({ width: w, height: h });
    await frame.scrollIntoViewIfNeeded();
    const box = await frame.boundingBox();
    assert.deepEqual([box.width, box.height], [width, height]);
    // WebKit can round a fractional grid track to 1/64 of a CSS pixel.
    assert.ok(Math.abs(box.x - (w - width) / 2) < 0.5);
    const inner = await banner.boundingBox();
    assert.deepEqual([inner.width, inner.height], [width, height]);
    assert.ok(Math.abs(box.x - inner.x) < 0.5 && Math.abs(box.y - inner.y) < 0.5);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    for (const id of ['diagnosis-banner-card', 'supporter-static-aruku']) {
      assert.ok((await page.locator('#' + id).boundingBox()).y >= box.y + height + 20);
    }
    const lastCard = await page.locator('#supporter-static-aruku').boundingBox();
    const link = await home.boundingBox();
    assert.ok(link.y >= lastCard.y + lastCard.height && link.height >= 44);
    assert.ok(link.x >= 0 && link.x + link.width <= w);
  }
  await page.setViewportSize({ width: width - 1, height: 568 });
  await frame.waitFor({ state: 'hidden', timeout: 3000 });
  await page.setViewportSize({ width, height: 568 });
  await banner.waitFor({ timeout: 3000 });
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, ['https://adm.shinobi.jp/s/' + tag]);
  if (phone) await home.tap();
  else await home.click();
  await page.waitForURL(homeUrl, { timeout: 3000 });
  await page.close();
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const mobile = { viewport: { width: 402, height: 700 }, hasTouch: true };
    const page = await browser.newPage(mobile);
    const sdk = Promise.withResolvers();
    let catalog = Promise.withResolvers();
    let catalogRequested = Promise.withResolvers();
    let monthlyRequests = 0;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const serve = async (route, blockCatalogScript = false) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'cdn.jsdelivr.net') {
        await sdk.promise;
        return route.abort();
      }
      if (url.pathname === '/rest/v1/games') {
        catalogRequested.resolve();
        const rows = await catalog.promise;
        return route.fulfill(rows ? { json: rows } : { status: 503 });
      }
      if (url.pathname.endsWith('/rpc/lab_monthly_game_plays_v1')) {
        monthlyRequests++;
        return route.fulfill({ json: [{ game_slug: 'iroate', play_count: 10 }, { game_slug: 'liquid_reversi', play_count: 20 }] });
      }
      if (url.hostname.endsWith('.supabase.co')) return route.fulfill({ status: 503 });
      if (!url.href.startsWith(base.href)) return route.abort();
      const file = url.pathname.slice(base.pathname.length) || 'index.html';
      if (blockCatalogScript && file === 'lab-catalog.js') return route.abort();
      return route.fulfill({ body: await readFile(new URL(file, dist)), contentType: mediaTypes[file.split('.').at(-1)] || 'image/jpeg' });
    };
    await page.route('**/*', route => serve(route));

    const reloadWithPendingCatalog = async () => {
      catalog = Promise.withResolvers();
      catalogRequested = Promise.withResolvers();
      await page.reload();
      await catalogRequested.promise;
    };
    const settleCatalog = async rows => {
      const response = page.waitForResponse(res => res.url().includes('/rest/v1/games?'));
      catalog.resolve(rows);
      await response;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };

    await page.goto(base.href + '#directoryTitle', { waitUntil: 'commit' });
    const cards = page.locator('#gameList > article:visible');
    const slugs = () => cards.evaluateAll(elements => elements.map(card => card.dataset.slug));
    await cards.first().waitFor({ timeout: 3000 });
    const initial = await slugs();
    assert.ok(initial.length > liveRows.length);
    assert.ok(!initial.includes('head_spinner'), 'the held game is not exposed by the static fallback');
    assert.equal(initial[0], 'rotation_reversi', 'unranked feature appears in newest order');
    assert.equal(await page.locator('#game-rotation_reversi img.live-cover').getAttribute('src'),
      'https://chameleonjp-lab.github.io/rotation_reversi/assets/images/rotation-reversi-share-v1.jpg');
    const banner = page.locator('#diagnosisBannerImage');
    await banner.scrollIntoViewIfNeeded();
    assert.ok(await banner.evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }));

    sdk.resolve();
    await catalogRequested.promise;
    const search = page.getByRole('searchbox');
    await search.fill('iroate');
    assert.deepEqual(await slugs(), ['iroate']);
    const opener = page.locator('[data-accordion="iroate"]');
    await opener.tap();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await settleCatalog(liveRows);
    assert.ok(await dialog.isVisible(), 'a catalog response must not close a game introduction');
    await dialog.locator('.dialog-close').tap();
    await page.waitForFunction(() => [...document.querySelectorAll('#gameList > article')].map(card => card.dataset.slug).join(',') === 'rotation_reversi,liquid_reversi,iroate');
    assert.deepEqual(await slugs(), ['iroate']);
    assert.equal(await search.inputValue(), 'iroate');
    assert.ok(await opener.evaluate(button => button === document.activeElement));
    await page.locator('#clearFilters').tap();
    assert.deepEqual(await slugs(), ['rotation_reversi', 'liquid_reversi', 'iroate']);
    await page.locator('[data-accordion="rotation_reversi"]').tap();
    const rotationDialog = page.locator('#dialog-rotation_reversi');
    assert.equal(await rotationDialog.locator('#plays-rotation_reversi').textContent(), '65,000回');
    assert.equal(await rotationDialog.locator('[id^="detail-"]').count(), 0);
    assert.ok(await rotationDialog.locator('a[href="https://chameleonjp-lab.github.io/rotation_reversi/"]').count());
    await rotationDialog.locator('.dialog-close').tap();

    for (const [width, height] of [[320, 640], [402, 700], [874, 402]]) {
      await page.setViewportSize({ width, height });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 402, height: 700 });

    await reloadWithPendingCatalog();
    await settleCatalog(null);
    assert.deepEqual(await slugs(), initial);
    await page.locator('#summaryRetry').waitFor();

    await reloadWithPendingCatalog();
    const popular = page.locator('#popularGames');
    await popular.tap();
    await page.locator('#monthly-iroate').waitFor();
    await settleCatalog(liveRows.filter(row => row.game_slug === 'iroate'));
    await page.waitForFunction(() => [...document.querySelectorAll('#gameList > article')].map(card => card.dataset.slug).sort().join(',') === 'iroate,rotation_reversi');
    assert.deepEqual(await slugs(), ['iroate']);
    assert.equal(await page.locator('#monthly-iroate b').textContent(), '1位');
    assert.equal(await popular.getAttribute('aria-pressed'), 'true');
    assert.equal(monthlyRequests, 1);

    const brokenPage = await browser.newPage(mobile);
    brokenPage.on('pageerror', error => errors.push(error.message));
    await brokenPage.route('**/*', route => serve(route, true));
    const blocked = brokenPage.waitForRequest('https://adm.shinobi.jp/s/*', { timeout: 8000 });
    await brokenPage.goto(base.href + '#directoryTitle');
    await brokenPage.locator('#diagnosisBannerImage').scrollIntoViewIfNeeded();
    await blocked;
    await brokenPage.locator('#supporterAd').waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await brokenPage.locator('#supporterList > article a:visible').count(), 2);
    const home = brokenPage.locator('#supporterList').getByRole('link', { name: 'カメレオンJPのホームへ' });
    assert.ok(await home.isVisible());
    assert.equal(await home.getAttribute('href'), homeUrl);
    const fallback = brokenPage.locator('#directoryFallback');
    await fallback.waitFor();
    assert.equal(await fallback.getAttribute('href'), 'games.html');
    assert.equal(await brokenPage.getByRole('searchbox').isVisible(), false);
    await brokenPage.locator('#summaryRetry').waitFor();
    await fallback.tap();
    await brokenPage.waitForURL(base.href + 'games.html');
    assert.deepEqual(errors, []);
    await verifySponsor(browser, serve, true);
    await verifySponsor(browser, serve, false);
    await Promise.all(['empty', 'beacon', 'late', 'pending', 'external'].map(scenario => verifyAdContent(browser, serve, scenario)));
    console.log(engine.name(), 'verified empty responses, nested empty frames, delayed and cross-origin sponsorship');
    console.log(engine.name(), 'verified isolated 320×100 and 728×90 sponsor banners');
    console.log(engine.name(), 'verified directory startup, delayed and failed catalog, open dialog, filtering, monthly rankings, and static fallback');
  } finally {
    await browser.close();
  }
}
