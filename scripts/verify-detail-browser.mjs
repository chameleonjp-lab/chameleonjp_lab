import assert from 'node:assert/strict';
import {readFile,mkdtemp,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join} from 'node:path';
import {publishStatistics} from './publish-statistics.mjs';
import {firstPages} from '../ranking-files.mjs';
import {timeAttackRows, timeAttackPageResponse, timeAttackMode} from './fixtures/chameleol-time-attack.mjs';

async function buildFixture() {
  const dir=await mkdtemp(join(tmpdir(),'ranking-pages-'));
  for(const name of ['ranking.html','index.html','inubo-ranking.html']) await copyFile('dist/'+name,join(dir,name));
  const generated_at=new Date().toISOString();
  const slugs=[...new Set(['iroate','chameleol',...firstPages.map(p=>p.slug)])];
  const games=slugs.map(game_slug=>({game_slug,title:game_slug,is_active:true,top_ranking_type:'best',
    game_url:'https://chameleonjp-lab.github.io/'+game_slug+'/'}));
  const stats=Object.fromEntries(slugs.map(s=>[s,{total_play_count:567,player_count:14}]));
  const summary={total_plays:567,ranked_players:14,today_plays:1,last_7_plays:3,last_30_plays:5};
  const common={rank_no:1,display_name:'<b>A</b>',first_score:100,best_score:123,play_count:5};
  const tabs=Object.fromEntries(['first','best','plays'].map(t=>[t,{more:false,rows:[common]}]));
  const report = async (url,options)=>{
    const u = new URL(url), name=u.pathname.split('/').at(-1);
    switch(name) {
      case 'lab_public_stats_v1': return {games,summary,stats,generated_at,monthly:[],schema_version:1};
      case 'lab_common_board_exports_v1': return {iroate:{generated_at,tabs}};
      case 'games': return games;
      case 'release.json': return {env:'production',rankingApi:'https://mlpnjgezrnhdxsxolyzj.supabase.co/functions/v1/kamereoru',
        timeAttack:{available:true,rulesVersion:'kamereoru-time-attack-rules-v3'}};
      case 'ranking': return {ok:true,version:4,rows:[{position:1,rank:1,name:'A',average:9700,buildings:24}],
        nameCount:1,nextAfter:null,restarted:false};
      case 'hall-of-fame': return {ok:true,version:'a'.repeat(32),rows:[{ordinal:1,name:'B',average:9960}],nextAfter:null,restarted:false};
      case 'time-attack-stats':return {ok:true,modeId:timeAttackMode,totalPlays:12,participantCount:1};
      case 'time-attack-ranking':return {...timeAttackPageResponse([{...timeAttackRows[0],family:'all'}],u.searchParams),course:'all'};
    }
    const spec=firstPages.find(p=>p.name===name && JSON.stringify(p.args)===options.body);
    assert.ok(spec,name);
    const row=Object.fromEntries(spec.fields.map(k=>[k,1]));
    Object.assign(row,{display_name:'<b>A</b>',has_more:false,losses:0,draws:0,length_meters:50,private_note:'NOT_PUBLIC'});
    return spec.slug==='haken_no_santaclaus' ?
      Array.from({length:101},(_,i)=>({...row,rank_no:i+1,display_name:i===100?'NOT_PUBLIC':row.display_name})) : [row];
  };
  await publishStatistics(dir,async(...args)=>Response.json(await report(...args)));
  for(const slug of slugs.slice(1)) assert.ok(!(await readFile(join(dir,'special',slug+'.json'),'utf8')).includes('NOT_PUBLIC'));
  return dir;
}

