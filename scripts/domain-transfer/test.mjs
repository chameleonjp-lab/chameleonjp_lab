import assert from 'node:assert/strict';
import test from 'node:test';
import { source, target, availability, collect, describe, decode, encode, records, indexedRecords, restore, limit } from './records.mjs';
import { sample, seed } from './fixtures.mjs';
import { readFileSync } from 'node:fs';
import { inspectQueues, games } from './pending.mjs';
import { titles, languages } from './languages.mjs';

function store(rows = {}) {
  const data = new Map(Object.entries(rows));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, v) => data.set(key, v) };
}
const key = (id) => records.find((r) => r.id === id).key;
const all = collect(store(seed)).entries;
test('only recognized slots, no private or pending reads, round trip and repeat', () => {
  const old = store(seed),
    next = store();
  const read = new Set();
  const { entries, skipped } = collect({
    getItem(k) {
      read.add(k);
      return old.getItem(k);
    },
  });
  assert.deepEqual(skipped, []);
  assert.equal(entries.length, 58);
  assert.deepEqual(new Set(entries.map((r) => r.id)), new Set(Object.keys(sample)));
  assert.deepEqual(new Set(records.map((r) => r.key)).size, 58);
  for (const [k, v] of Object.entries(seed)) if (v.startsWith('private-')) assert(!read.has(k));
  const file = encode(entries);
  assert(!file.includes('private-'));
  assert(restore(next, decode(file)).every((r) => r.saved));
  assert.deepEqual(collect(next).entries, entries);
  assert(restore(next, entries).every((r) => !r.saved));
  assert.deepEqual(Object.fromEntries(old.data), seed);
  assert.equal(JSON.parse(next.getItem(key('kakomare'))).profile.name, '');
  assert.equal(next.data.size, 58);
});
test('aliases and negative scores survive. Any existing bytes, including damaged saves, block replacement', () => {
  const old = store({
    clockwise_othello_proto_beta_unlocked_v1: '1',
    torani_yasashiku_high_dom_v7: '41',
    torani_yasashiku_high_score: '34',
    [key('baseball')]: '-2500',
  });
  const { entries } = collect(old);
  assert.deepEqual(Object.fromEntries(entries.map((e) => [e.id, e.data])), {
    'rotation-beta': 1,
    tiger: 41,
    baseball: -2500,
  });
  const next = store({
    [key('baseball')]: '',
    'kakomare-save-v2': 'damaged',
    clockwise_othello_proto_beta_unlocked_v1: '1',
  });
  assert.deepEqual(
    restore(next, entries).map((r) => r.saved),
    [false, false, true],
  );
  assert.equal(next.getItem(key('baseball')), '');
  assert(!restore(next, [all[0]])[0].saved);
  assert.equal(next.getItem(key('kakomare')), null);
});
test('read errors, unknown bytes and partial failures are explicit. Retry fills missing slots only', () => {
  const old = store({ [key('one')]: 'bad', [key('time')]: '0', [key('rain')]: 'false' });
  const failure = () => {
    throw new Error('blocked');
  };
  const report = collect({ getItem: (k) => (k === key('kakomare') ? failure() : old.getItem(k)) });
  assert.equal(report.skipped.length, 3);
  assert.deepEqual(report.entries, [{ id: 'time', data: 0 }]);
  const next = store();
  assert(availability({ getItem: failure }, all[0]));
  assert(restore({ ...next, setItem: () => {} }, all).every((r) => !r.saved));
  const first = restore(
    { ...next, setItem: (k, v) => (k === key('time') ? failure() : next.setItem(k, v)) },
    all,
  );
  assert.equal(first.filter((x) => !x.saved).length, 1);
  assert.equal(restore(next, all).filter((x) => x.saved).length, 1);
});
test('reject whole malformed files before the first write', () => {
  const next = store();
  const file = encode(all);
  for (const bad of [
    '',
    file.slice(0, -1),
    'x'.repeat(limit + 1),
    file.replace('github.io', 'example.com'),
    file.replace('"parts":125', '"parts":1,"parts":125'),
    file.replace('"parts":125', '"__proto__":{},"parts":125'),
    file.replace('"core-health":3', '"core-health":4'),
    file.replace('"endless"', '"stage-6"'),
    file.replace('"needle":20', '"auth":20'),
    file.replace('"scoreInt":400', '"scoreInt":null'),
    file.replace('"bestRank":"A"', '"bestRank":"unknown"'),
  ])
    assert.throws(() => decode(bad));
  for (const bad of [
    { id: '__proto__', data: 1 },
    { id: 'rain', data: '4' },
    { id: 'take', data: 801 },
    { id: 'one', data: -1 },
    { id: 'timing', data: 0 },
    { id: 'jungle', data: { normal: 1, other: 5 } },
    { id: 'rotation-beta', data: 2 },
    { id: 'water', data: sample.water },
    { id: 'baseball', data: 1, token: 'no' },
    all[0],
  ]) {
    assert.throws(() => restore(next, [all[0], bad]));
  }
  assert.equal(next.data.size, 0);
});

