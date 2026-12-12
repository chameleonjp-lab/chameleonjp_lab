import {verifyDetail} from "./verify-detail-browser.mjs";
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
const base=new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const game=(game_slug,title,display_order)=>({game_slug,title,game_url:new URL('/'+game_slug+'/',base).href,
  is_active:true,display_order,release_date:'2026-12-10',description:'',share_text:''});
const snapshot={schema_version:1,generated_at:new Date().toISOString(),
  monthly:[{game_slug:'liquid_reversi',play_count:631000},{game_slug:'rotation_reversi',play_count:65005},
    {game_slug:'porch_pirate',play_count:17}],
  games:[game('porch_pirate','置き配トラップ〜Porch Pirate Trap〜',77),game('rotation_reversi','回転リバーシ',76),game('liquid_reversi','リキッドリバーシ',75)],
  summary:{total_plays:696022,ranked_players:0,today_plays:5,last_7_plays:65022,last_30_plays:696022},
  stats:{porch_pirate:{total_play_count:17,player_count:0},rotation_reversi:{total_play_count:65005,player_count:0},liquid_reversi:{total_play_count:631000,player_count:0}}};
const engine=process.argv.includes('--webkit')?webkit:chromium;
const browser=await engine.launch({headless:true,...(engine===chromium && process.env.CHROMIUM_EXECUTABLE_PATH ?
  {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}: {})});
try{
  const page=await browser.newPage({viewport:{width:402,height:700},isMobile:true});
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'share',{value:async ({text})=>{window.sharedText=text;}});
  });
  let requests=0,db=0;
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname.endsWith('supabase.co')){db++;return route.abort();}
    if(!url.href.startsWith(base.href))return route.abort();
    const file=url.pathname.slice(base.pathname.length)||'index.html';
    if(file==='public-stats.json'){requests++;return route.fulfill({json:snapshot});}
    try{
      const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp'};
      let body=await readFile(resolve('dist',file));
      if(file==='index.html')body=Buffer.from(body.toString().replace('</head>','<meta name="lab-public-statistics" content="1"></head>'));
      return route.fulfill({body,contentType:mime[extname(file)]||'application/octet-stream'});
    }catch{return route.fulfill({status:404});}
  });
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#playSummary [data-count="total_plays"]')?.textContent.includes('696,022'));
  for(const [slug,num] of [['liquid_reversi','631,000'],['rotation_reversi','65,005'],['porch_pirate','17']]){
    await page.locator('[data-accordion="'+slug+'"]').click();
    await page.waitForFunction(([id,count])=>document.getElementById('plays-'+id)?.textContent===count+'回',[slug,num]);
    if(slug==='porch_pirate'){
      const card=page.locator('#game-porch_pirate');
      assert.equal(await card.count(),1);
      assert.ok(await card.locator('a[href="https://chameleonjp.com/porch_pirate/"]').count());
      assert.equal(await card.locator('a[href*="ranking.html"]').count(),0);
      assert.equal(await page.locator('#players-box-porch_pirate').isVisible(),false);
      assert.equal(await card.locator('img.live-cover').getAttribute('src'),
        'https://chameleonjp.com/porch_pirate/assets/art/share-frame.jpg?v=2');
      await card.locator('[data-share]').click();
      await page.waitForFunction(()=>window.sharedText);
      assert.equal(await page.evaluate(()=>window.sharedText.split('\n').at(-1)), 'https://chameleonjp.com/porch_pirate/');
      assert.ok(!(await page.evaluate(()=>window.sharedText)).includes('github.io'));
      assert.ok((await page.evaluate(()=>window.sharedText)).includes('置き配トラップ〜Porch Pirate Trap〜'));
    }
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(await page.locator('#playSummary [data-count]').allTextContents(),
    ['0','696,022','5','65,022','696,022']);
  await page.locator('#popularGames').click();
  const first = page.locator('#gameList .game-card:visible').first();
  await page.locator('#monthly-rotation_reversi').waitFor();
  assert.equal(await first.getAttribute('data-slug'),'liquid_reversi');
  assert.equal(await first.locator('.monthly-count span').textContent(),'631,000回');
  assert.equal(await page.locator('#monthly-rotation_reversi span').textContent(),'65,005回');
  assert.equal(requests,1);assert.equal(db,0);
  console.log('The three play counters read one public file, without a database request.');
  await verifyDetail(browser);
}finally{await browser.close();}
