// Offline only. Run from the repo root with Node 24. No fetch escapes the fixture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { comparison, decodeReply } from './fixtures/start-list-reply.mjs';

const compareReplies = process.argv.includes('--compare-replies');
const read = path => readFileSync(path, 'utf8');
const origin = 'https://chameleonjp-lab.github.io';
const common = read('play-start.js');
const baseline = '39fd02db7ca3a8696566d3a012e5c6739c811578';
const clients = [ ['candidate', common] ];
if (process.argv.includes('--compare')) {
  clients.unshift(['previous', execFileSync('git',['show',baseline+':play-start.js'],{encoding:'utf8'})]);
}
const withRetry = process.argv.includes('--liquid-retry');
if (process.argv.includes('--liquid') || withRetry) {
  // Optional companion checkout. Refuse to evaluate a changed or unrelated file.
  const source = read('../liquid_reversi/src/game/play-count.js');
  const blob = createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0'+source).digest('hex');
  // Liquid #46 is also pinned. Keep the original --liquid comparison unchanged.
  assert.ok(!(withRetry && process.argv.includes('--liquid')), 'choose one Liquid version');
  assert.equal(blob, withRetry ? 'a789f17bb64b2f2434ae8669d6bcb266bfb42216' : '840a0d89410218d1e8bc516a61db00834cbfe00e');
  clients.push([withRetry ? 'liquid-retry' : 'liquid',source]);
}

const db = await PGlite.create();
const minute = 60_000;
const epoch = Date.parse('2026-12-12T00:00:00Z');
const uuid = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const single = 'lab_record_play_start_v1', list = 'lab_record_play_start_list_v1';

function compile(source, liquid) {
  // No indexedDB, timer or network side effects. Drive the actual sender on its
  // normal poll interval, with one distinct localStorage per virtual browser.
  const code = liquid ? source.replace('return {record,recordLocal};','return {record,drainLegacy};')+
    '\nreturn {start:LabPlayCount.record,tick:LabPlayCount.drainLegacy};' :
    source.replace(/^export /gm,'')+'\nreturn {start:id=>recordPlayStart("galaxy_shark",{id}),tick:drainLegacy};';
  return new Function('window','globalThis','location','document','navigator','localStorage',
    'Date','Math','fetch','setTimeout','clearTimeout',code);
}

