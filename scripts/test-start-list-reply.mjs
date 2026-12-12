import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { comparison, decodeReply } from './fixtures/start-list-reply.mjs';

const slug = 'liquid_reversi';
const id = n => 'abc00000-0000-4000-8000-' + String(n).padStart(12, '0');
const ids = Array.from({length: 16}, (_, i) => id(i + 1));
const bytes = value => Buffer.byteLength(JSON.stringify(value));

test('full replies bind to the exact ordered request and invalid replies keep the queue', async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create schema private;
    create table public.games(game_slug text primary key, is_active boolean);
    create function private.get_game_player_counts_v1(text) returns table(play_count int) language sql as 'select 0';
    create table private.takkeu_guest_plays_v1(id int);
    create table private.iroate_guest_plays_v1(id int);
    create table private.ironarabe_guest_plays_v1(id int);`);
  for (const name of ['lab-counted-starts-v1', 'legacy-start-receipt-list-v1', 'lab-counted-totals-v1']) {
    await db.exec(await readFile(new URL('../docs/chameleonjp-lab/sql/' + name + '.sql', import.meta.url), 'utf8'));
  }
  await db.exec(`
    insert into public.games values ('liquid_reversi',true),('galaxy_shark',true);
    insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) select game_slug,0 from public.games;
    begin; set local role anon;`);
  async function receive(request, game = slug) {
    const {rows: [row]} = await db.query(comparison, [game, request]);
    return row;
  }
  // Simulate losing a successful reply and retrying through the unmodified reader.
  const lost = await receive(ids);
  assert.equal(await decodeReply(slug, ids, undefined), null);
  const retry = await db.query('select public.lab_record_play_start_list_v1($1,$2::uuid[]) as accepted', [slug, ids]);
  assert.deepEqual(retry.rows[0].accepted, ids);
  assert.deepEqual(lost.original, ids);
  assert.equal(bytes(lost.candidate), 50);

  for (let n = 1; n <= 16; n++) {
    const request = ids.slice(0, n);
    const {original, candidate} = await receive(request);
    assert.deepEqual(original, request);
    assert.deepEqual(await decodeReply(slug, request, candidate), original);
    assert.deepEqual(await decodeReply(slug, request, original), original);
    if (n === 1) assert.deepEqual(candidate, original);
    else assert.ok(bytes(candidate) < bytes(original));
  }
  assert.deepEqual(await decodeReply(slug, ids.map(i => i.toUpperCase()), lost.candidate), ids);
  for (const wrong of [[], ids.slice(1), ids.toReversed(), [id(42), ...ids.slice(1)], [...ids, id(17)],
      [ids[0], ids[0]], [null, id(1)], ['broken']]) {
    assert.equal(await decodeReply(slug, wrong, lost.candidate), null);
  }
  assert.equal(await decodeReply('galaxy_shark', ids, lost.candidate), null);
  assert.equal(await decodeReply(slug, ids, lost.candidate, null), null);
  for (const broken of [null, true, false, 16, {}, '', 'all:', lost.candidate.slice(0, -1),
      lost.candidate.replace(/^all:./, c => c === 'all:A' ? 'all:B' : 'all:A'),
      [id(1), id(1)], [id(1), id(42)], [null]]) {
    assert.equal(await decodeReply(slug, ids, broken), null);
  }
  // An ID already owned by another game cannot be acknowledged in this one.
  const other = await receive([id(1), id(201), id(2)], 'galaxy_shark');
  assert.deepEqual(other.candidate, [id(201)]);
  assert.deepEqual(await decodeReply('galaxy_shark', [id(1),id(201),id(2)], other.candidate), [id(201)]);

  // Fill 119 out of 120 slots, then receive one new and one already counted ID.
  for (let n = 17; n <= 119; n += 16) {
    await receive(Array.from({length: Math.min(16, 120 - n)}, (_, i) => id(n + i)));
  }
  const pending = [id(120), id(121), id(1)];
  const partial = await receive(pending);
  assert.deepEqual(partial.candidate, [id(120), id(1)]);
  assert.deepEqual(await decodeReply(slug, pending, partial.candidate), partial.original);
  const refused = await receive([id(121), id(122)]);
  assert.deepEqual(refused.candidate, []);
  assert.deepEqual(await decodeReply(slug, [id(121), id(122)], refused.candidate), []);

  await db.exec("reset role; update private.lab_counted_starts_v1 set started_at=now()-interval '61 seconds'; set local role anon;");
  assert.deepEqual(await decodeReply(slug, pending, (await receive(pending)).candidate), pending);
  await db.exec('reset role');
  const {rows} = await db.query(`
    select (select count(*)::int from private.lab_counted_starts_v1 where game_slug=$1) as receipts,
      (select sum(accepted_count)::int from private.lab_counted_start_days_v1 where game_slug=$1) as daily,
      (select accepted_count::int from private.lab_counted_start_totals_v1 where game_slug=$1) as total`, [slug]);
  assert.deepEqual(rows, [{receipts: 121, daily: 121, total: 121}]);
  await db.exec('rollback');
});
