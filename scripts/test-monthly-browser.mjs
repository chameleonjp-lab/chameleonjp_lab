import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const base = 'https://chameleonjp-lab.github.io/chameleonjp_lab/';
const dist = new URL('../dist/', import.meta.url);
const types = { html:'text/html', js:'text/javascript', css:'text/css', webp:'image/webp', mp3:'audio/mpeg' };
// The fallback catalog includes all these games. The two reel difficulties share a card.
const totals = Object.entries({ meoshi_wo_seisu_hard:55, meoshi_wo_seisu_normal:46, iroate:99, ironarabe:75,
  ikagetto:75, inubo:34, chameleol:28, unlisted:999999 }).map(([game_slug, play_count]) => ({game_slug, play_count}));
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport:{width:402,height:700}, hasTouch:true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let response, summary, requests = 0;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/rpc/lab_play_summary_v1')) {
        assert.equal(route.request().method(),'GET');
        return route.fulfill(summary ? {json:[summary]} : {status:503});
      }
      if (url.pathname.endsWith('/rpc/lab_monthly_game_plays_v1')) {
        requests++;
        assert.equal(route.request().method(),'POST');
        assert.deepEqual(route.request().postDataJSON(),{});
        const body = await response;
        return route.fulfill(body ? {json:body} : {status:503});
      }
      if (!url.href.startsWith(base)) return route.abort();
      const file = url.pathname.slice(new URL(base).pathname.length) || 'index.html';
      return route.fulfill({ body:await readFile(new URL(file,dist)), contentType:types[file.split('.').pop()] || 'image/jpeg' });
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {value:undefined});
      Object.defineProperty(navigator, 'clipboard', {value:undefined});
      document.execCommand = command => command === 'copy' && document.activeElement.matches('dialog[open] textarea');
    });
    await page.goto(base);
    const cards = page.locator('#gameList .game-card:visible');
    const ids = () => cards.evaluateAll(list => list.map(card => card.dataset.slug));
    const popular = page.locator('#popularGames'), reset = page.locator('#clearFilters');
    await cards.first().waitFor();
    const summaryValues = page.locator('#playSummary [data-count]');
    const summaryRetry = page.locator('#summaryRetry');
    await summaryRetry.waitFor();
    assert.deepEqual(await summaryValues.allTextContents(),Array(5).fill('—'));
    summary = {ranked_players:11560,total_plays:165432,today_plays:0,last_7_plays:7654,last_30_plays:45879};
    await summaryRetry.tap();
    await page.locator('[data-count="total_plays"]').getByText('810,432').waitFor();
    assert.deepEqual(await summaryValues.allTextContents(), ['11,560','810,432','0','7,654','45,879']);
    for (const [width,height] of [[320,640],[402,700],[874,402]]) {
      await page.setViewportSize({width,height});
      assert.ok(await page.locator('#playSummary').evaluate(list =>
        [...list.querySelectorAll('dd')].every(cell => cell.scrollWidth <= cell.clientWidth + 1) &&
        list.getBoundingClientRect().bottom <= document.getElementById('directoryTitle').getBoundingClientRect().top));
    }
    await page.setViewportSize({width:402,height:700});
    const initial = await ids();
    assert.ok(initial.length > 5);
    assert.equal(await page.locator('#gameSortSelect').inputValue(),'newest');
    assert.equal(requests,0);
    const unavailable = Promise.withResolvers();
    response = unavailable.promise;
    await popular.tap();
    assert.deepEqual(await ids(),initial, 'keep the directory visible while popular games are loading');
    unavailable.resolve(null);
    await page.locator('#popularRetry').waitFor();
    assert.deepEqual(await ids(),initial, 'keep games playable when the monthly request fails');
    assert.equal(await page.locator('#directoryTitle').textContent(), '公開中ゲーム');
    assert.equal(await page.locator('#popularPeriod').isVisible(), false);
    const availableGame = page.locator('[data-accordion="iroate"]');
    await availableGame.tap();
    const availableDialog = page.getByRole('dialog');
    assert.ok(await availableDialog.getByRole('link', { name: '遊ぶ', exact: true }).isVisible());
    await availableDialog.locator('.dialog-close').tap();
    response = totals;
    await page.locator('#popularRetry').tap();
    await page.locator('#popularPeriod').waitFor();
    const sorted = await ids();
    assert.equal(sorted.length,5);
    assert.deepEqual(sorted.slice(0,2),['meoshi_wo_seisu','iroate']);
    assert.ok(sorted.slice(2,4).includes('ironarabe') && sorted.slice(2,4).includes('ikagetto'));
    assert.equal(sorted[4],'inubo');
    assert.deepEqual(await cards.locator('.monthly-count b').allTextContents(),['1位','2位','3位','3位','5位']);
    assert.equal(await cards.first().locator('.monthly-count span').textContent(),'101回');
    const trigger = cards.last().locator('[data-accordion]');
    assert.equal(await trigger.getAttribute('aria-describedby'),'monthly-inubo');
    await trigger.tap();
    await page.getByRole('dialog').waitFor();
    assert.equal(await page.locator('.accordion-icon').count(),0);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('dialog-close')),true);
    await page.getByRole('dialog').locator('[data-share]').tap();
    await page.locator('dialog[open] #toast.show').getByText('シェア文をコピーしました').waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await trigger.evaluate(el => el === document.activeElement));
    assert.deepEqual(await ids(),sorted);
    await reset.tap();
    assert.deepEqual(await ids(),initial);
    const pending = Promise.withResolvers();
    response = pending.promise;
    await popular.tap();
    await reset.tap();
    const settle = page.waitForResponse(r => r.url().endsWith('/rpc/lab_monthly_game_plays_v1'));
    pending.resolve(totals);
    await settle;
    assert.deepEqual(await ids(),initial);
    const late = Promise.withResolvers();
    response = late.promise;
    await popular.tap();
    const search = page.getByRole('searchbox');
    assert.ok(await search.isVisible(), 'game search must remain usable while waiting for popular games');
    await search.fill('liquid_reversi');
    assert.deepEqual(await ids(), ['liquid_reversi']);
    const lateResponse = page.waitForResponse(r => r.url().endsWith('/rpc/lab_monthly_game_plays_v1'));
    late.resolve(totals);
    await lateResponse;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await ids(), ['liquid_reversi'], 'late popular results must not discard a game search');
    assert.ok(await search.evaluate(input => input === document.activeElement));
    await reset.tap();

    const reordered = Promise.withResolvers();
    response = reordered.promise;
    await popular.tap();
    const sort = page.locator('#gameSortSelect');
    await sort.selectOption('added');
    const appended = await ids();
    assert.equal(appended.length, initial.length);
    assert.equal(appended[0], initial.at(-1));
    const reorderedResponse = page.waitForResponse(r => r.url().endsWith('/rpc/lab_monthly_game_plays_v1'));
    reordered.resolve(totals);
    await reorderedResponse;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await ids(), appended, 'late popular results must not discard the selected sort');
    assert.equal(await sort.inputValue(), 'added');

    response = [];
    await popular.tap();
    await page.locator('#popularStatus').getByText('この期間のプレイ記録はありません。').waitFor();
    assert.equal(await cards.count(),0);
    await page.reload();
    await cards.first().waitFor();
    assert.deepEqual(await ids(),initial);
    assert.equal(requests,6);
    let staticReads = 0;
    let sampleTime = new Date().toISOString();
    let liveReads = 0;
    await page.route('**/rest/v1/rpc/lab*', route => { liveReads++; return route.abort(); });
    await page.route('https://raw.githubusercontent.com/**/play-counts.json', route => {
      staticReads++;
      return route.fulfill({ json: {
        version: 1, asOf: sampleTime, summary, monthly: totals, liquid: 19
      }});
    });
    await page.reload();
    await page.locator('[data-count="total_plays"]').getByText('810,432').waitFor();
    await page.locator('[data-accordion="liquid_reversi"]').tap();
    await page.locator('#plays-liquid_reversi').getByText('580,019回').waitFor();
    await page.locator('#dialog-liquid_reversi .dialog-close').tap();
    await popular.tap();
    await page.locator('#popularPeriod').waitFor();
    assert.equal(staticReads, 1);
    assert.equal(liveReads, 0);
    sampleTime = new Date(Date.now() - 86400000).toISOString();
    await page.reload();
    await summaryRetry.waitFor();
    assert.deepEqual(await summaryValues.allTextContents(), ['11,560','810,432','—','—','—']);
    assert.match(await page.locator('#summaryStatus').innerText(), /JST/);
    assert.deepEqual(errors,[]);
    console.log(engine.name(), 'verified monthly top five, mode totals, ties, retry, modal and newest reset');
  } finally { await browser.close(); }
}
