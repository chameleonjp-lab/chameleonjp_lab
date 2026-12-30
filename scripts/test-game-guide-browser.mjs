import assert from 'node:assert/strict';
import { publishedOrigin, otherOrigin } from './expected-public-origin.mjs';
import { countOnlyGames } from './publish-detail.mjs';
import { renderGuide } from './game-guide.mjs';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const base = new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const dist = new URL('../dist/', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp' };
const noRanking = new Set([...countOnlyGames, 'rotation_reversi', 'porch_pirate', 'liquid_reversi']);
const directGames = ['usagi_no_hoshihiroi', 'irregular', 'santa_-flyingdisc', 'korenanda', '100m_hashigo', 'sruatnec', 'bonnoumekkyaku_joyanokane'];

async function verifyRankings(page) {
  const entries = await page.locator('li[itemtype="https://schema.org/VideoGame"]').evaluateAll(items =>
    items.map(item => [item.querySelector('h3')?.id, [...item.querySelectorAll('.ranking-link')].map(a => a.id)]));
  let expected = 0;
  for (const [id, links] of entries) {
    assert.match(id, /^title-.+/);
    const slug = id.slice('title-'.length);
    const ids = noRanking.has(slug) ? [] : ['rank-' + slug];
    assert.deepEqual(links, ids, 'ranking links for ' + slug);
    expected += ids.length;
  }
  assert.equal(await page.locator('.ranking-link').count(), expected, 'no orphan ranking links');
}

// PR builds normally use the checked-in guide, which predates these live rows.
// Exercise the same refreshed markup and the same checks on both build paths.
async function verifyRefreshedGuide(browser) {
  const [guide, index] = await Promise.all(['games.html', 'index.html'].map(file => readFile(new URL(file, dist), 'utf8')));
  const rows = [...directGames, 'hanabin'].map((game_slug, display_order) => ({
    game_slug, display_order, title:game_slug, description:'test', is_active:true,
    game_url:'https://chameleonjp.com/' + (game_slug === 'santa_-flyingdisc' ? 'santa_flyingdisc' : game_slug) + '/'
  }));
  const page = await browser.newPage({ javaScriptEnabled:false });
  try {
    await page.route('**/*', route => route.request().url() === base.href + 'games.html'
      ? route.fulfill({ contentType:'text/html;charset=utf-8', body:renderGuide(guide, index, rows) })
      : route.abort());
    await page.goto(base.href + 'games.html');
    await verifyRankings(page);
    for (const slug of directGames) {
      const entry = page.locator('#title-' + slug);
      const url = slug === 'santa_-flyingdisc' ? 'https://chameleonjp.com/santa_flyingdisc/' : 'https://chameleonjp.com/' + slug + '/';
      assert.equal(await entry.count(), 1);
      assert.equal(await entry.locator('a').getAttribute('href'), url);
      assert.equal(await entry.locator('img').getAttribute('src'), url + (slug === 'bonnoumekkyaku_joyanokane' ? 'share/joya-bell.jpg' : slug === '100m_hashigo' ? 'assets/home.jpg' : slug === 'korenanda' ? 'thumbnail.png' : slug === 'santa_-flyingdisc' ? 'assets/images/preview.jpg' : 'assets/images/share.jpg'));
      assert.equal(await page.locator('#rank-' + slug).count(), 0);
    }
    assert.equal(await page.locator('#rank-hanabin').count(), 1);
  } finally { await page.close(); }
}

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
      assert.notEqual(slug, 'inu_to_amayadori');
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
      assert.notEqual(id, 'title-inu_to_amayadori');
      if (id === 'title-head_spinner' || directGames.some(slug => id === 'title-' + slug)) {
        assert.equal(new URL(link).origin, 'https://chameleonjp.com');
        return new URL(link).pathname;
      }
      if (id !== 'title-porch_pirate') assert.equal(new URL(link).origin, site, link);
      return id === 'title-porch_pirate' ? new URL(link).pathname : link;
    });
    assert.ok(links.length > list.length);
    assert.deepEqual(errors, []);
    return [list.map(row=>row[0]==='head_spinner' ? row.map(value=>value.replace('https://chameleonjp.com/', '/')) : row),links].map(rows => JSON.stringify(rows).replaceAll(site + '/', '/'));
  } finally {
    await page.close();
  }
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium && process.env.CHROMIUM_PATH
    ? {executablePath:process.env.CHROMIUM_PATH} : {});
  try {
    await verifyRefreshedGuide(browser);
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
      await verifyRankings(page);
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
