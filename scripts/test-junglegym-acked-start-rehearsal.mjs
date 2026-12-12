import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import { deliverJungleLegacy } from './fixtures/junglegym-acked-start-rehearsal.mjs';

const modeList=['normal','hard','oni_hard'];
const run=(mode='normal')=>({p_run_id:'00000000-0000-4000-8000-000000000001',p_player_key:'00000000-0000-4000-8000-000000000002',p_mode:mode,p_display_name:'Player'});
const turn=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
function fixture(){
  const tails=new Map(), proofs=new Map(), calls=[];
  let startRule=async()=>true, finishRule=async()=>true;
  const ports={
    async lock(id,fn){
      const next=(tails.get(id)??Promise.resolve()).then(fn);
      tails.set(id,next.catch(()=>{}));
      return next;
    },
    read:async id=>proofs.get(id),
    write:async (id,proof)=>proofs.set(id,structuredClone(proof)),
    start:async r=>{calls.push(['start',r.p_run_id,r.p_mode]);return startRule(r);},
    finish:async (r,score)=>{calls.push(['finish',r.p_run_id,score]);return finishRule(r,score);},
  };
  return {ports,calls,proofs,start:f=>startRule=f,finish:f=>finishRule=f};
}
test('held positive reply serializes start and result in each mode',async()=>{
  for(const mode of modeList){
    const a=fixture(), r=run(mode);
    let release;
    a.start(()=>new Promise(resolve=>{release=resolve;}));
    const first=deliverJungleLegacy(a.ports,r);
    await turn();
    const second=deliverJungleLegacy(a.ports,r,100);
    await turn();
    assert.deepEqual(a.calls,[['start',r.p_run_id,mode]]);
    release(true);
    assert.equal(await first,true);
    assert.equal(await second,true);
    assert.deepEqual(a.calls.map(x=>x[0]),['start','finish']);
  }
});
test('returned false does not become a reusable proof', async()=>{
  const a=fixture(),r=run();a.start(async()=>false);
  assert.equal(await deliverJungleLegacy(a.ports,r),false);
  assert.equal(a.proofs.size,0);
  a.start(async()=>true);
  assert.equal(await deliverJungleLegacy(a.ports,r,20),true);
  assert.deepEqual(a.calls.map(x=>x[0]),['start','start','finish']);
});
test('older partial proof and changed player, mode or name never skip start', async()=>{
  for(const key of ['partial','p_player_key','p_mode','p_display_name']){
    const a=fixture(),r=run();
    await deliverJungleLegacy(a.ports,r);
    const proof=a.proofs.get(r.p_run_id);
    if(key==='partial') a.proofs.set(r.p_run_id,{id:r.p_run_id,mode:r.p_mode});
    else proof[key]='different';
    a.calls.length=0;
    await deliverJungleLegacy(a.ports,r,50);
    assert.deepEqual(a.calls.map(x=>x[0]),['start','finish']);
  }
});
test('first result false allows one same-ID compatibility check, not a loop', async()=>{
  const a=fixture(),r=run();
  await deliverJungleLegacy(a.ports,r);
  a.calls.length=0;
  a.finish(async()=>false);
  assert.equal(await deliverJungleLegacy(a.ports,r,75),false);
  assert.deepEqual(a.calls.map(x=>x[0]),['finish','start','finish']);
  assert.ok(a.calls.every(x=>x[1]===r.p_run_id));
});
test('network exceptions do not discard work or provoke a second request', async()=>{
  const a=fixture(),r=run();
  await deliverJungleLegacy(a.ports,r);a.calls.length=0;
  a.finish(async()=>{throw Error('lost response')});
  await assert.rejects(deliverJungleLegacy(a.ports,r,70),/lost response/);
  assert.deepEqual(a.calls.map(x=>x[0]),['finish']);
});
test('storage read or write failure uses conservative current path', async()=>{
  const a=fixture(),r=run();
  a.ports.read=async()=>{throw Error('read blocked')};
  a.ports.write=async()=>{throw Error('write blocked')};
  assert.equal(await deliverJungleLegacy(a.ports,r,85),true);
  assert.equal(a.proofs.size,0);
  assert.deepEqual(a.calls.map(x=>x[0]),['start','finish']);
});
test('identity is captured before waiting for the per-run lock', async()=>{
  const a=fixture(),r=run();
  let release;const orig=a.ports.lock;
  a.ports.lock=async(id,fn)=>{await new Promise(ok=>{release=ok});return orig(id,fn);};
  const p=deliverJungleLegacy(a.ports,r);
  await turn();
  r.p_mode='hard';release();
  assert.equal(await p,true);
  assert.equal(a.calls[0][2],'normal');
});
test('invalid result is refused before any RPC', async()=>{
  const a=fixture(),r=run();
  for(const bogus of [0,1001,NaN,null])
    assert.equal(await deliverJungleLegacy(a.ports,r,bogus),false);
  assert.deepEqual(a.calls,[]);
});

test('inherited/defaulted fields are not a committed identity proof', async()=>{
  const a=fixture(),r=run();
  await deliverJungleLegacy(a.ports,r);
  const inherited=Object.create(a.proofs.get(r.p_run_id));
  a.ports.read=async()=>inherited;
  a.calls.length=0;
  assert.equal(await deliverJungleLegacy(a.ports,r,75),true);
  assert.deepEqual(a.calls.map(x=>x[0]),['start','finish']);
});

test('checked-in PostgreSQL accepts a valid replay and never overwrites a conflicting result', async()=>{
  const db=await PGlite.create();
  try{
    await db.exec('create role anon; create role authenticated;');
    const text=await readFile(new URL('../docs/chameleonjp-lab/sql/junglegym-ranking-v1.sql',import.meta.url),'utf8');
    const marker=text.indexOf('lock table public.games');
    assert.ok(marker>0);
    await db.exec(text.slice(0,marker)+'commit;');
    const sql=async(q,p)=>(await db.query(q,p)).rows[0]?.accepted;
    const proofs=new Map(), requests=[];
    const ports={
      lock:async(_,fn)=>fn(),
      read:async(id)=>proofs.get(id),
      write:async(id,p)=>proofs.set(id,structuredClone(p)),
      start:async r=>{
        requests.push('start');
        return sql('select public.junglegym_start_v1($1,$2,$3,$4) accepted',
          [r.p_run_id,r.p_player_key,r.p_mode,r.p_display_name]);
      },
      finish:async(r,s)=>{
        requests.push('finish');
        return sql('select public.junglegym_finish_v1($1,$2,$3) accepted',[r.p_run_id,r.p_player_key,s]);
      },
    };
    for(const [i,mode] of modeList.entries()){
      const r={...run(mode),p_run_id:'00000000-0000-4000-8000-00000000001'+i};
      assert.equal(await deliverJungleLegacy(ports,r,50),true);
      requests.length=0;
      assert.equal(await deliverJungleLegacy(ports,r,50),true);
      assert.deepEqual(requests,['finish']);
      requests.length=0;
      assert.equal(await deliverJungleLegacy(ports,r,51),false);
      assert.deepEqual(requests,['finish','start','finish']);
      const actual=(await db.query(
        'select score,mode from jungle_gym_ranking.runs where run_id=$1',[r.p_run_id])).rows[0];
      assert.deepEqual(actual,{score:50,mode});
    }
    assert.deepEqual((await db.query('select count(*)::int as n from jungle_gym_ranking.runs')).rows,[{n:3}]);
  }finally{await db.close();}
});
