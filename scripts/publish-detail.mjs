import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {firstPages,digest} from '../ranking-files.mjs';
import {createReader, releaseUrl as readerRelease} from '../chameleol-ranking.js';
import {currentOrigin, customOrigin} from './public-origin.mjs';

export async function writeRanking(root,path,generated_at,data) {
  const sha256 = await digest([path,generated_at,data]);
  await writeFile(join(root,path),JSON.stringify(path.startsWith('boards/') ?
    {path,generated_at,tabs:data.tabs,sha256} : {path,generated_at,data,sha256}),{flag:'wx'});
}
const pick = (row,keys) => Object.fromEntries(keys.map(key=>[key,row[key]]));
const valid = n => Number.isSafeInteger(n) && n>=0;
export const countOnlyGames = new Set(['head_spinner','inu_to_amayadori','kubitori_hyakushou','usagi_no_hoshihiroi','irregular','santa_-flyingdisc','korenanda', '100m_hashigo', 'sruatnec', 'bonnoumekkyaku_joyanokane']);
const scoreFields = ['score_scale','score_decimals','score_order','score_unit','top_ranking_type',
  'score_label','first_score_label','best_score_label'];

export function publicRows(spec,rows) {
  const {slug,fields,args,key} = spec;
  if (!Array.isArray(rows) || rows.length>args.p_limit) throw Error('Bad page for '+slug);
  let last=0;
  return rows.map((row,i)=>{
    const rank=row.rank_no ?? row.rank;
    if (!Number.isSafeInteger(rank) || rank<1 || rank<last || typeof row.display_name!=='string' || !row.display_name.trim())
      throw Error('Bad rank for '+slug);
    last=rank;
    for (const field of fields) {
      if (field==='display_name') continue;
      const value=row[field];
      if (field==='has_more') {
        if(typeof value!=='boolean' || value!==rows[0].has_more || (value && rows.length!==args.p_limit)) throw Error('Bad cursor');
      } else if (slug==='ikagetto' && key!=='hall' && ['length_meters','weight_kg','elapsed_ms'].includes(field) && value===null) {
        continue;
      } else if (!Number.isSafeInteger(value)) throw Error('Bad field '+slug+'/'+field);
    }
    if ((slug==='medjedshin_ha_mamotteru' && (row.wave<1 || row.wave>40 || row.score<0)) ||
        (slug==='junglegym_onigokko' && (row.score<1 || row.score>1000)) ||
        (slug==='haken_no_santaclaus' && row.score<0) ||
        (slug==='inubo' && (rank>100 || row.value<(key==='time'?1:0))) ||
        (slug==='ikagetto' && (rank>i+1 || row.score<0 || row.score>(['fishing','hall'].includes(key)?80000:50000) ||
          (key==='hall' && (rank!==i+1 || row.length_meters!==50 || row.weight_kg<1 || row.weight_kg>45000 || row.elapsed_ms<0)))) ||
        (slug==='songen_wo_kakeyouka3_online' && key!=='best' && (row.record_points<0 || row.record_points>=10000 ||
          (key==='record' && (!row.match_count || row.wins+row.losses+row.draws!==row.match_count)))))
      throw Error('Invalid score for '+slug);
    return pick(row,fields);
  });
}

