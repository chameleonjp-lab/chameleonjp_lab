import assert from 'node:assert/strict';
import {chromium, webkit} from 'playwright';

const base = new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width:402,height:700},hasTouch:true});
    const calls = [];
    let offline = true;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.href.startsWith(base.href)) {
        const file = url.pathname.slice(base.pathname.length);
        return route.fulfill({path:new URL('../dist/'+file,import.meta.url).pathname});
      }
      if (url.pathname.endsWith('/get_game_play_stats')) return route.fulfill({json:[{total_play_count:4,player_count:2}]});
      if (!url.pathname.endsWith('/chinchiro_board_v1')) return route.abort();
      const args = route.request().postDataJSON();
      calls.push(args);
      if (offline) {offline=false;return route.fulfill({status:503});}
      const row = {rank_no:1,display_name:'<れん>',wins:3,losses:2,draws:1,streak:2,
        single_win:500,winnings:800,loss_money:-2000,settlement:-200};
      const records = Array.from({length:args.p_offset ? 1 : 501}, () => row);
      if (records.length > 1 && args.p_metric === 'rounds') {
        records[1] = {...row, rank_no:2, display_name:'ゆう', wins:1, losses:0, draws:2};
        records[2] = {...row, rank_no:3, display_name:'あき', wins:0, losses:0, draws:2};
      }
      return route.fulfill({json:records});
    });
    await page.goto(new URL('ranking.html?game=otoshidama_chinchiro&lang=ja',base).href);
    await page.locator('#jungle-retry').click();
    const rows = page.locator('#jungle-board li');
    await rows.first().waitFor();
    assert.equal(await rows.count(),500);
    assert.equal(await rows.first().locator('.player-name').innerText(),'<れん>');
    const buttons = page.locator('#jungle-modes button');
    for (const width of [320, 402, 874]) {
      await page.setViewportSize({width, height:700});
      await page.waitForFunction(() => {
        const button = document.querySelector('[data-difficulty="winnings"]');
        const full = button.querySelector('.full-label');
        const style = getComputedStyle(button);
        const available = button.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return button.classList.contains('short-label-needed') === (full.offsetWidth > available);
      });
      const boxes = await buttons.evaluateAll(nodes => nodes.map(node => {
        const {x,y,height} = node.getBoundingClientRect();
        return {x,y,height};
      }));
      assert.equal(new Set(boxes.map(box => box.x)).size, 3);
      assert.equal(new Set(boxes.map(box => box.y)).size, 2);
      assert.ok(boxes.every(box => Math.abs(box.height - 46) < 1), JSON.stringify(boxes));
      const labels = await buttons.allInnerTexts();
      assert.match(labels[3], width === 320 ? /^1回の勝ち金$/ : width === 874 ? /^1プレイの勝ち金$/ : /^1(回|プレイ)の勝ち金$/);
      assert.equal(labels[4], labels[3].replace('勝ち','負け'));
    }
    assert.equal(new URL(page.url()).searchParams.get('metric'), 'rounds');
    const breakdown = rows.first().locator('.round-breakdown > span');
    assert.deepEqual(await breakdown.allTextContents(), ['勝ち 3', '負け 2', '引き分け 1', '勝率 50%']);
    assert.equal(await rows.nth(1).locator('.round-breakdown > span').last().textContent(), '勝率 33.3%');
    assert.equal(await rows.nth(2).locator('.round-breakdown > span').last().textContent(), '勝率 0%');
    for (const viewport of [{width:402,height:700}, {width:874,height:402}]) {
      await page.setViewportSize(viewport);
      for (const pair of await breakdown.all()) {
        const box = await pair.boundingBox();
        assert.ok(box && box.width > 0 && box.x >= 0 && box.x + box.width <= viewport.width);
      }
    }
    await page.locator('#jungle-next').click();
    await page.locator('#jungle-prev').waitFor();
    assert.equal(await rows.count(),1);
    for (const [metric,value] of Object.entries({rounds:6,streak:2,single:500,winnings:800,loss:-2000,net:-200})) {
      await page.locator('[data-difficulty="'+metric+'"]').click();
      await rows.first().waitFor();
      assert.deepEqual(calls.at(-1),{p_metric:metric,p_offset:0,p_limit:501});
      assert.equal(new URL(page.url()).searchParams.get('metric'), metric);
      assert.equal(await page.locator('#jungle-modes [aria-pressed="true"]').getAttribute('data-difficulty'), metric);
      assert.equal(Number((await rows.first().locator('.rank-score').innerText()).replace(/[^0-9-]/g,'')),value);
      assert.equal(await breakdown.count(), metric === 'rounds' ? 4 : 0);
    }
    assert.equal(await page.locator('#jungle-plays').innerText(),'4');
    assert.equal(new URL(await page.locator('#jungle-play').getAttribute('href')).pathname,'/otoshidama_chinchiro/');
    await page.reload();
    await rows.first().waitFor();
    assert.equal(calls.at(-1).p_metric, 'net');
    await page.locator('#labLanguageSelect').selectOption('en');
    await page.getByRole('button', {name:'Winnings in one game', exact:true}).waitFor();
    await page.getByRole('button', {name:'Rounds', exact:true}).click();
    await page.waitForFunction(() => document.querySelector('.round-breakdown')?.textContent.includes('Win rate 50%'));
  } finally {await browser.close();}
}
