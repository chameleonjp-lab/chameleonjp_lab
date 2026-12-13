// Offline only. Node 24.19+, Lab's PGlite, local takkeu tree at 3489b6ab15a4066673e90a6b48db3db233705769.
// node docs/chameleonjp-lab/staged/takkeu-guest-period/verify-legacy-guest-quota.mjs <tree> [reviewed-guestPlays.ts]
// Baseline asserts a known LOSS. No rollout, batch switch, real WebGL, native storage or ranking.
import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

assert.ok([3,4].includes(process.argv.length) && process.argv.slice(2).every(Boolean),
  'Pass the pinned local game tree and optionally the reviewed queue file');
const [, , game, proposal] = process.argv;
const pin = {
  "game/src/ranking/guestPlays.ts": "4bc324b102521abfe0f407b79920ba17539ec949fa48100e472dd1f89a916270",
  "game/src/ranking/client.ts": "c5861df3bb05a26feac52dbb66f57ce762731ed7d7e7df5dee6ca75f766b486f",
  "game/ranking-manifest.json": "e4590d678f33042d1188650e602d61026aa6763c7260cefde40efaaa85901a99",
  "game/docs/staged/guest-start-batch/fixtures/legacy-guest.sql": "896dd45c17ddc6b85ea338a8261dbecc24c1c35c0a98112053ae17349a08caae",
  "game/src/ranking/config.ts": "ffe3b932aaddc5ebe3a6fcfabca6016d51d488204530d27f9e8c37c562357b73",
  "revision/src/ranking/guestPlays.ts": "5f686c4af61657a5323763c84a495dc4e39c1a3de5371e726657317ed3b9476f"
};
function read(path, label = 'game/' + path) {
  const bytes = readFileSync(label.startsWith('game/') ? join(game, path) : path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pin[label], label);
  return bytes.toString('utf8');
}
const manifest = JSON.parse(read('ranking-manifest.json'));
const configSource = read('src/ranking/config.ts');
const config = {
  guestStartRpc: manifest.play_count.guest_rpc, gameSlug: manifest.ranking_entries[0].game_slug,
  timeoutMs: manifest.submission.timeout_ms, supabaseUrl:'https://unrouted.invalid', publishableKey:'fixture',
  guestPendingKey: configSource.match(/guestPendingKey: '([^']+)'/)[1],
  guestClientVersion: configSource.match(/guestClientVersion: '([^']+)'/)[1],
};
const client = read('src/ranking/client.ts');
const original = read('src/ranking/guestPlays.ts');
const legacy = read('docs/staged/guest-start-batch/fixtures/legacy-guest.sql');
const candidate = proposal && read(proposal,'revision/src/ranking/guestPlays.ts');
const offline = new PGlite();
try {
  await offline.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA private;
    CREATE TABLE private.game_play_sessions(start_id uuid primary key);
    CREATE TABLE public.games(game_slug text, is_active boolean, submission_mode text);
    INSERT INTO public.games VALUES ('takkeu',true,'shared');
    CREATE FUNCTION private.get_game_player_counts_v1(text)
      RETURNS TABLE(play_count int) LANGUAGE sql AS 'select 1 where false';`);
  await offline.exec(legacy);
  await exercise(original, false);
  if (candidate) await exercise(candidate, true);
} finally { await offline.close(); }

async function exercise(queue, fixed) {
  const minted = [];
  const src = (client + '\n' + queue).replace(/^import .*$/gm,'').replace(/^export /gm,'');
  const { createGuestPlayCounter, createRankingClient } = vm.runInNewContext(
    stripTypeScriptTypes(src, {mode:'transform'}) + '\n;({createGuestPlayCounter,createRankingClient})',
    {config, crypto:{randomUUID(){const id='10000000-0000-4000-8000-'+String(minted.length+1).padStart(12,'0');minted.push(id);return id;}}, AbortController, setTimeout, clearTimeout}
  );
  for (const mode of ['retry','replay','inflight','ack-loss','wrong-id','stored','already-acked','blocked']) {
    await offline.exec('truncate private.takkeu_guest_plays_v1');
    minted.length=0;
    const disk = new Map(), calls = [], replies = [], faults = [];
    let full = mode !== 'stored', restored = false, release;
    const waiting = new Promise(resolve => { release = resolve; });
    const storage = {
      get length(){return disk.size;}, key:i=>[...disk.keys()][i],
      getItem:key=>disk.get(key)??null, removeItem:key=>disk.delete(key),
      setItem(key,value){ if(full)throw Error('fixture quota'); disk.set(key,value); },
    };
    const api = createRankingClient(async (url, opts) => {
      try {
        assert.equal(url,'https://unrouted.invalid/rest/v1/rpc/start_takkeu_guest_play_v1');
        assert.equal(opts.method,'POST');
        const body = JSON.parse(opts.body);
        const id = body.p_start_id;
        assert.deepEqual(body,{p_start_id:id,p_game_slug:'takkeu',p_client_version:'takkeu-web-ranking-1'});
        calls.push(id);
        if(mode==='inflight' && calls.length===1) await waiting;
        if(!restored && !['ack-loss','wrong-id','already-acked'].includes(mode)) return Response.json({}, {status:503});
        const result = await offline.transaction(async tx => {
          await tx.exec('set local role anon');
          return (await tx.query('select public.start_takkeu_guest_play_v1($1::uuid,$2,$3) as ack',
            [id,body.p_game_slug,body.p_client_version])).rows[0].ack;
        });
        assert.equal(result.accepted,true);
        replies.push(result);
        if(mode==='ack-loss' && !restored) return Response.json({}, {status:503});
        if(mode==='wrong-id' && !restored) return Response.json({...result,start_id:'99999999-9999-4999-8999-999999999999'});
        return Response.json(result);
      } catch(e) { faults.push(e); throw e; }
    });
    const tab = createGuestPlayCounter(storage,api);
    tab.record();
    if(mode==='inflight') full=false;
    release();
    await tab.retry();
    if(mode!=='blocked') full=false;
    if(mode==='replay') tab.record();
    if(mode!=='inflight'){ await tab.retry(); await tab.retry(); }
    assert.equal(faults.length,0, String(faults[0]));
    const attempted = [...minted];
    assert.ok(calls.length>0 && calls.every(id=>attempted.includes(id)));
    assert.equal(attempted.length, mode==='replay'?2:1);
    const saved = [...disk.values()].map(raw=>JSON.parse(raw).startId).sort();
    const expected = mode==='blocked' || mode==='already-acked' ? []
      : fixed || mode==='stored' ? [...attempted].sort() : attempted.slice(1);
    assert.deepEqual(saved,expected,mode);
    restored=true;
    const reopened = createGuestPlayCounter(storage,api);
    const beforeReplay = calls.length;
    const firstRetry = reopened.retry();
    await Promise.all([firstRetry,reopened.retry()]);
    await reopened.retry();
    assert.equal(faults.length,0,String(faults[0]));
    assert.equal(disk.size,0);
    assert.deepEqual(calls.slice(beforeReplay).sort(),saved,'duplicate wake must not dispatch twice');
    assert.deepEqual(minted,attempted);
    if (mode==='stored') {
      // A second tab removed the row. A still-offline first tab may retry
      // the same UUID, but must never save a new copy after ownership passed.
      restored=false;
      await tab.retry();
      assert.equal(disk.size,0);
      assert.equal(calls.at(-1),attempted[0]);
      assert.equal(faults.length,0);
    }
    const ids=(await offline.query('select start_id from private.takkeu_guest_plays_v1 order by start_id')).rows.map(r=>r.start_id);
    assert.deepEqual(ids,['ack-loss','wrong-id','already-acked'].includes(mode)?attempted:expected);
    const stats=(await offline.query("select * from public.get_game_play_stats('takkeu')")).rows[0];
    assert.equal(Number(stats.total_play_count),ids.length);
    assert.equal(Number(stats.player_count),0);
    if(mode==='ack-loss' || mode==='wrong-id'){
      assert.equal(replies[0].duplicate,false);
      assert.ok(replies.slice(1).every(r=>r.duplicate && r.play_id===replies[0].play_id));
      assert.equal(replies.length,fixed?4:3);
    }
    console.log(fixed?'proposal':'baseline',mode,{attempted:attempted.length,saved:saved.length,accepted:ids.length,
      lost:attempted.length-ids.length, commitsOrDuplicates:replies.length});
  }
}