// Build only the public first pages. Never copy a release document, a private
// archive, a full upstream response or an arbitrary URL into the Pages bundle.
export async function chameleolPages(api,request) {
  const origin=process.env.LAB_PUBLIC_ORIGIN ?? currentOrigin;
  if (origin!==currentOrigin && origin!==customOrigin) throw Error('Invalid LAB_PUBLIC_ORIGIN');
  const release=origin+'/chameleol/release.json';
  const base=api+'/functions/v1/kamereoru';
  const response=await request(release,{redirect:'error',signal:AbortSignal.timeout(22000)});
  if(!response.ok) throw Error('Release unavailable');
  const raw=await response.json();
  if(raw.env!=='production' || raw.rankingApi?.replace(/\/$/,'')!==base) throw Error('Unexpected release');
  const manifest={env:'production',rankingApi:base,timeAttack:{available:raw.timeAttack?.available===true,
    rulesVersion:raw.timeAttack?.rulesVersion==='kamereoru-time-attack-rules-v3'?'kamereoru-time-attack-rules-v3':null}};
  const data={release:manifest};
  const reader=createReader(async (url,init)=>{
    // The browser reader runs without a window here. Reuse the verified
    // manifest for its local lookup, without fetching its fallback address.
    if(url===readerRelease) return {ok:true,json:async()=>manifest};
    if(!url.startsWith(base+'/')) throw Error('Unexpected ranking origin');
    const key=url.slice(base.length+1);
    const r=await request(url,{...init,signal:AbortSignal.timeout(22000),redirect:'error'});
    if(!r.ok) throw Error('Could not read '+key);
    const page=await r.json();
    if(key==='ranking?limit=100') {
      if(!valid(page.nameCount)) throw Error('Bad participant count');
      data['ranking?limit=1']={ok:true,nameCount:page.nameCount};
    }
    if(key.startsWith('time-attack-stats')) {
      data[key]=pick(page,['modeId','totalPlays','participantCount']);
    } else {
      const hall=key==='hall-of-fame', timed=key.startsWith('time-attack-ranking');
      const fields=hall?['ordinal','name','average']:timed?
        ['position','rank','name','elapsedCs','family','titleId','officialAt']:['position','rank','name','buildings','average'];
      data[key]={...pick(page,['ok','version','nextAfter','restarted',...(timed?['course','modeId','nameCount']:[])]),
        rows:page.rows.map(row=>pick(row,fields))};
    }
    return {ok:true,json:async()=>page};
  });
  await reader.rankingPage();
  await reader.hallOfFame();
  const settings=await reader.timeAttackSettings();
  if(settings.timeAttackAvailable) {
    const course=settings.allColorsAvailable?'all':'legacy';
    await reader.timeAttackStats(course);
    await reader.timeAttackPage(null,course);
  }
  return data;
}

export async function publishDetail(stage,api,key,request,document) {
  const {generated_at,games,stats}=document;
  const active=new Set(games.map(g=>g.game_slug));
  const get = async (path,args) => {
    const r=await request(new URL('/rest/v1/'+path,api),{
      method:args?'POST':'GET',headers:{apikey:key,'Content-Type':'application/json'},
      body:args?JSON.stringify(args):undefined,signal:AbortSignal.timeout(22000),redirect:'error'
    });
    if(!r.ok) throw Error('Public ranking export failed for '+path+' HTTP '+r.status);
    return r.json();
  };
  const metadata=await get('games?is_active=eq.true&select=game_slug,'+scoreFields.join(','));
  const rows=new Map(metadata.map(row=>[row.game_slug,pick(row,scoreFields)]));
  const details=games.filter(g=>!countOnlyGames.has(g.game_slug)).map(game=>{
    if(!rows.has(game.game_slug) || !/^https:\/\//.test(game.game_url)) throw Error('Missing active game');
    return {...game,...rows.get(game.game_slug)};
  });
  const counts={...stats};
  for(const slug of countOnlyGames) delete counts[slug];
  for (const slug of ['faitofuraito_normal','faitofuraito_easy']) if (active.has(slug)) {
    const [row]=await get('rpc/get_faitofuraito_play_stats_v1',{p_game_slug:slug});
    if(![row.total_play_count,row.player_count,row.unregistered_play_count].every(valid)) throw Error('Missing flight stats');
    counts[slug]=pick(row,['total_play_count','player_count','unregistered_play_count']);
  }
  await writeRanking(stage,'ranking-index.json',generated_at,{games:details,stats:counts});
  await mkdir(join(stage,'special'));
  const boards=new Map();
  const tasks=firstPages.filter(spec=>active.has(spec.slug));
  // Bound concurrent origin requests, independent of the number of viewers.
  async function run() {
    while(tasks.length) {
      const spec=tasks.shift();
      const page=publicRows(spec,await get('rpc/'+spec.name,spec.args));
      if(!boards.has(spec.slug)) boards.set(spec.slug,{});
      // The lookahead only controls the Next button. Do not publish its name.
      const peek = spec.args.p_limit === 101 || spec.args.p_limit === 51;
      if (peek && page.length === spec.args.p_limit) {
        page.pop();
        page[0].has_more=true;
      }
      boards.get(spec.slug)[spec.key]=page;
    }
  }
  await Promise.all([run(),run(),run()]);
  if(active.has('chameleol')) {
    const pages=await chameleolPages(api,request);
    pages.stats={ok:true,totalPlays:stats.chameleol.total_play_count,clearerCount:stats.chameleol.player_count};
    boards.set('chameleol',pages);
  }
  for (const [slug,data] of boards) await writeRanking(stage,'special/'+slug+'.json',generated_at,data);
}