test('Maron shows the played wave and score separately, preserving its stored ranking number', () => {
  const record = all.find((row) => row.id === 'maron');
  assert.equal(describe(record).detail, '第12波、412点');
  assert.equal(describe({ id: 'maron', data: 310_012_345 }).detail, '全クリア、12345点');
  const next = store();
  restore(next, [record]);
  assert.equal(next.getItem(key('maron')), '120000412');
});

test('rollback copies only empty slots and enforces file origin', () => {
  const file = encode(all, target);
  assert.throws(() => decode(file, source));
  assert.throws(() => decode(encode(all), target));
  assert.throws(() => encode(all, 'https://chameleonjp.com.example'));
  const old = store({ 'paripari.best': '1000' });
  const result = restore(old, decode(file, target));
  assert.equal(result.filter((r) => r.saved).length, 57);
  assert.equal(old.getItem('paripari.best'), '1000');
});
test('separate progress from identity, decks, tickets, previous rules and pending submissions', () => {
  const data = {
    ...seed,
    'grid-signal-arena-save-v1': JSON.stringify({
      version: 1, folders: ['private-deck'], records: { highScore: 1234, bestWave: 2 },
    }),
  };
  const { entries } = collect(store(data));
  assert.deepEqual(entries.find((e) => e.id === 'masumen').data, { highScore: 1234, bestWave: 5 });
  assert(!encode(entries).includes('private-'));
  assert(availability(store({ 'grid-signal-arena-save-v1': '{}' }), { id: 'masumen' }));
  for (const [id, patch] of [
    ['ikagetto', { attemptCount: 10 }], ['sainome', { ticket: 'no' }],
    ['hanabin', { bestRuleVersion: 'unknown' }], ['sabasaba', { normal: 'no' }],
    ['masumen', { bestWave: -1 }],
  ]) {
    const entry = entries.find((e) => e.id === id);
    assert.throws(() => encode([{ id, data: { ...entry.data, ...patch } }]));
  }
});

test('IndexedDB data never enters localStorage and never contains player IDs or arbitrary flags', () => {
  const next = store();
  const anonymous = { id: 'chameleon', data: { buildings: 24, rankAverage: 9713 } };
  assert.deepEqual(decode(encode([anonymous])), [anonymous]);
  assert.throws(() => restore(next, [all[0], anonymous]));
  assert.equal(next.data.size, 0);
  for (const bad of [
    { ...anonymous, data: { ...anonymous.data, playId: 'blocked' } },
    { ...anonymous, data: { ...anonymous.data, buildings: 51 } },
    { ...anonymous, data: { ...anonymous.data, rankAverage: 10001 } },
    { id: 'time-attack-1', data: -2 },
    { id: 'brightness', data: { arbitrary: true } },
  ]) assert.throws(() => encode([bad]));
});

test('Porch Pirate v4, v5 and v6 transfer progress, including purchases, but not the sound setting', () => {
  const slot = 'porch-paint-trap:v1';
  for (const [raw, clean] of [
    [[6, 12, 0, 6550, 64, 0, 0], [6, 12, 0, 6550, 0, 0, 0]],
    [[6, 22, 600, 8888, 17279, 127, 7, 22], [6, 22, 600, 8888, 17215, 127, 7, 22]],
    [[5, 7, 1234, 567, 64, 1, 0], [5, 7, 1234, 567, 0, 1, 0]],
    [[5, 9, 4000, 5200, 85, 65, 7], [5, 9, 4000, 5200, 21, 65, 7]],
    [[5, 100000, 1e9, 1e9, 17279, 127, 6, 1e9], [5, 100000, 1e9, 1e9, 17215, 127, 6, 1e9]],
    [[4, 1, 0, 0, 0], [4, 1, 0, 0, 0]],
    [[4, 18, 2400, 7000, 127], [4, 18, 2400, 7000, 63]],
    [[4, 100000, 1e9, 1e9, 17279, 1e9], [4, 100000, 1e9, 1e9, 17215, 1e9]],
  ]) {
    const old = store({ [slot]: JSON.stringify(raw) });
    const { entries, skipped } = collect(old);
    assert.deepEqual(skipped, []);
    assert.deepEqual(entries, [{ id: 'porch-pirate', data: clean }]);
    assert.equal(describe(entries[0]).title, '置き配トラップ');
    const next = store();
    assert(restore(next, decode(encode(entries)))[0].saved);
    assert.equal(next.getItem(slot), JSON.stringify(clean));
    assert.deepEqual(collect(next).entries, entries);
    assert.equal(old.getItem(slot), JSON.stringify(raw));
    for (const existing of ['', 'corrupt', '[5,3,250,10,3]', '[4,1,0,0,0]']) {
      const occupied = store({ [slot]: existing });
      assert(!restore(occupied, entries)[0].saved);
      assert.equal(occupied.getItem(slot), existing);
    }
  }
});

