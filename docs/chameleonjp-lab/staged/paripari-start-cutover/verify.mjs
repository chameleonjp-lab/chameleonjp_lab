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

  // Keep decisions separate from client claims. Only the simulated authority
  // may classify a receipt; absence from the historical list is not evidence.
  await db.exec(`
    create table private.staged_paripari_authority(
      start_id uuid primary key, play_day date not null,
      disposition text not null check (disposition in ('covered','new'))
    );
    insert into private.staged_paripari_authority
      select start_id,(started_at at time zone 'Asia/Tokyo')::date,'covered'
      from private.game_play_sessions where game_slug='paripari';
    create table private.staged_paripari_receipts(
      start_id uuid primary key, play_day date not null, credited boolean not null
    );
    create function private.staged_paripari_record(p_start uuid, p_slug text, p_day date)
    returns text language plpgsql as $body$
    declare
      known_day date; disposition text; credited boolean; common_slug text;
    begin
      if p_start is null or p_start::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        or p_slug is null or p_day is null or not isfinite(p_day) then return 'invalid'; end if;
      if p_slug <> 'paripari' then return 'conflict'; end if;
      -- Use the same mode lock as the old public endpoint, so read-before-write
      -- cannot race a same-mode direct request (or another staged request).
      perform 1 from private.lab_counted_start_modes_v1
        where game_slug=p_slug for update;
      if not found then return 'hold'; end if;
      select r.play_day,r.credited into known_day,credited
        from private.staged_paripari_receipts r where r.start_id=p_start;
      if found then
        if known_day <> p_day then return 'conflict'; end if;
        return case when credited then 'already-credited' else 'already-covered' end;
      end if;
      select a.play_day,a.disposition into known_day,disposition
        from private.staged_paripari_authority a where a.start_id=p_start;
      if not found then return 'hold'; end if;
      if known_day <> p_day then return 'conflict'; end if;
      select game_slug into common_slug from private.lab_counted_starts_v1 where play_id=p_start;
      if common_slug is not null and (common_slug <> p_slug or disposition='covered')
        then return 'conflict'; end if;
      if disposition='new' and common_slug is null and not public.lab_record_play_start_v1(p_start,p_slug)
        then return 'hold'; end if;
      insert into private.staged_paripari_receipts values (p_start,p_day,disposition='new');
      return case when disposition='covered' then 'already-covered'
                  when common_slug is not null then 'already-credited' else 'added' end;
    end
    $body$;
  `);
  const jstDay=days=>value("select ((now() at time zone 'Asia/Tokyo')::date + $1::int)::text as value",[days]);
  const today=await jstDay(0);
  const oldDay=await jstDay(-2);
  const staged=(id,day,slug='paripari')=>value(
    'select private.staged_paripari_record($1,$2,$3) as value',[id,slug,day]);
  const proveNew=(id,day)=>db.query(
    "insert into private.staged_paripari_authority values ($1,$2,'new')",[id,day]);
  const receipts=()=>value('select count(*)::int as value from private.staged_paripari_receipts');
  assert.equal(await staged(old,oldDay),'already-covered');
  assert.equal(await staged(old,oldDay),'already-covered');
  assert.equal(await staged(old,today),'conflict');
  assert.deepEqual(await totals(),[1,1]);

  await db.query("insert into private.game_play_sessions values ('paripari','fixture-name',$2,$1,now())",[delayed,old]);
  assert.equal(await staged(delayed,today),'hold','a newly visible named row does not establish its cutover disposition');
  assert.equal(await staged(anonymous,oldDay),'hold','an unmatched old receipt is not proven new');
  assert.equal(await staged(anonymous,oldDay),'hold','retries have no terminal acknowledgement without evidence');
  assert.equal(await receipts(),1,'the temporary hold is not a durable rejection or ACK');
  assert.deepEqual(await totals(),[1,1],'the real total and month readers stay unchanged during holds');
  assert.equal(await staged(anonymous,'infinity'),'invalid');
  assert.equal(await staged(anonymous,oldDay,'other-game'),'conflict');

  await proveNew(delayed,today);
  await db.exec("update public.games set is_active=false where game_slug='paripari'");
  assert.equal(await staged(delayed,today),'hold','a failed common admission must not settle the receipt');
  assert.equal(await receipts(),1);
  await db.exec("update public.games set is_active=true where game_slug='paripari'");
  assert.equal(await staged(delayed,today),'added');
  assert.equal(await staged(delayed,today),'already-credited');
  assert.deepEqual(await totals(),[2,2]);

  await proveNew(anonymous,oldDay);
  assert.equal(await staged(anonymous,today),'conflict');
  assert.equal(await staged(anonymous,oldDay),'added');
  assert.equal(await staged(anonymous,oldDay),'already-credited');
  assert.equal(await value(`select r.play_day::text as value
    from private.staged_paripari_receipts r where r.start_id=$1`,[anonymous]),oldDay);
  assert.equal(await value(`select (s.started_at at time zone 'Asia/Tokyo')::date  > $2::date as value
    from private.lab_counted_starts_v1 s where s.play_id=$1`,[anonymous,oldDay]),true);
  assert.deepEqual(await totals(),[3,3]);
  assert.equal(await value("select count(*)::int as value from private.game_play_sessions"),2);
  // An old tab can reach the unchanged common endpoint before the proof gate.
  const direct='12345678-0000-4000-8000-000000000005';
  assert.equal(await legacy(direct),true);
  assert.deepEqual(await totals(),[4,4]);
  await proveNew(direct,today);
  assert.equal(await staged(direct,today),'already-credited','an already counted common receipt must not be reported as a new credit');
  assert.deepEqual(await totals(),[4,4]);
  const foreign='12345678-0000-4000-8000-000000000006';
  await db.exec("insert into public.games values ('other-game',true)");
  assert.equal(await value("select private.enable_lab_counted_starts_v1('other-game') as value"),true);
  assert.equal(await value("select public.lab_record_play_start_v1($1,'other-game') as value",[foreign]),true);
  await proveNew(foreign,today);
  assert.equal(await staged(foreign,today),'conflict');
  assert.deepEqual(await totals(),[4,4]);
  assert.equal(Number(await value("select total_play_count as value from public.get_game_play_stats('other-game')")),1);
  console.log('Paripari: historical duplicate 1 to 2 without a gate; unresolved named/anonymous receipts stay at 1; proven receipts add once after admission, original JST day stays in rehearsal metadata.');
} finally { await db.close(); }