export async function verifyDetail(browser,fixture) {
  const stage=fixture||await buildFixture();
  const base=new URL('https://chameleonjp-lab.github.io/chameleonjp_lab/');
  const page=await browser.newPage({viewport:{width:402,height:700},isMobile:true,hasTouch:true});
  const errors=[],direct=[],seen=[];
  let unavailable=false,allowNext=false,boardStatus=200;
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.hostname.endsWith('supabase.co') || u.pathname.startsWith('/chameleol/')){
      if(allowNext && u.pathname.endsWith('/santa_ranking_page_v1')) {
        const args=r.request().postDataJSON();
        direct.push(args);
        return r.fulfill({status:503});
      }
      direct.push(u.pathname);
      return r.abort();
    }
    if(!u.href.startsWith(base.href)) return r.abort();
    const path=u.pathname.slice(base.pathname.length);
    const type={'.js':'application/javascript','.mjs':'application/javascript','.json':'application/json',
      '.html':'text/html','.css':'text/css'}[extname(path)];
    if (!type) return r.abort();
    if(path.endsWith('.json')){
      seen.push(path);
      if (path==='boards/iroate.json' && boardStatus!==200) return r.fulfill({status:boardStatus});
      if(unavailable) return r.fulfill({status:503});
    }
    try{
      const body=await readFile(join(/\.(html|json)$/.test(path)?stage:'dist',path));
      return r.fulfill({body,contentType:type});
    }catch{return r.fulfill({status:404});}
  });
  const wait=async selector=>{
    try { await page.locator(selector).first().waitFor({state:'attached'}); }
    catch { throw Error('Missing '+selector+' at '+page.url()+' errors='+JSON.stringify(errors)+' direct='+JSON.stringify(direct)); }
  };
  const visit=async slug=>{
    await page.goto(new URL('ranking.html?game='+slug,base).href,{waitUntil:'domcontentloaded'});
  };
  await visit('iroate');
  for(const key of ['best','first','plays']) {
    await page.locator('#'+key+'Tab').click();
    await wait('#'+key+'Ranking .detail-row');
  }
  assert.equal(seen.filter(p=>p==='boards/iroate.json').length,1);
  assert.equal(await page.locator('.player-name b').count(),0);
  unavailable=true;
  await page.reload({waitUntil:'domcontentloaded'});
  await wait('.ranking-card:not([hidden]) .detail-row');
  await page.locator('#ranking-saved').waitFor();
  unavailable=false;
  // A withdrawn board must be forgotten. A later 429, even on a cold
  // navigation, must not issue a burst of database reads or restore it.
  for (boardStatus of [404,429]) {
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('[data-rank-retry]:visible').waitFor();
    assert.equal(await page.locator('.ranking-card .detail-row').count(),0);
    assert.equal(await page.locator('#ranking-saved').isVisible(),false);
  }
  boardStatus=200;
  await page.locator('[data-rank-retry]:visible').click();
  await wait('.ranking-card:not([hidden]) .detail-row');
  for(const [slug,selector] of [
    ['haken_no_santaclaus','#jungle-board li'],['medjedshin_ha_mamotteru','#jungle-board li'],
    ['junglegym_onigokko','#jungle-board li'],['otoshidama_chinchiro','#jungle-board li'],
    ['ikagetto','#ikagetto-rows .detail-row'],['songen_wo_kakeyouka3_online','#songen3-panel-best li'],
    ['inubo','#rows li'],['chameleol','#bestRanking .rank-row']
  ]){
    await visit(slug);
    await wait(selector);
    if(slug==='chameleol'){
      await wait('#hallRanking .rank-row');
      await page.locator('#timeAttackTab').click();
      await wait('#timeAttackRanking .time-attack-row');
    }
    if(slug==='ikagetto'){
      await page.locator('#ikagetto-tab-hall').click();
      await wait('#ikagetto-rows .detail-row');
    }
    if(slug==='otoshidama_chinchiro'){
      await page.locator('[data-difficulty="net"]').click();
      await wait('#jungle-board li');
      unavailable=true;
      await page.reload({waitUntil:'domcontentloaded'});
      await wait('#jungle-board li');
      await page.locator('#ranking-saved').waitFor();
      unavailable=false;
    }
  }
  assert.deepEqual(direct,[]);
  assert.deepEqual(errors,[]);
  if(!fixture) {
    await visit('haken_no_santaclaus');
    await wait('#jungle-board li');
    allowNext=true;
    await page.locator('#jungle-next').click();
    await page.locator('#jungle-retry').waitFor();
    assert.deepEqual(direct,[{p_offset:100,p_limit:501}]);
    assert.equal(await page.locator('#jungle-board li').count(),100);
  }
  console.log('Common tabs and 8 dedicated games read Pages, no direct API reads on first pages. Last verified rows survived 503.');
  await page.close();
}