test('reject malformed or future Porch Pirate records without truncating values or overwriting data', () => {
  const slot = 'porch-paint-trap:v1';
  for (const data of [
    [6,11,0,0,0,0,0], [6,12,0,0,0,0,1], [6,12,0,0,0,1,2], [6,12,0,0,0,128,0],
    [6,12,0,0,0], [7,12,0,0,0,1,1], [6,12,0,0,0,-1,1], [6,12,0,0,0,0,0,1e9+1],
    [5,1,0,0,0,0,0], [5,1,0,0,0,128,7], [5,1,0,0,0,1,2], [5,1,0,0,0,1,33],
    [5,1,0,0,0,1,1,1e9+1], [5,1,0,0,0,1,-1], [5,1,0,0,0,1,1,1,1], [6,1,0,0,0,1,1],
    [5,1,0,0,0], [4,0,0,0,0], [4,100001,0,0,0], [4,1,1.5,0,0], [4,1,1e9+1,0,0],
    [4,1,0,-1,0], [4,1,0,0,17280], [4,1,0,0,4294967296], [4,1,0,0,-1],
    [4,1,0,0,0,1e9+1], [4,1,0,0,'0'], [4,1,0,0], [4,1,0,0,0,1,'name'], null, {v:3},
  ]) {
    const current = store({ [slot]: JSON.stringify(data) });
    assert.deepEqual(collect(current), { entries: [], skipped: ['置き配トラップ'] });
    const next = store();
    assert.throws(() => restore(next, [all[0], { id: 'porch-pirate', data }]));
    assert.equal(next.data.size, 0);
  }
  assert.throws(() => encode([{ id: 'porch-pirate', data: [4,1,0,0,64] }]));
});

test('new game slots are usable without names, settings, network tickets or replays', () => {
  const next = store();
  const rows = collect(store(seed)).entries;
  assert.equal(rows.length, 58);
  assert(!encode(rows).includes('private-'));
  assert(restore(next, rows).every((r) => r.saved));
  const read = (id) => JSON.parse(next.getItem(key(id)));
  assert.deepEqual(read('mojisu-best'), { best: 425 });
  assert.deepEqual(read('takkeu-best'), { version: 1, bestScore: 80 });
  assert.equal(next.getItem('tsunawataru.v1.bestCm'), '12345');
  assert.equal(next.getItem('bekutoru_last_stage_key_v9'), 'stage_004');
  assert.equal(read('inubo-time-3').entry.recordCs, 3245);
  assert.equal(read('inubo-time-3').replay, null);
  assert.equal(read('santa-best').result.finalScore, 3069);
  assert.deepEqual(read('santa-best').result.receipts, []);
  assert(!JSON.stringify([...next.data]).includes('private-'));
  assert.deepEqual(collect(next).entries, rows);
  assert.equal(restore(next, rows).filter((r) => r.saved).length, 0);
});

test('mixed settings without a record do not invent a best or overwrite preferences', () => {
  const existing = store({
    'mojisu-settings-v1': '{"mute":true}',
    'takkeu.preferences.v1': '{"version":1,"bestScore":0}',
  });
  const report = collect(existing);
  assert.deepEqual(report, { entries: [{ id: 'takkeu-best', data: 0 }], skipped: [] });
  assert(!restore(existing, [{ id: 'mojisu-best', data: 54 }])[0].saved);
  for (const [id, data] of [
    ['elevator-hard', 6301],
    ['elevator-intro', 1],
    ['tsuna-distance', -1],
    ['tsuna-lesson', true],
    ['mojisu-best', { best: 25, name: 'private-name' }],
    ['mojisu-lesson', ['complete', 'other']],
    ['inubo-stamps', { shiba: { park: 'bad' } }],
    ['inubo-stamps', JSON.parse('{"__proto__":{"park":true}}')],
    ['inubo-time-2', sample['inubo-score-2']],
    ['bekutoru-last', 'stage_012'],
    ['bekutoru-bag', ['stage_008', 'stage_008']],
    ['santa-best', sample['santa-best']],
  ])
    assert.throws(() => encode([{ id, data }]), id);
});

