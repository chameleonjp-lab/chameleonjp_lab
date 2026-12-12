import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { inventory, inspect } from './check-release.mjs';
import { source, target } from './records.mjs';

const games = JSON.parse(await readFile(new URL('games.json', import.meta.url), 'utf8'));
const rows = games.filter(([slug]) => slug !== 'porch_pirate')
  .map(([slug]) => ({ game_url: source + '/' + slug + '/', is_active: true }));
const link = ([slug]) => '<a itemprop="url" href="/' + slug + '/">';
const guide = games.filter(([slug]) => slug !== 'porch_pirate').map(link).join('\n');
function fixture(url) {
  if (url.endsWith('/public-stats.json')) {
    return { status: 200, type: 'application/json', body: Buffer.from(JSON.stringify({ games: rows })) };
  }
  return { status: 200, type: 'text/html', body: Buffer.from(guide) };
}

test('compare the real catalog format, aliases, multiple modes, and unlisted game with the transfer list', () => {
  const changed = rows.map(r => ({ ...r, game_url: r.game_url.replace(source, target) }));
  changed.find(r => r.game_url.endsWith('/toraniyasashiku/')).game_url = 'https://chameleonjp.codeberg.page/torani_yasashiku/';
  assert.equal(inventory([...changed, changed[0]], guide).reviewed, games.length);
  const listed = [...rows, { game_url: target + '/porch_pirate/', is_active: true }];
  assert.equal(inventory(listed, guide + link(['porch_pirate'])).listed, games.length);
  const direct = guide + '<a itemprop="url" href="' + target + '/porch_pirate/">';
  assert.equal(inventory(listed, direct).listed, games.length);
  assert.throws(() => inventory(listed, direct.replace(target, target + '.invalid')));
  assert.throws(() => inventory([...rows.slice(1), rows[1]], guide));
  assert.throws(() => inventory(rows, guide.replace('/toraniyasashiku/', '/sainome/')));
  assert.throws(() => inventory(rows, guide.replace('/toraniyasashiku/', 'https://elsewhere.invalid/')));
  assert.throws(() => inventory([...rows, { game_url: target + '/other/', is_active: true }], guide + link(['other'])));
});

test('never use a redirected or unavailable catalog as proof of a successful release', async () => {
  for (const [mode, origin] of [['before', source], ['after', target]]) {
    const seen = [];
    const result = await inspect(mode, url => { seen.push(url); return fixture(url); });
    assert.equal(result.reviewed, games.length);
    assert.deepEqual(seen, ['public-stats.json', 'games.html'].map(path => origin + '/chameleonjp_lab/' + path));
    for (const patch of [{status:302}, {status:404}, {type:'text/html'}, {body:Buffer.from('bad')}]) {
      await assert.rejects(inspect(mode, url => ({ ...fixture(url), ...patch })));
    }
  }
  await assert.rejects(inspect('unknown', fixture));
});
