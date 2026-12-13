import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname,resolve,sep } from 'node:path';

const engine=process.env.START_COUNT_ENGINE||'chromium';
const browsers=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const {PGlite}=createRequire(import.meta.url)(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const game=process.env.PORCH_CHECKOUT;
assert.ok(game,'a pinned Porch Pirate checkout is required');
const fixture=new URL('../',import.meta.url);
const common=new Map(await Promise.all(['play-start.js','play-start-backup.mjs'].map(async name=>[name,await readFile(new URL(name,fixture))])));
const readSql=name=>readFile(new URL('docs/chameleonjp-lab/sql/'+name,fixture),'utf8');
const browser=await browsers[engine].launch(engine==='chromium'
  ? {args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']} : {});
const db=new PGlite();
const home='https://chameleonjp.com/porch_pirate/';
const origin=new URL(home).origin;
const rpc='https://mlpnjgezrnhdxsxolyzj.supabase.co/rest/v1/rpc/lab_record_play_start';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.glb':'model/gltf-binary','.webp':'image/webp','.mp3':'audio/mpeg','.css':'text/css','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png'};
const journalName='porch-pirate:play-start-fallback:v1';
const slug='porch_pirate';
const t=Date.parse('2026-12-12T12:00:00Z');
const count=17;
async function until(read,predicate,label) {
  const end=Date.now()+12000;
  let last;
  do {
    last=await read();
    if(predicate(last))return last;
    await new Promise(r=>setTimeout(r,50));
  } while(Date.now()<end);
  assert.fail(label+': '+JSON.stringify(last));
}
const pending=page=>page.evaluate(async journalName=>{
  const all=new Map();
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('chameleonjp-lab:play-start-retained:v2:') && !k.startsWith('chameleonjp-lab:play-start:v1:')) continue;
      const row=JSON.parse(localStorage.getItem(k));
      if(row?.slug==='porch_pirate')all.set(row.id,row.time);
    }
  } catch {}
  const {listFallback}=await import('/chameleonjp_lab/play-start-backup.mjs');
  for (const {id,time} of (await listFallback()).filter(row=>row.slug==='porch_pirate')) all.set(id,time);
  const backup=await new Promise((ok,no)=>{
    const request=indexedDB.open(journalName,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('receipts',{keyPath:'id'});
    request.onsuccess=()=>ok(request.result);
    request.onerror=()=>no(request.error);
  });
  try {
    const rows=await new Promise((ok,no)=>{
      const request=backup.transaction('receipts').objectStore('receipts').getAll();
      request.onsuccess=()=>ok(request.result);
      request.onerror=()=>no(request.error);
    });
    for(const {id,startedAt} of rows){if(all.has(id)&&all.get(id)!==startedAt)throw Error('handoff timestamp differs');all.set(id,startedAt);}
  } finally {backup.close();}
  return [...all];
},journalName);
const wake=(page,now)=>page.evaluate(now=>{
  window.fixtureNow=now;
  window.fixtureOnline=true;
  window.dispatchEvent(new Event('online'));
},now);
try {
  // Both checked-in receiver SQL routines run in a disposable database.
  // Only unrelated game/catalog rows and aggregate statistics are scaffolded.
  await db.exec(`
    create role anon;create role authenticated;create schema private;
    create table public.games(game_slug text primary key,is_active boolean);
    create function private.get_game_player_counts_v1(text)
      returns table(play_count int) language sql as 'select 0';
    create table private.takkeu_guest_plays_v1(id int);
    create table private.iroate_guest_plays_v1(id int);
    create table private.ironarabe_guest_plays_v1(id int);`);
  await db.exec(await readSql('lab-counted-starts-v1.sql'));
  await db.exec(await readSql('legacy-start-receipt-list-v1.sql'));
  await db.exec(`insert into public.games values ('porch_pirate',true);
    insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) values('porch_pirate',0);`);
  for(const [denied,loseFirst,missingList=false] of [[false,false],[true,false],[true,true],[true,false,true]]) {
    const ctx=await browser.newContext({viewport:{width:402,height:700},hasTouch:true,locale:'ja-JP',serviceWorkers:'block'});
    const posted=[], errors=[];
    let drop=loseFirst;
    await db.exec('truncate private.lab_counted_starts_v1');
    try {
      await ctx.addInitScript(({t,denied})=>{
        window.fixtureNow=t;
        window.fixtureOnline=false;
        Date.now=()=>window.fixtureNow;
        Object.defineProperty(navigator,'onLine',{get:()=>window.fixtureOnline});
        if(denied)Object.defineProperty(window,'localStorage',{get(){throw new DOMException('fixture LocalStorage denied','SecurityError');}});
      },{t,denied});
      await ctx.routeWebSocket('**/*',ws=>ws.close());
      await ctx.route('**/*',async route=>{
        try {
          const req=route.request(),u=new URL(req.url());
          if(u.href===rpc+'_list_v1'||u.href===rpc+'_v1'){
            const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'apikey,content-type'};
            if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
            assert.equal(req.method(),'POST');
            const p=req.postDataJSON();
            assert.equal(p.p_game_slug,slug);
            const began=performance.now();
            const ids=p.p_play_ids??[p.p_play_id];
            assert.ok(ids.length>=1&&ids.length<=16);
            const isList=u.href.endsWith('_list_v1');
            assert.equal(isList,!!p.p_play_ids);
            if(missingList&&isList){
              posted.push({ids,missing:true,dbRoundTripMs:0,bytes:Buffer.byteLength(req.postData()),response:0});
              return route.fulfill({status:404,headers:cors});
            }
            const reply=isList
              ? (await db.query('select public.lab_record_play_start_list_v1($1,$2::uuid[]) as ids',
                  [p.p_game_slug,'{'+ids.join(',')+'}'])).rows[0].ids
              : (await db.query('select public.lab_record_play_start_v1($1::uuid,$2) as accepted',
                  [ids[0],p.p_game_slug])).rows[0].accepted;
            posted.push({ids,dbRoundTripMs:performance.now()-began,bytes:Buffer.byteLength(req.postData()),response:Buffer.byteLength(JSON.stringify(reply))});
            if(drop){drop=false;return route.abort('failed');}
            return route.fulfill({json:reply,headers:cors});
          }
          if(u.origin===origin && u.pathname.startsWith('/chameleonjp_lab/')){
            const name=u.pathname.split('/').at(-1);
            const bytes=common.get(name);
            if(bytes)return route.fulfill({contentType:'text/javascript',body:bytes});
          }
          if(!u.href.startsWith(home)||req.method()!=='GET')return route.abort();
          const rel=decodeURIComponent(u.pathname.slice('/porch_pirate/'.length)||'index.html');
          const path=resolve(game,rel);
          if(!path.startsWith(resolve(game)+sep))return route.abort();
          const bytes=await readFile(path).catch(()=>null);
          if(!bytes)return route.fulfill({status:404});
          return route.fulfill({contentType:types[extname(path)]||'application/octet-stream',body:bytes});
        } catch(e){errors.push(e);await route.abort().catch(()=>{});}
      });
      let page=await ctx.newPage();
      await page.goto(home);
      await page.locator('#begin:enabled').waitFor({state:'visible'});
      assert.equal(posted.length,0);
      assert.deepEqual(await pending(page),[],'home is not a start');
      assert.equal(await page.evaluate(async now=>{
        const {reserveRotationLegacyList}=await import('/chameleonjp_lab/play-start-backup.mjs');
        try {
          await reserveRotationLegacyList([
            {id:'00000000-0000-4000-8000-000000000099',slug:'porch_pirate',mode:'default',time:now-60000,batch:false},
            {id:'00000000-0000-4000-8000-000000000100',slug:'rotation_reversi',mode:'default',time:now-60000,batch:false}
          ],now,now+60000);
        }catch(error){return /Invalid Rotation journal row/.test(error.message);}
        return false;
      },t),true,'one transaction must reject mixing games');
      const restart=page.getByRole('button',{name:'この日を最初から',exact:true});
      await page.locator('#begin').click();
      await page.locator('#controls').click();
      await restart.waitFor({state:'visible'});
      await page.getByRole('button',{name:'監視に戻る',exact:true}).click();
      const started=await until(()=>pending(page),rows=>rows.length===1,'resume must not create another start');
      for(let i=1;i<count;i++){
        await page.locator('#controls').click();
        await restart.click();
      }
      const before=await until(()=>pending(page),x=>x.length===count,'real starts were not all persisted');
      assert.ok(before.some(([id])=>id===started[0][0]));
      const expectedGroup=16;
      const acceptedGroup=missingList?1:expectedGroup;
      assert.equal(new Set(before.map(([id])=>id)).size,count);
      assert.ok(before.every(([,time])=>time===t));
      assert.equal(posted.length,0,'offline starts must not POST');
      await page.close();

      page=await ctx.newPage();
      await page.goto(home);
      await wake(page,t+59999);
      const after=await until(()=>pending(page),x=>x.length===count,'two durable layers lost a start on handoff');
      assert.deepEqual([...after].sort(),[...before].sort());
      assert.equal(posted.length,0,'no network start before the initial window');
      let firstFlush=t+120000;
      if(loseFirst||missingList){
        await wake(page,t+120000);
        const mark=page=>page.evaluate(async ()=>{
          const {readLegacyRetry}=await import('/chameleonjp_lab/play-start-backup.mjs');
          try { return JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2')); }
          catch { return readLegacyRetry(); }
        });
        const retry=await until(()=>mark(page),x=>x?.attempts===1,'lost response must record backoff');
        assert.ok(Number.isSafeInteger(retry.due)&&retry.due>t+120000,'retry must wait after a lost reply');
        firstFlush=retry.due;
        assert.equal(posted.length,1);
        assert.equal(posted[0].ids.length,expectedGroup,'first request while recovering durable starts was underfilled');
        assert.deepEqual((await pending(page)).sort(),before.toSorted());
        assert.equal((await db.query('select count(*)::int as count from private.lab_counted_starts_v1')).rows[0].count,missingList?0:expectedGroup);
        if(loseFirst){
          await page.close();
          page=await ctx.newPage();
          await page.goto(home);
        }
      }
      const remaining=new Map(before);
      for(let wave=0;remaining.size>0&&wave<count;wave++){
        await wake(page,firstFlush+wave*60000);
        const take=Math.min(acceptedGroup,remaining.size);
        const index=wave+(loseFirst||missingList?1:0);
        const afterAck=await until(()=>pending(page),x=>x.length===remaining.size-take,'ACK did not leave the expected durable remainder (previous request sizes '+JSON.stringify(posted.map(x=>x.ids.length))+')');
        assert.equal(posted.length,index+1,'one committed request per wave');
        const acked=posted[index].ids;
        assert.equal(acked.length,take);
        for(const id of acked) assert.ok(remaining.delete(id),'ACK must identify an original, still-pending start exactly once');
        assert.deepEqual(afterAck.toSorted(),[...remaining].toSorted(),'ACK must retire exactly its IDs and preserve every other timestamp');
        const expectedCommitted=new Set(posted.filter(x=>!x.missing).flatMap(x=>x.ids)).size;
        assert.equal((await db.query('select count(*)::int as count from private.lab_counted_starts_v1')).rows[0].count,expectedCommitted,'receiver must count each original exactly once, even mid-replay');
      }
      assert.equal(remaining.size,0);
      const grouped=posted.slice(loseFirst||missingList?1:0);
      assert.deepEqual(grouped.map(x=>x.ids.length),acceptedGroup===16?[16,1]:Array(count).fill(1));
      // A reopen can change storage enumeration for starts with identical times.
      // The protocol guarantees stable individual IDs, not an identical list envelope.
      if(loseFirst)assert.ok(posted[0].ids.every(id=>grouped.some(x=>x.ids.includes(id))),'every committed ID from the lost reply must be retried');
      assert.deepEqual(grouped.flatMap(x=>x.ids).sort(),before.map(([id])=>id).sort());
      assert.equal((await db.query('select count(*)::int as count from private.lab_counted_starts_v1')).rows[0].count,count);
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({engine,storage:denied?'indexeddb-only':'local-storage',games:count,
        lostAck:loseFirst,missingList,postCount:posted.length,isolatedQueryMs:posted.map(x=>Number(x.dbRoundTripMs.toFixed(3))),listSizes:posted.map(x=>x.ids.length),sentJsonBytes:posted.reduce((n,x)=>n+x.bytes,0),
        receivedJsonBytes:posted.reduce((n,x)=>n+x.response,0)}));
    } catch(e){throw new AggregateError([e,...errors],denied?'indexeddb-only':'local-storage');}
    finally {await ctx.close();}
  }
} finally {await browser.close();await db.close();}
