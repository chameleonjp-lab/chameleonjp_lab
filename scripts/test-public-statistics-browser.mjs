import {verifyDetail} from "./verify-detail-browser.mjs";
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
const base=new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
const game=(game_slug,title,display_order)=>({game_slug,title,game_url:new URL('/'+game_slug+'/',base).href,
  is_active:true,display_order,release_date:'2026-12-10',description:'',share_text:''});
const snapshot={schema_version:1,generated_at:new Date().toISOString(),monthly:[],
  games:[game('rotation_reversi','回転リバーシ',76),game('liquid_reversi','リキッドリバーシ',75)],
  summary:{total_plays:696005,ranked_players:0,today_plays:1,last_7_plays:2,last_30_plays:3},
  stats:{rotation_reversi:{total_play_count:65005,player_count:0},liquid_reversi:{total_play_count:631000,player_count:0}}};
const engine=process.argv.includes('--webkit')?webkit:chromium;
const browser=await engine.launch({headless:true,...(engine===chromium && process.env.CHROMIUM_EXECUTABLE_PATH ?
  {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}: {})});
try{
  const page=await browser.newPage({viewport:{width:402,height:700},isMobile:true});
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
  await page.waitForFunction(()=>document.querySelector('#playSummary [data-count="total_plays"]')?.textContent.includes('696,005'));
  for(const [slug,num] of [['liquid_reversi','631,000'],['rotation_reversi','65,005']]){
    await page.locator('[data-accordion="'+slug+'"]').click();
    await page.waitForFunction(([id,count])=>document.getElementById('plays-'+id)?.textContent===count+'回',[slug,num]);
    await page.keyboard.press('Escape');
  }
  assert.equal(requests,1);assert.equal(db,0);
  console.log('Both supplemented totals and two cards read one public file, without a database request.');
  await verifyDetail(browser);
}finally{await browser.close();}
