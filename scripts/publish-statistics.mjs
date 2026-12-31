import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {countOnlyGames,publishDetail,writeRanking} from './publish-detail.mjs';
import {firstPages} from '../ranking-files.mjs';

import { currentOrigin, customOrigin, isCatalogGameUrl } from './public-origin.mjs';

const slugPattern = /^(?:[a-z0-9][a-z0-9_]{0,95}|santa_-flyingdisc)$/;
const validCount = value => Number.isSafeInteger(value) && value >= 0;
const summaryKeys = ['ranked_players','total_plays','today_plays','last_7_plays','last_30_plays'];

export async function publishStatistics(stage, request = fetch) {
  const index = await readFile(join(stage,'index.html'),'utf8');
  const api = index.match(/const SUPABASE_URL = "([^"]+)"/)?.[1];
  const key = index.match(/const SUPABASE_PUBLISHABLE_KEY = "([^"]+)"/)?.[1];
  if (api !== 'https://mlpnjgezrnhdxsxolyzj.supabase.co' || !key?.startsWith('sb_publishable_')) {
    throw new Error('Unexpected public database configuration');
  }
  async function read(name) {
    const response = await request(new URL('/rest/v1/rpc/' + name, api), {
      headers: { apikey:key }, signal:AbortSignal.timeout(20000), redirect:'error'
    });
    if (!response.ok) throw new Error(name + ' HTTP ' + response.status);
    return response.json();
  }
  const [snapshot, boards] = await Promise.all([read('lab_public_stats_v1'),read('lab_common_board_exports_v1')]);
  const stamp = Date.parse(snapshot?.generated_at);
  if (snapshot?.schema_version !== 1 || !Number.isFinite(stamp) || stamp > Date.now()+60000 ||
      stamp < Date.now()-3*3600000 || !summaryKeys.every(k=>validCount(snapshot.summary?.[k])) ||
      !Array.isArray(snapshot.games) || !snapshot.games.length || !Array.isArray(snapshot.monthly) ||
      !snapshot.games.every(g=>slugPattern.test(g.game_slug) && g.is_active === true && snapshot.stats?.[g.game_slug]) ||
      !Object.entries(snapshot.stats).every(([slug,s])=>slugPattern.test(slug) && (slug==='head_spinner' ? !('player_count' in s) : validCount(s.player_count)) && validCount(s.total_play_count)) ||
      !snapshot.monthly.every(m=>slugPattern.test(m.game_slug) && validCount(m.play_count))) {
    throw new Error('Missing, stale or invalid public statistics');
  }
  if (!boards || typeof boards !== 'object' || !Object.keys(boards).length) throw new Error('Missing rankings');
  const active = new Set(snapshot.games.map(g=>g.game_slug));
  const separate = new Set([...countOnlyGames,'chameleol','liquid_reversi','rotation_reversi','porch_pirate',...firstPages.map(p=>p.slug)]);
  for (const slug of active) {
    if (!separate.has(slug) && !Object.hasOwn(boards,slug)) throw new Error('Missing ranking for '+slug);
  }
  await mkdir(join(stage,'boards'));
  for (const [slug,board] of Object.entries(boards)) {
    if (countOnlyGames.has(slug)) continue;
    if (!active.has(slug)) throw new Error('Inactive ranking');
    const time = Date.parse(board.generated_at);
    if (!slugPattern.test(slug) || !Object.hasOwn(snapshot.stats,slug) || !Number.isFinite(time) ||
        time < Date.now()-3*3600000 || time > Date.now()+60000) throw new Error('Invalid ranking snapshot');
    const tabs = {};
    for (const type of ['best','first','plays']) {
      const tab = board.tabs?.[type];
      if (!Array.isArray(tab?.rows) || tab.rows.length>100 || typeof tab.more!=='boolean' ||
          (tab.more && tab.rows.length!==100)) throw new Error('Invalid ranking size');
      const rows = tab.rows.map(({rank_no,display_name,first_score,best_score,play_count})=>{
        if (!Number.isSafeInteger(rank_no) || rank_no<1 || typeof display_name!=='string' ||
            !validCount(play_count) || ![first_score,best_score].every(n=>n===null || Number.isSafeInteger(n))) {
          throw new Error('Invalid public ranking row');
        }
        return {rank_no,display_name,first_score,best_score,play_count};
      });
      tabs[type]={rows,more:tab.more};
    }
    await writeRanking(stage,'boards/'+slug+'.json',board.generated_at,{generated_at:board.generated_at,tabs});
  }
  const pick = (obj, keys) => Object.fromEntries(keys.map(key => [key,obj[key]]));
  // Both the public count document and ranking directory use this same list.
  // Mode-specific slugs can differ from their game paths, so retain both.
  const games = snapshot.games.map(game => {
    const row = pick(game, [
      'game_slug','title','game_url','description','share_text','is_active','release_date','display_order'
    ]);
    if (typeof row.game_url !== 'string' || !isCatalogGameUrl(row.game_url)) {
      throw new Error('Unexpected game URL in public statistics');
    }
    if (row.game_url.startsWith(currentOrigin + '/')) {
      row.game_url = customOrigin + new URL(row.game_url).pathname;
    }
    if (typeof row.share_text === 'string') {
      row.share_text = row.share_text.replaceAll(currentOrigin + '/', customOrigin + '/');
    }
    return row;
  });
  const stats = Object.fromEntries(Object.entries(snapshot.stats).map(([slug,rec]) => [
    slug, pick(rec,countOnlyGames.has(slug)?['total_play_count']:['player_count','total_play_count'])
  ]));
  const monthly = snapshot.monthly.map(rec => pick(rec,['game_slug','play_count']));
  const publicDocument = {schema_version:1, generated_at:snapshot.generated_at, games, stats, monthly,
    summary:pick(snapshot.summary,summaryKeys)};
  await writeFile(join(stage,'public-stats.json'),JSON.stringify(publicDocument),{flag:'wx'});
  if (process.env.LAB_LEGACY_COUNTS_OUTPUT) {
    if (!summaryKeys.every(k=>validCount(snapshot.measured_summary?.[k])) ||
        !validCount(stats.liquid_reversi?.total_play_count - 580000)) throw new Error('Invalid measured counts');
    const compatible = {version:1,asOf:snapshot.generated_at,summary:pick(snapshot.measured_summary,summaryKeys),
      monthly,liquid:stats.liquid_reversi.total_play_count-580000};
    await writeFile(process.env.LAB_LEGACY_COUNTS_OUTPUT,JSON.stringify(compatible));
  }
  await publishDetail(stage,api,key,request,publicDocument);
  for (const name of ['index.html','ranking.html','inubo-ranking.html']) {
    const path=join(stage,name);
    const html=await readFile(path,'utf8');
    if (!html.includes('</head>')) throw new Error('Missing document head');
    const page = name === 'index.html' ? html.replace(
      '<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>', ''
    ) : html;
    await writeFile(path,page.replace('</head>','<meta name="lab-public-statistics" content="1">\n</head>'));
  }
}
