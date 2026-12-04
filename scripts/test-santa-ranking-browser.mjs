import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 402, height: 700 } });
  const rows = Array.from({ length: 501 }, (_, i) => ({
    rank_no: i === 500 ? 500 : i + 1, display_name: i === 0 ? '<b>Santa</b>' : 'Santa ' + i,
    score: Math.max(0, 500 - i), reindeer_type: 'medium',
  }));
  let fail = true;
  let statsAttempts = 0;
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(base.href)) {
      const name = url.pathname.slice(base.pathname.length);
      const contentType = name.endsWith('.html') ? 'text/html' : 'application/javascript';
      try {
        return await route.fulfill({ contentType, body: await readFile(new URL('../dist/' + name, import.meta.url)) });
      } catch { return route.abort(); }
    }
    if (url.pathname === '/rest/v1/rpc/santa_play_stats_v1') {
      assert.equal(route.request().method(), 'POST');
      assert.deepEqual(route.request().postDataJSON(), {});
      if (++statsAttempts === 1) return route.fulfill({ status: 503 });
      return route.fulfill({ json: [{ total_play_count: 17, player_count: 2 }] });
    }
    if (url.pathname !== '/rest/v1/rpc/santa_ranking_page_v1') return route.abort();
    const args = route.request().postDataJSON();
    assert.equal(args.p_game_slug, 'haken_no_santaclaus');
    assert.equal(args.p_rules_version, 'santa-manual-v7');
    assert.equal(args.p_scenario_id, 'christmas-blocks-v7');
    assert.equal(args.p_limit, 501);
    if (fail) { fail = false; return route.fulfill({ status: 503 }); }
    return route.fulfill({ json: rows.slice(args.p_offset, args.p_offset + args.p_limit) });
  });
  await page.goto(new URL('ranking.html?game=haken_no_santaclaus&lang=en', base).href);
  await page.locator('#jungle-retry').click();
  const items = page.locator('#jungle-board li');
  await items.first().waitFor();
  assert.equal(await page.locator('#jungle-plays').textContent(), '–');
  await page.locator('#jungle-stats-retry').click();
  await page.locator('#jungle-plays').filter({ hasText: /^17$/ }).waitFor();
  assert.equal(statsAttempts, 2);
  assert.equal(await page.locator('#jungle-plays').textContent(), '17');
  const compose = page.getByRole('button', { name: 'Share on X' });
  await compose.waitFor();
  await page.context().route('https://twitter.com/intent/tweet?**', route => route.fulfill({ contentType: 'text/html', body: 'compose' }));
  const popupPromise = page.context().waitForEvent('page');
  await compose.click();
  const popup = await popupPromise;
  await popup.waitForURL('https://twitter.com/intent/tweet?**');
  assert.equal(new URL(popup.url()).searchParams.get('url'), 'https://chameleonjp-lab.github.io/haken_no_santaclaus/');
  await popup.close();
  assert.equal(await page.title(), 'Santa on Shift · Leaderboard');
  assert.equal(new URL(await page.locator('#jungle-play').getAttribute('href')).searchParams.get('lang'), 'en');
  await page.locator('#labLanguageSelect').selectOption('ja');
  assert.equal(new URL(await page.locator('#jungle-play').getAttribute('href')).searchParams.get('lang'), 'ja');
  assert.equal(await items.count(), 500);
  assert.equal(await items.first().locator('.player-name').textContent(), '<b>Santa</b>');
  assert.equal(await items.first().locator('b').count(), 0);
  await page.locator('#jungle-next').click();
  await page.locator('.player-name').filter({ hasText: /^Santa 500$/ }).waitFor();
  assert.equal(await items.count(), 1);
  assert.equal(await items.locator('.rank-no').textContent(), '500');
  assert.equal(await page.locator('#jungle-next').isVisible(), false);
} finally { await browser.close(); }
