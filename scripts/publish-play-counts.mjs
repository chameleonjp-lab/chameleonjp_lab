import { readFile, writeFile } from 'node:fs/promises';

const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const host = page.match(/const SUPABASE_URL = "([^"]+)"/)[1];
const key = page.match(/const SUPABASE_PUBLISHABLE_KEY = "([^"]+)"/)[1];
const count = n => Number.isSafeInteger(n) && n >= 0;
const stamp = new Date();
async function readRpc(name, args) {
  const response = await fetch(new URL('/rest/v1/rpc/' + name, host), {
    method: args ? 'POST' : 'GET',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: args && JSON.stringify(args), redirect: 'error', signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(name + ' returned ' + response.status);
  return response.json();
}

const [summaryRows, modes, liquidRows] = await Promise.all([
  readRpc('lab_play_summary_v1'), readRpc('lab_monthly_game_plays_v1', {}),
  readRpc('get_game_play_stats', { p_game_slug: 'liquid_reversi' })
]);
const day = t => Math.floor((Number(t) + 9 * 3600000) / 86400000);
if (day(Date.now()) !== day(stamp)) throw new Error('Tokyo date changed while reading');
const fields = ['total_plays', 'ranked_players', 'today_plays', 'last_7_plays', 'last_30_plays'];
if (!Array.isArray(summaryRows) || summaryRows.length !== 1 ||
    !fields.every(k => count(summaryRows[0]?.[k]))) throw new Error('Invalid summary');
if (!Array.isArray(modes) || !modes.every(r => typeof r?.game_slug === 'string' &&
    /^[a-z0-9_-]+$/.test(r.game_slug) && count(r.play_count)) ||
    new Set(modes.map(r => r.game_slug)).size !== modes.length) throw new Error('Invalid monthly counts');
if (!Array.isArray(liquidRows) || liquidRows.length !== 1 || !count(liquidRows[0]?.total_play_count)) {
  throw new Error('Invalid Liquid Reversi count');
}
const snapshot = { version: 1, asOf: stamp.toISOString(),
  summary: Object.fromEntries(fields.map(k => [k, summaryRows[0][k]])),
  monthly: modes.map(({ game_slug, play_count }) => ({ game_slug, play_count })),
  liquid: liquidRows[0].total_play_count };
await writeFile(process.argv[2], JSON.stringify(snapshot) + '\n');
