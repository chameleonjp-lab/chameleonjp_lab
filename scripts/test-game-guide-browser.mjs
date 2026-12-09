import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const base = new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const dist = new URL('../dist/', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp' };
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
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
      const countOnlyGame = page.locator('#title-liquid_reversi, #title-rotation_reversi');
      assert.equal(await entries.filter({ has: countOnlyGame }).locator('.ranking-link').count(), 0);
      assert.equal(await entries.filter({ hasNot: countOnlyGame }).count(), await page.locator('.ranking-link').count());
      if (!count) await page.getByText('条件に合うゲームがありません。').waitFor();
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), base.href + 'games.html');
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
