// Only these first pages can be requested from Pages. Further offsets use the
// existing, paged public API. Keep the game's sort order and tie ranks.
const modes = [
  ['junglegym_onigokko','junglegym_board_v1','p_mode',['normal','hard','oni_hard'],'rank display_name score'],
  ['medjedshin_ha_mamotteru','medjed_board_v1',null,['default'],'rank display_name score wave'],
  ['haken_no_santaclaus','santa_ranking_page_v1',null,['default'],'rank_no display_name score'],
  ['otoshidama_chinchiro','chinchiro_board_v1','p_metric',['rounds','streak','single','winnings','loss','net']],
  ['songen_wo_kakeyouka3_online','songen3_online_board_v1','p_tab',['best','record','points']],
  ['ikagetto','ikagetto_board_page_v3','p_mode',['fishing','butcher','cooking'],
    'rank display_name score length_meters weight_kg elapsed_ms has_more'],
  ['ikagetto','ikagetto_hall_of_fame_v1',null,['hall'],
    'rank display_name score length_meters weight_kg elapsed_ms has_more'],
  ['inubo','inubo_ranking_board','p_metric',['total','time'],'rank display_name value']
];

export const firstPages = modes.flatMap(([slug,name,param,keys,fields]) => keys.map(key => {
  const limit = slug === 'songen_wo_kakeyouka3_online' ? 51 : ['ikagetto','inubo'].includes(slug) ? 100 : 101;
  const args = slug === 'inubo'
    ? {p_course_id:'park',p_course_version:'park-5',p_rules_version:'rules-freestyle-3'}
    : {p_offset:0};
  if (param) args[param] = key;
  args.p_limit = limit;
  if (name==='songen3_online_board_v1') fields='rank display_name '+({
    best:'best_score', record:'match_count wins losses draws record_points', points:'record_points total_score songen_points'
  })[key];
  if (name==='chinchiro_board_v1') fields='rank_no display_name '+({
    rounds:'wins losses draws',streak:'streak',single:'single_win',winnings:'winnings',loss:'loss_money',net:'settlement'
  })[key];
  return {slug,name,key,args,fields:fields.split(' ')};
}));

export async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}

const files = new Map();
const prefix = 'chameleonjp_lab:public-ranking:1:';
const maxAge = 6 * 3600_000;
const publishedFreshness = 3 * 3600_000;
const savedDates = new Map();
const retrySoon = new Set();
function displayStatus() {
  const target = document.getElementById('ranking-saved');
  if (!target) return;
  target.hidden = !savedDates.size;
  const lang = document.documentElement.lang || 'ja';
  const labels = {ja:'前回の順位を表示中',en:'Showing saved rankings',es:'Clasificación guardada',
    'pt-BR':'Classificação salva','zh-Hans':'正在显示上次的排名',fr:'Classement enregistré',
    de:'Gespeicherte Rangliste',ko:'이전 순위 표시 중',ru:'Сохранённый рейтинг',it:'Classifica salvata',
    'zh-Hant':'正在顯示上次的排名',id:'Peringkat tersimpan',tr:'Kayıtlı sıralama',
    vi:'Bảng xếp hạng đã lưu',th:'กำลังแสดงอันดับที่บันทึกไว้'};
  target.textContent = savedDates.size ? (labels[lang] || labels.en) + ' · ' +
    new Date(Math.min(...savedDates.values())).toLocaleString(lang) : '';
}

async function verify(path,doc) {
  if (path.startsWith('boards/') && doc) doc.data={generated_at:doc.generated_at,tabs:doc.tabs};
  if (!doc || doc.path !== path || typeof doc.generated_at !== 'string' ||
      !Number.isFinite(Date.parse(doc.generated_at)) || Date.parse(doc.generated_at) > Date.now()+60000 ||
      !doc.data || await digest([path,doc.generated_at,doc.data]) !== doc.sha256) throw Error('Invalid ranking file');
  return doc;
}
async function retrieve(path,entry) {
  const key = prefix + path;
  let saved = entry.current;
  if (!saved) {
    try { saved = await verify(path,JSON.parse(sessionStorage.getItem(key))); } catch {}
  }
  try {
    const response = await fetch('./'+path, {cache:'no-cache',credentials:'omit',redirect:'error',
      signal:AbortSignal.timeout(8000)});
    // A withdrawn file is different from a busy origin. Forget both copies so
    // even a subsequent network failure cannot bring its contents back.
    if ([401,403,404,410].includes(response.status)) {
      saved = entry.current = undefined;
      try { sessionStorage.removeItem(key); } catch {}
      savedDates.delete(path);
      retrySoon.delete(path);
      displayStatus();
      throw Object.assign(Error('Ranking no longer available'),{withdrawn:true});
    }
    if (!response.ok) throw Error('Ranking unavailable');
    const fresh = await verify(path,await response.json());
    if (saved && Date.parse(fresh.generated_at) < Date.parse(saved.generated_at)) throw Error('Older ranking file');
    try { sessionStorage.setItem(key,JSON.stringify(fresh)); } catch {}
    retrySoon.delete(path);
    const publishedAt = Date.parse(fresh.generated_at);
    if (Date.now()-publishedAt > publishedFreshness) savedDates.set(path,publishedAt);
    else savedDates.delete(path);
    displayStatus();
    return fresh;
  } catch (error) {
    if (!saved || Date.now()-Date.parse(saved.generated_at) > maxAge) throw error;
    retrySoon.add(path);
    savedDates.set(path,Date.parse(saved.generated_at));
    displayStatus();
    return saved;
  }
}

export function file(path) {
  if (!/^(?:ranking-index|boards\/[a-z0-9_]+|special\/[a-z0-9_]+)\.json$/.test(path)) throw Error('Invalid ranking path');
  let entry = files.get(path);
  if (!entry) { entry = {}; files.set(path,entry); }
  if (!entry.pending && (!entry.current || Date.now() >= entry.checkAt)) {
    entry.pending = retrieve(path,entry).then(doc=>{
      entry.current = doc;
      entry.checkAt = Date.now()+(retrySoon.has(path) ? 5000 : 110000);
      return doc.data;
    }).finally(()=>{entry.pending = null;});
  }
  return entry.pending ?? Promise.resolve(entry.current.data);
}

export const directory = () => file('ranking-index.json');
export const board = slug => file('boards/'+slug+'.json');
export const special = slug => file('special/'+slug+'.json');
const counters = new Map([
  ['junglegym_stats_v1','junglegym_onigokko'],['medjed_stats_v1','medjedshin_ha_mamotteru'],
  ['santa_play_stats_v1','haken_no_santaclaus'],['songen3_online_stats_v1','songen_wo_kakeyouka3_online'],
  ['ikagetto_stats_v1','ikagetto'],['get_game_play_stats','otoshidama_chinchiro']
]);

export async function dedicated(name,args) {
  const slug = counters.get(name);
  if (slug) {
    const stats = (await directory()).stats[slug];
    if (!stats) throw Error('Missing statistics');
    return [stats];
  }
  const spec = firstPages.find(item => item.name === name && Object.keys(args).length === Object.keys(item.args).length &&
    Object.entries(item.args).every(([key,value]) => args[key] === value));
  if (!spec) throw Error('Unsupported first page');
  const page = (await special(spec.slug))[spec.key];
  if (!page) throw Error('Missing ranking');
  return page;
}
