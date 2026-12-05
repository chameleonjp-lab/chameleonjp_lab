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
      return route.fulfill({json:Array.from({length:args.p_offset?1:501},()=>row)});
    });
    await page.goto(new URL('ranking.html?game=otoshidama_chinchiro&lang=ja',base).href);
    await page.locator('#jungle-retry').click();
    const rows = page.locator('#jungle-board li');
    await rows.first().waitFor();
    assert.equal(await rows.count(),500);
    assert.equal(await rows.first().locator('.player-name').innerText(),'<れん>');
    await page.locator('#jungle-next').click();
    await page.locator('#jungle-prev').waitFor();
    assert.equal(await rows.count(),1);
    for (const [metric,value] of Object.entries({rounds:6,streak:2,single:500,winnings:800,loss:-2000,net:-200})) {
      await page.locator('[data-difficulty="'+metric+'"]').click();
      await rows.first().waitFor();
      assert.deepEqual(calls.at(-1),{p_metric:metric,p_offset:0,p_limit:501});
      assert.equal(Number((await rows.first().locator('.rank-score').innerText()).replace(/[^0-9-]/g,'')),value);
      if (metric==='rounds') assert.match(await rows.first().innerText(),/勝ち 3 負け 2 引き分け 1/);
    }
    assert.equal(await page.locator('#jungle-plays').innerText(),'4');
    assert.equal(new URL(await page.locator('#jungle-play').getAttribute('href')).pathname,'/otoshidama_chinchiro/');
  } finally {await browser.close();}
}
