// Read only. Do not follow redirects or execute anything downloaded from either site.
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import catalog from '../../lab-catalog.js';
import { source, target } from './records.mjs';

const root = '/chameleonjp_lab/';
const games = JSON.parse(await readFile(new URL('games.json', import.meta.url), 'utf8'));
const files = ['index.html', 'style.css', 'languages.mjs', 'page.mjs', 'records.mjs', 'indexed.mjs', 'pending.mjs'];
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

export function inventory(rows) {
  const urls = new Set();
  for (const row of rows) {
    if (row.is_active !== true) throw Error('unexpected inactive row');
    urls.add(catalog.withVerifiedPlayUrl({ url: row.game_url }).url);
  }
  // Different modes share a game. Include the separately published game even before listing.
  urls.add(source + '/porch_pirate/');
  const expected = new Set(games.map(([slug]) => source + '/' + slug + '/'));
  if (expected.size !== games.length || urls.size !== games.length || [...urls].some(url => !expected.has(url))) {
    throw Error('catalog differs from games.json');
  }
  return urls.size;
}

export async function inspect(mode, read = readPublic, local = file => readFile(new URL(file, import.meta.url))) {
  if (!['before', 'after'].includes(mode)) throw Error('Specify before or after');
  const base = (mode === 'before' ? source : target) + root;
  const results = [];
  async function check(path, mime, compare) {
    const url = base + path;
    try {
      const { status, type, body } = await read(url);
      if (status !== 200) throw Error('HTTP ' + status);
      if (!mime.includes(type)) throw Error('unexpected content type');
      const detail = await compare(body);
      results.push({ url, ok: true, detail });
    } catch (error) {
      // No response bodies, query strings from redirects or local paths in the log.
      results.push({ url, ok: false, error: error.code || (error instanceof SyntaxError ? 'invalid JSON' : error.message) });
    }
  }
  await check('public-stats.json', ['application/json'], data => inventory(JSON.parse(data).games));
  for (const file of files) {
    const page = file === 'index.html';
    const mime = page ? ['text/html'] : file.endsWith('.css') ? ['text/css'] : ['text/javascript','application/javascript'];
    await check('records/' + (page ? '' : file), mime, async body => {
      const expected = await local(file);
      if (!expected.length || !body.equals(expected)) throw Error('different release');
      return 'identical';
    });
  }
  return { mode, utc: new Date().toISOString(), ok: results.every(r => r.ok), results };
}

if (import.meta.main) {
  const report = await inspect(process.argv[2]);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}
