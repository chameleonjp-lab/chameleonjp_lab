import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { inventory, inspect } from './check-release.mjs';
import { source, target } from './records.mjs';

const games = JSON.parse(await readFile(new URL('games.json', import.meta.url), 'utf8'));
const rows = games.filter(([slug]) => slug !== 'porch_pirate')
  .map(([slug]) => ({ game_url: source + '/' + slug + '/', is_active: true }));
const bytes = name => Buffer.from('fixture-' + name);
function fixture(url) {
  const name = url.split('/').at(-1) || 'index.html';
  if (name === 'public-stats.json') {
    return { status: 200, type: 'application/json', body: Buffer.from(JSON.stringify({ games: rows })) };
  }
  const type = name === 'index.html' ? 'text/html' : name === 'style.css' ? 'text/css' : 'text/javascript';
  return { status: 200, type, body: bytes(name) };
}

test('all catalog modes resolve to the reviewed games, including aliases and the early release', () => {
  const changed = rows.map(r => ({ ...r, game_url: r.game_url.replace(source, target) }));
  changed.find(r => r.game_url.endsWith('/toraniyasashiku/')).game_url = 'https://chameleonjp.codeberg.page/torani_yasashiku/';
  assert.equal(inventory([...changed, changed[0]]), games.length);
  assert.equal(inventory([...rows, { game_url: target + '/porch_pirate/', is_active: true }]), games.length);
  assert.throws(() => inventory([...rows.slice(1), rows[1]]));
  assert.throws(() => inventory([...rows, { game_url: target + '/other/', is_active: true }]));
});

test('compare all transfer files at exactly one origin and refuse stale or unavailable releases', async () => {
  for (const [mode, origin] of [['before', source], ['after', target]]) {
    const good = await inspect(mode, fixture, bytes);
    assert(good.ok);
    assert.equal(good.results.length, 8);
    assert(good.results.every(r => new URL(r.url).origin === origin));
    for (const patch of [{status:302}, {status:404}, {type:'text/html'}, {body:bytes('old')}]) {
      const seen = [];
      const result = await inspect(mode, url => {
        seen.push(url);
        return url.endsWith('/pending.mjs') ? { ...fixture(url), ...patch } : fixture(url);
      }, bytes);
      assert(!result.ok);
      assert.equal(result.results.filter(r => !r.ok).length, 1);
      assert.deepEqual(seen, good.results.map(r => r.url));
    }
  }
  await assert.rejects(inspect('unknown', fixture, bytes));
});