function receiptStore(rows) {
  const keys = Object.keys(rows);
  return {
    length: keys.length,
    key: (i) => keys[i],
    getItem(k) {
      assert(!k.startsWith('secret-'));
      return JSON.stringify(rows[k]) ?? null;
    },
  };
}

const noDbs = { databases: async () => [] };
test('fixed game names and transfer coverage match the published list', () => {
  const catalog = JSON.parse(readFileSync(new URL('games.json', import.meta.url)));
  assert.deepEqual(
    [...games],
    catalog.map(([slug, name]) => [slug, name]),
  );
  const covered = new Set([...records, ...indexedRecords].map((r) => r.title.split('　')[0]));
  assert.equal(covered.size, 38);
  for (const name of covered) assert([...games.values()].includes(name), name);
  for (const name of games.values()) {
    const row = titles.find((t) => t[0] === name);
    assert.equal(row?.length, 15, name);
    assert(row.every(Boolean), name);
  }
  assert(languages.every((l) => l.pending && l.unknown && l.clear && l.scope && l.reminder));
});
test('flag a game once, never reveal a receipt or read unrelated values', async () => {
  const storage = receiptStore({
    'secret-room': 'private-secret',
    'chameleonjp-lab:play-start:v1:private-1': { slug: 'koroshine' },
    'chameleonjp-lab:play-start-retained:v2:private-1': { slug: 'koroshine' },
    'chameleonjp-lab:play-start-batch-ingress:v2:private-2': { slug: 'suiteki_catch' },
    'koroshine:score-pending:v1:private-1': { state: 'sending' },
    'inubo:v1:rankingOutbox': { private: { startAcked: true, finish: {}, finishAcked: false } },
    'takkeu.ranking.pending.v1.entry.v2.private-3': { score: 22 },
    songen_score_receipts_v1: { private: { status: 'failed' } },
    'johba_score_receipt_v1:private-1': { status: 'failed' },
    'liquid-reversi:pending-start:private-1': {},
    'elevator-jump:lab:1:finish:private': { status: 'pending' },
    'haken-no-santaclaus:v1:outbox/result/private': { name: 'private-user' },
    'hima-start-handoff:v1:private': {},
  });
  const report = await inspectQueues(storage, noDbs);
  assert.deepEqual(report, {
    games: [...games.keys()].filter((slug) =>
      [
        'koroshine',
        'suitekicatch',
        'inubo',
        'takkeu',
        'songen_wo_kakeyouka',
        'johba',
        'liquid_reversi',
        'elevator_jump',
        'haken_no_santaclaus',
        'himatubushi',
      ].includes(slug),
    ),
    incomplete: false,
  });
  assert(!JSON.stringify(report).includes('private'));
});
test('completed receipts, empty queues and retry clocks do not prompt a resend', async () => {
  assert.deepEqual(
    await inspectQueues(
      receiptStore({
        'koroshine:score-pending:v1:1': { state: 'submitted' },
        'inubo:v1:rankingOutbox': {
          a: { startAcked: true },
          b: { startAcked: true, finish: {}, finishAcked: true },
        },
        songen_wo_kakeyouka2_receipts_v2: [{ status: 'sent' }],
        songen_score_receipts_v1: { a: { status: 'sent' } },
        'kanijan:pending-result:v1:1': { status: 'sent' },
        'kanijan:pending-result:v1:2': { status: 'excluded' },
        'toremeshi:receipts:v1:1': { eligible: false },
        'saisupi.pending-submissions.v1:1': { acknowledged: true },
        'tomatooku:anonymous-start-batch:v1:1': { status: 'confirmed' },
        'takkeu.ranking.pending.v1.index.v2': ['old'],
        'tomatooku:anonymous-start-batch:v1:last-accepted-at': 5555,
        'liquid-reversi:pending-start-retry:v2': 4444,
        'faitofuraito.ranking-pending.v1': [],
        'takkeu.guest-starts.v1': [],
        'tsunawataru.v2.guest-used': true,
        'secret-seat': {},
      }),
      noDbs,
    ),
    { games: [], incomplete: false },
  );
});
test('uncertain sources are never reported as clear, even for an unknown slug', async () => {
  const rows = receiptStore({ 'chameleonjp-lab:play-start:v1:id': { slug: '../../private' } });
  assert.deepEqual(await inspectQueues(rows, noDbs), { games: [], incomplete: true });
  assert((await inspectQueues(receiptStore({}), {})).incomplete);
  assert(
    (
      await inspectQueues(
        {
          get length() {
            throw Error();
          },
        },
        noDbs,
      )
    ).incomplete,
  );
  assert(
    (
      await inspectQueues(receiptStore({}), {
        databases: async () => {
          throw Error();
        },
      })
    ).incomplete,
  );
});

