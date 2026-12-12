import assert from 'node:assert/strict';
import test from 'node:test';
import { source, target, availability, collect, describe, decode, encode, records, restore, limit } from './records.mjs';
import { sample, seed } from './fixtures.mjs';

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
  assert.equal(entries.length, 33);
  assert.deepEqual(new Set(entries.map((r) => r.id)), new Set(Object.keys(sample)));
  assert.deepEqual(new Set(records.map((r) => r.key)).size, 33);
  for (const [k, v] of Object.entries(seed)) if (v.startsWith('private-')) assert(!read.has(k));
  const file = encode(entries);
  assert(!file.includes('private-'));
  assert(restore(next, decode(file)).every((r) => r.saved));
  assert.deepEqual(collect(next).entries, entries);
  assert(restore(next, entries).every((r) => !r.saved));
  assert.deepEqual(Object.fromEntries(old.data), seed);
  assert.equal(JSON.parse(next.getItem(key('kakomare'))).profile.name, '');
  assert.equal(next.data.size, 33);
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
  assert.equal(result.filter((r) => r.saved).length, 32);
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

test('Porch Pirate v4 transfers progress, including purchases, but not the sound setting', () => {
  const slot = 'porch-paint-trap:v1';
  for (const [raw, clean] of [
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
