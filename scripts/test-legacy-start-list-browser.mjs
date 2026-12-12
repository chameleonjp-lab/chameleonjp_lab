import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {chromium,webkit} from 'playwright';

const modes = ['elevator_jump_hard_ej6_lift5','elevator_jump_normal_ej6_lift5','galaxy_shark',
  'liquid_reversi','mojisu_mahou','otoshidama_chinchiro','rotation_reversi','tsunawataru'];
const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path,root),'utf8');
const db = new PGlite();

try {
  await db.exec(`create role anon;create role authenticated;create schema private;
    create table public.games(game_slug text primary key,is_active boolean);
    create function private.get_game_player_counts_v1(text) returns table(play_count int) language sql as 'select 0';
    create table private.takkeu_guest_plays_v1(id int);
    create table private.iroate_guest_plays_v1(id int);
    create table private.ironarabe_guest_plays_v1(id int);`);
  await db.exec(await read('docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql'));
  await db.exec(await read('docs/chameleonjp-lab/sql/legacy-start-receipt-list-v1.sql'));
  for (const slug of modes) {
    await db.query('insert into public.games values ($1,true)',[slug]);
    await db.query('insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) values($1,0)',[slug]);
  }
  await db.exec('set role anon');
  await assert.rejects(db.query("select public.lab_record_play_start_list_v1('galaxy_shark',array[]::uuid[])"),/1 to 16/);
  await assert.rejects(db.query("select public.lab_record_play_start_list_v1('galaxy_shark',array_fill(gen_random_uuid(),array[17]))"),/1 to 16/);
  await db.exec('reset role');
  for (const engine of [chromium,webkit]) {
    const browser = await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH} : {});
    const base = engine===chromium ? 'https://chameleonjp-lab.github.io/chameleonjp_lab/' : 'https://chameleonjp.com/chameleonjp_lab/';
    try {
      let measuredPosts = 0;
      for (const slug of modes) {
        const page = await browser.newPage({serviceWorkers:'block'});
        page.setDefaultTimeout(8000);
        const ids = Array.from({length:8},()=>randomUUID());
        const calls=[], bodies=[];
        let lostReply = slug === 'galaxy_shark';
        await page.route('**/*',async route => {
          const url=new URL(route.request().url());
          if (url.origin!==new URL(base).origin) return route.abort();
          if (url.pathname.endsWith('/probe.html')) {
            return route.fulfill({contentType:'text/html',body:'<script type="module">import {recordPlayStart} from "./play-start.js";window.start=recordPlayStart;</script>'});
          }
          if (['play-start.js','play-start-backup.mjs','play-start-batch.mjs'].includes(url.pathname.split('/').at(-1))) {
            const body=(await read(url.pathname.split('/').at(-1)))
              .replace(/^const path = .*;$/m, "const path = '/fixture/';");
            return route.fulfill({contentType:'text/javascript',body});
          }
          if (url.pathname!=='/fixture/lab_record_play_start_list_v1') return route.abort();
          assert.equal(route.request().method(),'POST');
          const args=route.request().postDataJSON();
          assert.equal(args.p_game_slug,slug);
          assert.deepEqual(args.p_play_ids,ids);
          calls.push(route.request().method()); bodies.push(args);
          const {rows:[result]}=await db.query('select public.lab_record_play_start_list_v1($1,$2::uuid[]) as ids',[slug,args.p_play_ids]);
          if(lostReply){lostReply=false;return route.abort();}
          return route.fulfill({json:result.ids});
        });
        await page.goto(base+'probe.html');await page.waitForFunction(()=>typeof window.start==='function');
        await page.evaluate(({slug,ids}) => {
          for(const id of ids) {
            if (!window.start(slug,{id})) throw Error('Failed to persist '+slug);
          }
          // Journal discovery may finish after pagehide. Resume with an elapsed
          // window so both cold and warm startup paths can send.
          window.dispatchEvent(new Event('pagehide'));
          const real=Date.now.bind(Date);
          Date.now=()=>real()+61000;
          window.dispatchEvent(new Event('online'));
        },{slug,ids});
        if(slug==='galaxy_shark') {
          await page.waitForFunction(()=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2'))?.attempts>0);
          await page.evaluate(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+3*60000;window.dispatchEvent(new Event('online'));});
        }
        await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('chameleonjp-lab:play-start-retained:v2:')));
        assert.equal(calls.length,slug==='galaxy_shark'?2:1);
        if(calls.length===2)assert.deepEqual(bodies[0],bodies[1]);
        const mixed=await db.query('select public.lab_record_play_start_v1($1,$2) as accepted',[ids[0],slug]);
        assert.equal(mixed.rows[0].accepted,true);
        const count=await db.query('select count(*)::int n from private.lab_counted_starts_v1 where play_id=any($1::uuid[])',[ids]);
        assert.equal(count.rows[0].n,8);
        measuredPosts+=calls.length;
        await page.close();
      }
      console.log(engine.name()+': 64 starts, '+measuredPosts+' POSTs including 1 lost response retry, 64 distinct receipts.');
    } finally {await browser.close();}
  }
} finally {await db.close();}
