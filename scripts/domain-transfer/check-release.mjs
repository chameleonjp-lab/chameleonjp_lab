// Read only. Do not follow redirects or execute anything downloaded from either site.
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import catalog from '../../lab-catalog.js';
import { source, target } from './records.mjs';

const root = '/chameleonjp_lab/';
const games = JSON.parse(await readFile(new URL('games.json', import.meta.url), 'utf8'));
const execute = promisify(execFile);

async function readPublic(url) {
  // All requests are built from fixed paths below. No curl config, redirects or cookies.
  const { stdout } = await execute('curl', ['-q', '--proto', '=https', '--silent', '--show-error',
    '--max-time', '25', '--max-filesize', '2097152', '--write-out', '\n%{http_code} %{content_type}', url],
    { encoding: 'buffer', maxBuffer: 2200000 });
  const end = stdout.lastIndexOf(10);
  const [status, type] = stdout.subarray(end + 1).toString().split(/[ ;]/);
  return { status: Number(status), type, body: stdout.subarray(0, end) };
}

export function inventory(rows, guide) {
  const porch = '/porch_pirate/';
  const key = url => url === target + porch ? source + porch : url;
  const urls = new Set();
  for (const row of rows) {
    if (row.is_active !== true) throw Error('unexpected inactive row');
    urls.add(key(catalog.withVerifiedPlayUrl({ url: row.game_url }).url));
  }
  // The guide links to Porch Pirate on its new host, even from the old directory.
  const links = [...guide.matchAll(/<a itemprop="url" href="([^"]+)"/g)].map(m => m[1] === target + porch ? source + porch : source + m[1]);
  if (links.length !== urls.size || new Set(links).size !== urls.size || links.some(url => !urls.has(url))) {
    throw Error('guide and active rows differ');
  }
  // Different modes share a game. Include the separately published game even before listing.
  urls.add(source + porch);
  const expected = new Set(games.map(([slug]) => source + '/' + slug + '/'));
  if (expected.size !== games.length || urls.size !== games.length || [...urls].some(url => !expected.has(url))) {
    throw Error('catalog differs from games.json');
  }
  return { activeRows: rows.length, listed: links.length, reviewed: urls.size };
}

export async function inspect(mode, read = readPublic) {
  if (!['before', 'after'].includes(mode)) throw Error('Specify before or after');
  const base = (mode === 'before' ? source : target) + root;
  async function get(path, mime) {
    const { status, type, body } = await read(base + path);
    if (status !== 200 || type !== mime) throw Error(path + ' unexpected HTTP status or type: ' + status);
    return body.toString('utf8');
  }
  const snapshot = await get('public-stats.json', 'application/json');
  const guide = await get('games.html', 'text/html');
  const { games: rows } = JSON.parse(snapshot);
  return { mode, base, utc: new Date().toISOString(), ...inventory(rows, guide) };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await inspect(process.argv[2]), null, 2));
  } catch (error) {
    console.error(error.code || (error instanceof SyntaxError ? 'invalid JSON' : error.message));
    process.exitCode = 1;
  }
}
