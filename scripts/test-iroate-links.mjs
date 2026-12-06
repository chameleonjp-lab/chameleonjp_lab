#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const IROATE_URL = 'https://chameleonjp-lab.github.io/iroate/';
export const OLD_IROATE_URL = 'https://chameleonjp.codeberg.page/iroate/';

// Data fingerprints from main 419e25e68f3ee57f9e9d5030106d3fa418c43435. Only the
// exact Iroate URL is normalized; every other URL and field stays covered.
// The Chameleol, Inubo, Ikagetto, Jungle Gym Tag and Medjed additions were checked against every prior catalog row.
// The Medjed URL casing change and the verified Songen 3 Online addition are included.
// The Galaxy Shark and grouped Sabasaba entries were checked against every prior catalog row.
// The Spellweaver entry was checked against every prior catalog row.
// The two Elevator Jump modes were added after checking every prior catalog row.
// The Liquid Reversi addition and Japanese title rename were checked against every prior catalog row.
// Literal fingerprints keep this check usable in a shallow checkout.
const baseline = {
  'catalog/games.json': { hash: '8059b5ad9f4f11b50ee43057bfdf059c060e1b7267b5e37a869cef7a4260afe2', occurrences: 2 },
  'index.html': { hash: '1ab853ad8f8a292d121c87febfbe5a03cde3656dac65cb30f5a4940d4d857f5a', occurrences: 2 },
  'ranking.html': { hash: 'a9dbaebc3b651c8d3212f164a3a67d10a62ed80de0599b340f7c8ed30e56f23e', occurrences: 4 }
};

function inlineArray(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.ok(markerIndex >= 0, `Missing fallback catalog: ${marker}`);
  const start = source.indexOf('[', markerIndex);
  const end = source.indexOf('\n];', start);
  assert.ok(start >= 0 && end > start, `Incomplete fallback catalog: ${marker}`);
  return JSON.parse(source.slice(start, end + 2));
}

export function loadLinkSources() {
  return Object.entries(baseline).map(([file, expected]) => {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const data = file.endsWith('.json') ? JSON.parse(source)
      : inlineArray(source, file === 'index.html' ? 'let GAMES =' : 'const GAME_PAGES =');
    return { file, source, data, expected };
  });
}

function checkLink(record, urlKey, shareKey, label) {
  assert.equal(record[urlKey], IROATE_URL, `${label}: play URL`);
  const share = record[shareKey];
  assert.equal(typeof share, 'string', `${label}: share text`);
  assert.equal(share.split(/\\n|\n/).at(-1), IROATE_URL, `${label}: share URL`);
  assert.equal(share.split(IROATE_URL).length - 1, 1, `${label}: one canonical share URL`);
}

function checkScore(record, snakeCase, label) {
  const keys = snakeCase
    ? ['score_order', 'score_scale', 'score_decimals']
    : ['scoreOrder', 'scoreScale', 'scoreDecimals'];
  assert.deepEqual(keys.map(key => record[key]), ['asc', 100, 2], `${label}: unchanged time score contract`);
}

export function validateIroateLinks() {
  const sources = loadLinkSources();
  for (const { file, source, data, expected } of sources) {
    assert.ok(!source.includes(OLD_IROATE_URL), `${file}: retired Iroate URL remains`);
    assert.equal(source.split(IROATE_URL).length - 1, expected.occurrences, `${file}: canonical URL occurrences`);
    const normalized = JSON.stringify(data)
      .replaceAll(OLD_IROATE_URL, '<IROATE_URL>')
      .replaceAll(IROATE_URL, '<IROATE_URL>');
    assert.equal(createHash('sha256').update(normalized).digest('hex'), expected.hash,
      `${file}: non-URL fields or other games changed from the pinned baseline`);
  }

  const game = sources[0].data.games.find(row => row.game_slug === 'iroate');
  assert.ok(game, 'Iroate remains in the catalog');
  checkLink(game, 'game_url', 'share_text', 'catalog');
  checkScore(game, true, 'catalog');

  const card = sources[1].data.find(row => row.slug === 'iroate');
  assert.ok(card, 'Iroate remains in the list fallback');
  checkLink(card, 'url', 'shareText', 'list fallback');
  checkScore(card, false, 'list fallback');
  assert.equal(card.detailSlug, 'iroate');
  assert.equal(card.rankingSlug, 'iroate');
  assert.deepEqual(card.statsSlugs, ['iroate']);

  const page = sources[2].data.find(row => row.pageSlug === 'iroate');
  assert.ok(page, 'Iroate remains in the ranking fallback');
  checkLink(page, 'url', 'shareText', 'ranking page fallback');
  assert.equal(page.difficulties.length, 1);
  const difficulty = page.difficulties[0];
  assert.equal(difficulty.slug, 'iroate');
  checkLink(difficulty, 'url', 'shareText', 'ranking entry fallback');
  checkScore(difficulty, false, 'ranking entry fallback');
  return sources;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  validateIroateLinks();
  console.log('Iroate URL regression checks passed: catalog, both fallbacks, shares, asc/100/2, and all baseline fields.');
}