test('each of the 26 reviewed games can surface an outstanding action on the original site', async () => {
  const examples = {
    haken_no_santaclaus: ['haken-no-santaclaus:v1:outbox/start/id'],
    tsunawataru: ['tsunawataru.v1.queue.result.id'],
    mojisu_mahou: ['mojisu-lab:v1:result:id'],
    galaxy_shark: ['gs_ranking_result_v1:id'],
    songen_wo_kakeyouka3: ['songen3_pending_room_exits', [{}]],
    inubo: ['inubo:v1:rankingOutbox', { play: { startAcked: false } }],
    takkeu: ['takkeu.ranking.pending.v1.awaiting-start.v1.entry.v2.id'],
    faitofuraito: ['faitofuraito.ranking-pending.v1', [{}]],
    songen_wo_kakeyouka2: ['songen_wo_kakeyouka2_receipts_v2', [{ status: 'pending' }]],
    koroshine: ['koroshine:score-pending:v1:id'],
    uchikaeru: ['uchikaeru:score-pending:v1:id'],
    kanijan: ['kanijan:pending-result:v1:id'],
    johba: ['johba_score_receipt_v1:id'],
    hito_wo_yurusuna: ['hito_wo_yurusuna:receipts:v1:id'],
    songen_wo_kakeyouka: ['songen_score_receipts_v1', { play: { status: 'pending' } }],
    bekutoru: ['bekutoru:score-pending:v1:id'],
    liquid_reversi: ['liquid-reversi:batch-start:v2:id'],
    tomatooku: ['tomatooku:anonymous-start-batch:v1:id'],
    ironarabe: ['ironarabe.guestPlay.v1.id'],
    binkarabin: ['binkarabin:score-pending:v1:id'],
    toremeshi: ['toremeshi:receipts:v1:id'],
    sandoicchi: ['chameleonjp-lab:pre-client-start:v2:sandoicchi:id'],
    kuma_no_fpsagashi: ['kuma_no_fpsagashi:result-receipt:v1:id'],
    elevator_jump: ['elevator-jump:lab:batch:1:pending:finish:id'],
    saisupi: ['saisupi.pending-submissions.v1:id'],
    otoshidama_chinchiro: ['otoshidama.pending.receipts.v2.result.id'],
  };
  assert.equal(Object.keys(examples).length, 26);
  for (const [slug, [key, value = { status: 'pending' }]] of Object.entries(examples)) {
    const storage = receiptStore({ [key]: value });
    assert.deepEqual(await inspectQueues(storage, noDbs), { games: [slug], incomplete: false }, slug);
    assert.deepEqual(collect(storage).entries, [], slug);
  }
});
test('a saved score alongside a matching acknowledgement stays quiet; missing receipts require review', async () => {
  const run = { displayName: 'private-name', submissionId: 'id' };
  const result = { 'saisupi.pending-result.v1': { run } };
  const receipt = { 'saisupi.pending-submissions.v1:id': { run, acknowledged: true } };
  assert.deepEqual(await inspectQueues(receiptStore({ ...result, ...receipt }), noDbs), {
    games: [],
    incomplete: false,
  });
  assert.deepEqual(await inspectQueues(receiptStore(result), noDbs), {
    games: ['saisupi'],
    incomplete: false,
  });
  assert.deepEqual(
    await inspectQueues(
      receiptStore({
        'chameleonjp-lab:play-start:v1:id': { slug: 'elevator_jump_hard_ej6_lift5' },
        'chameleonjp-lab:play-start-retained:v2:id2': { slug: 'elevator_jump_normal_ej6_lift5' },
      }),
      noDbs,
    ),
    { games: ['elevator_jump'], incomplete: false },
  );
});
