import './test-legacy-turns.mjs';
import './test-common-play-start-batch.mjs';
import './test-start-list-reply.mjs';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { PGlite } from '@electric-sql/pglite';

test('opt-in starts preserve legacy totals, deduplicate retries, and keep names separate', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema private;
      create table public.games (game_slug text primary key, is_active boolean);
      insert into public.games values ('torani_yasashiku', true), ('juden_ga', true),
        ('iroate', true), ('inubo', true), ('inactive_demo', false);
      create table private.named (game_slug text, play_count integer);
      insert into private.named values ('torani_yasashiku', 7), ('iroate', 3);
      create function private.get_game_player_counts_v1(p_slug text)
      returns table(play_count integer) language sql as
      'select n.play_count from private.named n where n.game_slug = p_slug';
      create table private.takkeu_guest_plays_v1 (id integer);
      create table private.iroate_guest_plays_v1 (id integer);
      create table private.ironarabe_guest_plays_v1 (id integer);
      insert into private.iroate_guest_plays_v1 values (1), (2);
    `);
    const sql = await readFile(new URL('../docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql', import.meta.url), 'utf8');
    await db.exec(sql);
    const enable = async slug => (await db.query('select private.enable_lab_counted_starts_v1($1) as ok', [slug])).rows[0].ok;
    const stats = async slug => (await db.query('select * from public.get_game_play_stats($1)', [slug])).rows[0];
    const send = async (id, slug) =>
      (await db.query('select public.lab_record_play_start_v1($1, $2) as ok', [id,slug])).rows[0].ok;
    const first = randomUUID();
    const second = randomUUID();
    assert.deepEqual(await stats('iroate'), { total_play_count: 5, player_count: 1 });
    assert.equal(await send(first, 'torani_yasashiku'), false);
    assert.equal(await enable('inubo'), false);
    assert.equal(await enable('inactive_demo'), false);
    assert.equal(await enable('torani_yasashiku'), true);
    assert.equal(await enable('juden_ga'), true);
    await db.exec('set role anon');
    assert.equal(await send(first, 'torani_yasashiku'), true);
    assert.equal(await send(first, 'torani_yasashiku'), true);
    assert.equal(await send(first, 'juden_ga'), false);
    assert.equal(await send(second, 'torani_yasashiku'), true);
    assert.equal(await send('00000000-0000-0000-0000-000000000000', 'torani_yasashiku'), false);
    await assert.rejects(db.query('select * from private.lab_counted_starts_v1'), /permission denied/);
    await assert.rejects(db.query("select private.enable_lab_counted_starts_v1('iroate')"), /permission denied/);
    assert.deepEqual(await stats('torani_yasashiku'), { total_play_count: 9, player_count: 1 });
    await db.exec('reset role; update private.named set play_count = 8;');
    assert.deepEqual(await stats('torani_yasashiku'), { total_play_count: 9, player_count: 1 });
    assert.equal(await enable('torani_yasashiku'), true);
    assert.deepEqual(await stats('torani_yasashiku'), { total_play_count: 9, player_count: 1 });
    await db.exec("update public.games set is_active = false where game_slug = 'torani_yasashiku'");
    assert.equal(await send(randomUUID(), 'torani_yasashiku'), false);
  } finally {
    await db.close();
  }
});

test('browser paces an actual start, retries the same V1 ID, and only sends slug plus UUID', async () => {
  const source = await readFile(new URL('../play-start.js', import.meta.url), 'utf8');
  const stored = new Map(), calls = [];
  const shadow = 'chameleonjp-lab:play-start-retained:v2:';
  let now = 1796554800000;
  class FakeDate extends Date { static now() { return now; } }
  const localStorage = {
    get length() { return stored.size; }, key: index => [...stored.keys()][index] ?? null,
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => { stored.set(key, value); },
    removeItem: key => { stored.delete(key); },
  };
  const scope = {
    crypto: { randomUUID }, Date: FakeDate, AbortSignal, localStorage, navigator: { onLine: true },
    location: { origin: 'http://localhost:8000' }, setTimeout() {}, clearTimeout() {},
    fetch: async (_url, request) => {
      calls.push(JSON.parse(request.body));
      return {ok:true, headers:{get:()=>''}, json:async()=>calls.length > 1};
    },
  };
  const fixtureSource = source.replace(/^export (?=(?:const|function) )/gm,'');
  runInNewContext(fixtureSource, scope);
  scope.recordPlayStart('tomatoku_competition_v1');
  scope.location.origin = 'https://chameleonjp-lab.github.io';
  scope.recordPlayStart('invalid slug');
  scope.recordPlayStart('tomatoku_competition_v1');
  await new Promise(setImmediate);
  assert.equal(calls.length,0);
  assert.equal([...stored.keys()].filter(key=>key.startsWith(shadow)).length,1);
  now+=60_000;scope.pump();
  await new Promise(setImmediate);
  assert.equal(calls.length,1);
  assert.deepEqual(Object.keys(calls[0]).sort(), ['p_game_slug', 'p_play_id']);
  assert.equal([...stored.keys()].filter(key=>key.startsWith(shadow)).length,1);
  now+=180_000;scope.pump();
  await new Promise(setImmediate);
  assert.deepEqual(calls[1],calls[0]);
  assert.equal([...stored.keys()].filter(key=>key.startsWith(shadow)).length,0);
  scope.recordPlayStart('tomatoku_competition_v1');
  now+=60_000;scope.pump();
  await new Promise(setImmediate);
  assert.notEqual(calls[2].p_play_id,calls[0].p_play_id);
});

test('list responses acknowledge only exact IDs and a missing list receiver falls back with the original ID', async () => {
  const source = (await readFile(new URL('../play-start.js',import.meta.url),'utf8'))
    .replace(/^export (?=(?:const|function) )/gm,'');
  const shadow = 'chameleonjp-lab:play-start-retained:v2:';
  for (const responseType of ['partial','unknown-id','duplicate','replaced','404']) {
    const map = new Map(), calls = [], ids = [randomUUID(),randomUUID(),randomUUID()];
    let now = Date.now();
    const ctx = {crypto:{randomUUID}, AbortSignal, Date:class extends Date {static now(){return now;}},
      navigator:{onLine:true},location:{origin:'https://chameleonjp-lab.github.io'},
      setTimeout(){},clearTimeout(){},localStorage:{get length(){return map.size;},key:i=>[...map.keys()][i],
        getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},
      fetch:async(url,init)=>{
        calls.push([url,JSON.parse(init.body)]);
        if(calls.length===1){
          if(responseType==='replaced') {
            const key=shadow+ids[0];
            map.set(key,JSON.stringify({...JSON.parse(map.get(key)),slug:'replacement'}));
          }
          const replies={partial:[ids[2]],'unknown-id':[ids[2],randomUUID()],
            duplicate:[ids[2],ids[2]],replaced:[ids[2]]};
          return {status:responseType==='404'?404:200, ok:responseType!=='404',
            json:async()=>replies[responseType]};
        }
        return {status:200,ok:true,json:async()=>true};
      },
    };
    runInNewContext(source,ctx);
    for(const id of ids)ctx.recordPlayStart('galaxy_shark',{id});
    now+=61000;ctx.pump();await new Promise(setImmediate);
    assert.equal(calls.length,1);assert.deepEqual(calls[0][1].p_play_ids,ids);
    assert.equal(map.has(shadow+ids[0]),true);assert.equal(map.has(shadow+ids[1]),true);
    assert.equal(map.has(shadow+ids[2]),!['partial','replaced'].includes(responseType));
    if(responseType==='replaced')assert.equal(JSON.parse(map.get(shadow+ids[0])).slug,'replacement');
    if(responseType==='404'){
      now+=180000;ctx.pump();await new Promise(setImmediate);
      assert.ok(calls[1][0].endsWith('/lab_record_play_start_v1'));assert.equal(calls[1][1].p_play_id,ids[0]);
      assert.ok(!map.has(shadow+ids[0]) && map.has(shadow+ids[1]) && map.has(shadow+ids[2]));
    }
  }
});

test('a saturated mode waits as one group across reloads, without stalling other games', async () => {
  const source=(await readFile(new URL('../play-start.js',import.meta.url),'utf8')).replace(/^export /gm,'');
  const shadow='chameleonjp-lab:play-start-retained:v2:';
  const original=Date.now();
  for(const size of [1,8]) {
    const ids=Array.from({length:size},()=>randomUUID()), other=randomUUID();
    const map=new Map(), posts=[];
    let now=original;
    const open=()=>{
      const scope={
        Math:Object.assign(Object.create(Math),{random:()=>0.5}),
        Date:class extends Date {static now(){return now;}},
        navigator:{onLine:true},location:{origin:'https://chameleonjp.com'},
        setTimeout(){},clearTimeout(){},localStorage:{get length(){return map.size;},key:i=>[...map.keys()][i],
          getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},
        fetch:async (_,options)=>{
          const body=JSON.parse(options.body);
          posts.push(body.p_play_ids??[body.p_play_id]);
          const reply=posts.length===1 ? (size>1?[]:false) : body.p_play_ids??true;
          return {ok:true,json:async()=>reply};
        },
      };
      runInNewContext(source,scope);
      scope.recover();
      return scope;
    };
    const tab=open();
    for(const id of ids)tab.recordPlayStart('galaxy_shark',{id});
    tab.recordPlayStart('other',{id:other});
    now+=60_000;await tab.drainLegacy(false);
    const due=now+240_000;
    assert.deepEqual(posts,[ids]);
    for(const id of ids) {
      const row=JSON.parse(map.get(shadow+id));
      assert.equal(row.retryNotBefore,due);
      assert.equal(row.time,original);
    }
    const reloaded=open();
    now+=60_000;await reloaded.drainLegacy(true);
    assert.deepEqual(posts,[ids,[other]]);
    now=due-1;await reloaded.drainLegacy(true);
    assert.equal(posts.length,2);
    now=due;await reloaded.drainLegacy(false);
    assert.deepEqual(posts,[ids,[other],ids]);
    assert.equal([...map.keys()].filter(k=>k.startsWith(shadow)).length,0);
  }
});
