import assert from 'node:assert/strict';
import { publishedOrigin, otherOrigin } from './expected-public-origin.mjs';
import { chromium, webkit } from 'playwright';

const base = new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const dist = new URL('../dist/', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp' };
async function verifyDirectoryOrigin(browser, site) {
  const root = site + '/chameleonjp_lab/';
  const page = await browser.newPage({viewport:{width:402,height:700},locale:'ja-JP',serviceWorkers:'block'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {value: async data => { window.shareText = data.text; }});
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(root)) {
      const file = url.pathname.slice(base.pathname.length) || 'index.html';
      if (/^(index\.html|games\.html|lab-[\w-]+\.js|play-start-retain\.js|i18n\/[\w-]+\.js)$/.test(file)) {
        return route.fulfill({ path: new URL(file, dist).pathname, contentType: types[file.split('.').at(-1)] + ';charset=utf-8' });
      }
    }
    if (route.request().resourceType() === 'image') {
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'});
    }
    return route.abort();
  });
  try {
    await page.goto(root);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), publishedOrigin + base.pathname);
    await page.locator('#game-rotation_reversi').waitFor({state:'attached'});
    const list = await page.locator('#gameList article').evaluateAll(cards => cards.map(card => [
      card.dataset.slug, card.querySelector('.actions > a').href, card.dataset.area,
      card.querySelector('img.live-cover')?.src || ''
    ]));
    assert.ok(list.length > 1);
    for (const [slug, play, , cover] of list) {
      if (slug === 'inu_to_amayadori') {
        assert.equal(play,'https://chameleonjp.com/inu_to_amayadori/');
        assert.equal(cover,play+'art/share.jpg');
        continue;
      }
      if (slug === 'head_spinner') {
        assert.equal(play,'https://chameleonjp.com/head_spinner/');
        assert.equal(cover,play+'assets/head-spinner-share.jpg');
        continue;
      }
      assert.equal(new URL(play).origin, site, slug + ' play ' + play);
      if (cover) assert.equal(new URL(cover).origin, site, slug + ' poster ' + cover);
    }
    const game = page.locator('#game-liquid_reversi');
    await game.locator('[data-accordion]').evaluate(button => button.click());
    const cover = game.locator('a.game-thumbnail img');
    await cover.waitFor({state:'attached'});
    assert.equal(await cover.evaluate(image => image.src), site + '/liquid_reversi/assets/liquid-reversi-share.jpg?v=2');
    assert.equal(await cover.evaluate(image => image.parentElement.href), site + '/liquid_reversi/');
    await game.locator('[data-share]').evaluate(button => button.click());
    const shared = await page.evaluate(() => window.shareText);
    assert.ok(shared.endsWith(publishedOrigin + '/liquid_reversi/'), 'share must use the configured publication origin');
    assert.ok(!shared.includes(otherOrigin + '/'));
    await page.goto(root + 'games.html');
    const entries = await page.locator('h3 a[itemprop="url"], .guide-cover, .ranking-link').evaluateAll(
      nodes => nodes.map(node => [node.closest('h3')?.id, node.href || node.src]));
    const direct = 'https://chameleonjp.com/porch_pirate/';
    const porch = entries.filter(([id]) => id === 'title-porch_pirate');
    if (porch.length) {
      assert.deepEqual(porch.map(([,url]) => url), [direct, direct + 'assets/art/share-frame.jpg?v=2']);
    }
    const links = entries.map(([id,link]) => {
      if (id === 'title-head_spinner' || id === 'title-inu_to_amayadori') { assert.equal(new URL(link).origin, 'https://chameleonjp.com'); return new URL(link).pathname; }
      if (id !== 'title-porch_pirate') assert.equal(new URL(link).origin, site, link);
      return id === 'title-porch_pirate' ? new URL(link).pathname : link;
    });
    assert.ok(links.length > list.length);
    assert.deepEqual(errors, []);
    return [list.map(row=>['head_spinner','inu_to_amayadori'].includes(row[0]) ? row.map(value=>value.replace('https://chameleonjp.com/', '/')) : row),links].map(rows => JSON.stringify(rows).replaceAll(site + '/', '/'));
  } finally {
    await page.close();
  }
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium && process.env.CHROMIUM_PATH
    ? {executablePath:process.env.CHROMIUM_PATH} : {});
  try {
    const published = await verifyDirectoryOrigin(browser, base.origin);
    assert.deepEqual(await verifyDirectoryOrigin(browser, 'https://chameleonjp.com'), published,
      'home and static directory keep every game, cover, area and ranking path');
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({ javaScriptEnabled, viewport: { width: 402, height: 700 }, hasTouch: true });
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.href.startsWith(base.href)) return route.abort();
        const file = url.pathname.slice(base.pathname.length) || 'index.html';
        return route.fulfill({ path: new URL(file, dist).pathname, contentType: types[file.split('.').pop()] || 'image/jpeg' });
      });
      await page.goto(base.href);
      await Promise.all([page.waitForURL(base.href + 'games.html'), page.locator('footer a[href="games.html"]').tap()]);
      const titles = page.locator('h3 a[itemprop="url"]');
      await page.getByRole('heading', { level: 1, name: 'ゲームの作品一覧' }).waitFor();
      const count = await titles.count();
      const entries = page.locator('li[itemtype="https://schema.org/VideoGame"]');
      const countOnlyGame = page.locator('#title-kubitori_hyakushou, #title-inu_to_amayadori, #title-head_spinner, #title-liquid_reversi, #title-rotation_reversi, #title-porch_pirate');
      assert.equal(await entries.filter({ has: countOnlyGame }).locator('.ranking-link').count(), 0);
      assert.equal(await entries.filter({ hasNot: countOnlyGame }).count(), await page.locator('.ranking-link').count());
      if (!count) await page.getByText('条件に合うゲームがありません。').waitFor();
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), publishedOrigin + base.pathname + 'games.html');
      for (const [width, height] of [[320, 640], [402, 700], [874, 402]]) {
        await page.setViewportSize({ width, height });
        assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
      }
      if (count) {
        await Promise.all([page.waitForURL(url => Boolean(url.hash)), page.locator('.guide-nav a').first().tap()]);
        assert.ok(new URL(page.url()).hash);
      }
      if (javaScriptEnabled) {
        await page.locator('#labLanguageSelect').selectOption('en');
        await page.getByRole('heading', { level: 1, name: 'Game directory' }).waitFor();
        await page.locator('#labLanguageSelect').selectOption('ja');
      }
      await Promise.all([page.waitForURL(base.href), page.locator('footer a[href="./"]').tap()]);
      assert.equal(page.url(), base.href);
      await page.close();
    }
    console.log(engine.name() + ' verified directory navigation, mobile overflow, language switching and script-free game links');
  } finally {
    await browser.close();
  }
}