async function simulate(label, source, devices, perDevice) {
  const liquid = label === 'liquid' || label === 'liquid-retry';
  const slug = liquid ? 'liquid_reversi' : 'galaxy_shark';
  const make = compile(source, liquid);
  let elapsed=0, lastTick=0, firstAccepted, seed=103;
  const math = Object.create(Math);
  math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0) / 2**32);
  class Clock extends Date { static now(){return epoch+elapsed;} }
  const sent = new Set(), wanted = new Set(), totals = {
    label, devices, perDevice, posts:0, listPosts:0, idAttempts:0, requestBytes:0, replyBytes:0,
  };
  if (compareReplies) Object.assign(totals, {shortReplies: 0, trialReplyBytes: 0});
  const errors=[];
  const request = async (url, init) => {
    try {
      const name=new URL(url).pathname.split('/').pop();
      assert.ok([single,list].includes(name));
      assert.equal(init.method,'POST');
      const body=JSON.parse(init.body);
      assert.equal(body.p_game_slug,slug);
      const ids=name===list ? body.p_play_ids : [body.p_play_id];
      assert.ok(ids.length>0 && ids.length<=16 && ids.every(id=>wanted.has(id)));
      let reply;
      if (compareReplies && name === list) {
        const {rows: [{original, candidate}]} = await db.query(comparison, [slug, ids]);
        const wire = JSON.stringify(candidate);
        reply = await decodeReply(slug, ids, JSON.parse(wire));
        assert.deepEqual(reply, original);
        totals.shortReplies += Number(typeof candidate === 'string');
        totals.trialReplyBytes += Buffer.byteLength(wire);
      } else {
        const result = name === list
          ? await db.query('select public.lab_record_play_start_list_v1($1,$2::uuid[]) as reply', [slug,ids])
          : await db.query('select public.lab_record_play_start_v1($1::uuid,$2) as reply', [ids[0],slug]);
        reply = result.rows[0].reply;
        if (compareReplies) totals.trialReplyBytes += Buffer.byteLength(JSON.stringify(reply));
      }
      totals.posts++;
      totals.listPosts+=Number(name===list);
      totals.idAttempts+=ids.length;
      totals.requestBytes+=Buffer.byteLength(init.body);
      totals.replyBytes+=Buffer.byteLength(JSON.stringify(reply));
      for(const id of (name===list ? reply : reply ? ids : [])) sent.add(id);
      return {status:200,ok:true,json:async()=>reply};
    } catch (error) {
      errors.push(error); throw error;
    }
  };
  const prefix=liquid?'liquid-reversi:pending-start:':'chameleonjp-lab:play-start-retained:v2:';
  const fake={location:{origin}, addEventListener(){}, dispatchEvent(){}};
  const waiting = new Set();
  for(let i=0;i<devices;i++){
    const data=new Map();
    const store={get length(){return data.size;},key:i=>[...data.keys()][i]??null,
      getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
    const sender=make(fake, fake, fake.location, fake, {onLine:true}, store, Clock, math, request, ()=>1, ()=>{});
    for(let j=0;j<perDevice;j++){
      const id=uuid(1+i*perDevice+j);
      wanted.add(id);
      sender.start(id);
      assert.ok(data.has(prefix+id));
    }
    waiting.add({sender,data});
  }
  // Keep now() stable in one local transaction. Age only the synthetic rows,
  // preserving the real rolling-minute check including the exact boundary.
  await db.exec('begin');
  try {
    for(elapsed=minute;waiting.size;elapsed+=liquid?10_000:5_000){
      assert.ok(elapsed<4*60*minute,'did not drain');
      await db.query("update private.lab_counted_starts_v1 set started_at=started_at-$1::int*interval '1 millisecond' where started_at>=now()-interval '1 minute'",[elapsed-lastTick]);
      lastTick=elapsed;
      for(const client of waiting){
        await client.sender.tick(false);
        if(errors.length)throw errors[0];
        if(![...client.data.keys()].some(k=>k.startsWith(prefix))) waiting.delete(client);
      }
      if(elapsed===minute)firstAccepted=sent.size;
    }
    assert.equal(firstAccepted,Math.min(120,label==='previous'?devices:wanted.size));
    const {rows}=await db.query('select play_id from private.lab_counted_starts_v1 where game_slug=$1',[slug]);
    assert.deepEqual(new Set(rows.map(r=>r.play_id)),wanted);
    assert.deepEqual(sent,wanted);
    assert.equal(rows.length,wanted.size);
    if (compareReplies) {
      assert.ok(totals.trialReplyBytes <= totals.replyBytes);
      assert.equal(totals.shortReplies > 0, perDevice > 1 && label !== 'previous');
    }
    if(label==='candidate' && perDevice>1)assert.ok(totals.listPosts>0);
    if(perDevice===1)assert.equal(totals.listPosts,0);
    return {...totals,firstAccepted,confirmed:rows.length,finalSecond:lastTick/1000};
  } finally { await db.exec('rollback'); }
}

try {
  await db.exec(`create role anon;create role authenticated;create schema private;
    create table public.games(game_slug text primary key,is_active boolean);
    create function private.get_game_player_counts_v1(text) returns table(play_count int) language sql as 'select 0';
    create table private.takkeu_guest_plays_v1(id int);
    create table private.iroate_guest_plays_v1(id int);
    create table private.ironarabe_guest_plays_v1(id int);`);
  for(const name of ['lab-counted-starts-v1','legacy-start-receipt-list-v1']){
    await db.exec(read('docs/chameleonjp-lab/sql/'+name+'.sql'));
  }
  await db.exec("insert into public.games values ('galaxy_shark',true),('liquid_reversi',true); insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) select game_slug,0 from public.games");
  const scenarios = [[15,8],[120,8],[1000,1]];
  if (compareReplies) scenarios.push([55,2], [8,16]);
  for(const [devices,perDevice] of scenarios){
    for(const [label,source] of clients) console.log(JSON.stringify(await simulate(label,source,devices,perDevice)));
  }
} finally {await db.close();}
