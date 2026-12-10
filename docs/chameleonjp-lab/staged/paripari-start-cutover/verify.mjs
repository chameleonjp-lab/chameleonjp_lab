// Sandbox only: no connections, mock historical ranking rows and exact aggregate SQL.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');
const db = await PGlite.create();
const old='12345678-0000-4000-8000-000000000001';
const delayed='12345678-0000-4000-8000-000000000002';
const anonymous='12345678-0000-4000-8000-000000000003';
const snapshotNew='12345678-0000-4000-8000-000000000004';
const src=name=>readFile(new URL('../../sql/'+name,import.meta.url),'utf8');
async function value(query,params) { return (await db.query(query,params)).rows[0]?.value; }
async function totals() {
  return [Number(await value("select total_play_count as value from public.get_game_play_stats('paripari')")),
    Number(await value("select play_count as value from public.lab_monthly_game_plays_v1() where game_slug='paripari'"))];
}
const legacy=id=>value("select public.lab_record_play_start_v1($1,'paripari') as value",[id]);
const staged=id=>value("select private.staged_paripari_record($1) as value",[id]);
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema private; create schema ikagetto_ranking_private; create schema inubo_ranking_private;
    create schema jungle_gym_ranking; create schema medjed_ranking_private; create schema songen3_online_ranking;
    create table public.games(game_slug text primary key,is_active boolean);
    create table private.game_play_sessions(game_slug text, normalized_name text, play_id uuid, start_id uuid, started_at timestamptz);
    create table public.score_runs(game_slug text, normalized_name text, play_id uuid, created_at timestamptz);
    create table public.game_play_events(game_slug text, normalized_name text, play_id text, result_type text, created_at timestamptz);
    create table ikagetto_ranking_private.runs(mode text, started_at timestamptz);
    create table inubo_ranking_private.runs(run_id integer, started_at timestamptz);
    create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);
    create table private.kamereoru_launches(received_at timestamptz);
    create table jungle_gym_ranking.runs(started_at timestamptz);
    create table medjed_ranking_private.runs(started_at timestamptz);
    create table songen3_online_ranking.events(kind text, started_at_ms bigint);
    create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);
    create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);
    create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);
    create table private.iroate_guest_plays_v1(started_at timestamptz);
    create table private.ironarabe_guest_plays_v1(started_at timestamptz);
    create table private.takkeu_guest_plays_v1(started_at timestamptz);
    create function private.get_game_player_counts_v1(p_slug text)
    returns table(play_count bigint) language sql as
    'select count(*) from private.game_play_sessions where game_slug=p_slug group by normalized_name';
    insert into public.games values ('paripari', true);
  `);
  await db.exec(await src('lab-counted-starts-v1.sql'));
  await db.exec(await src('20261128_lab_monthly_game_plays_v1.sql'));
  await db.query("insert into private.game_play_sessions values ('paripari','fixture-name',$2,$1,now()-interval '2 days')",[old,snapshotNew]);
  assert.equal(await value("select private.enable_lab_counted_starts_v1('paripari') as value"),true);
  await db.exec("update private.lab_counted_start_modes_v1 set enabled_at=now()-interval '1 day' where game_slug='paripari'");
  assert.deepEqual(await totals(),[1,1]);

  // Each simulated request commits separately. The monthly reader excludes
  // the exact transaction timestamp, so read it in a later transaction.
  assert.equal(await legacy(old),true);
  assert.deepEqual(await totals(),[2,2],'the real receipt reader counts the same ID twice without provenance');
  assert.equal(await legacy(old),true);
  assert.deepEqual(await totals(),[2,2],'exact retry is idempotent but does not fix cross-source duplication');
  // Reset this one disposable test insert, not a historical source row.
  await db.query('delete from private.lab_counted_starts_v1 where play_id=$1',[old]);

  // Prototype: freeze the known historical membership, not just a timestamp
  // or whatever same-ID ranking row happens to exist when a reply is handled.
  await db.exec(`
    create table private.staged_cutover_members(start_id uuid primary key);
    insert into private.staged_cutover_members
      select start_id from private.game_play_sessions where game_slug='paripari';
    create function private.staged_paripari_record(p_start uuid) returns boolean
    language sql as $$
      select case when exists (select from private.staged_cutover_members where start_id=p_start)
        then true else public.lab_record_play_start_v1(p_start, 'paripari') end
    $$;
  `);
  assert.equal(await staged(old),true);
  assert.equal(await staged(old),true);
  assert.deepEqual(await totals(),[1,1]);
  await db.query("insert into private.game_play_sessions values ('paripari','fixture-name',$2,$1,now())",[delayed,old]);
  assert.equal(await value("select exists(select from private.game_play_sessions where game_slug='paripari' and start_id=$1) as value",[delayed]),true);
  assert.equal(await value("select exists(select from private.staged_cutover_members where start_id=$1) as value",[delayed]),false);
  assert.deepEqual(await totals(),[1,1],'merely finding a current matching named row is not proof it was counted');
  assert.equal(await staged(delayed),true);
  assert.equal(await staged(delayed),true);
  assert.deepEqual(await totals(),[2,2],'a later named start is not in the frozen historical count');
  assert.equal(await staged(anonymous),true);
  assert.equal(await staged(anonymous),true);
  assert.deepEqual(await totals(),[3,3],'unmatched starts remain eligible and retried once');
  assert.equal(await value("select count(*)::int as value from private.game_play_sessions"),2);
  console.log('Baseline same UUID: 1 to 2 in lifetime/month. Exact frozen membership: historical replay stays 1; later named +1; anonymous +1; no duplicate on retry.');
} finally { await db.close(); }
