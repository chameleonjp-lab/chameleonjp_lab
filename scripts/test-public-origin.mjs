import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { isCatalogGameUrl, publicPage } from './public-origin.mjs';
import vm from 'node:vm';
import catalog from '../lab-catalog.js';

const old = 'https://chameleonjp-lab.github.io';
const next = 'https://chameleonjp.com';
const source = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const [home, detail, rows] = await Promise.all(['index.html', 'ranking.html', 'catalog/games.json'].map(source));
const games = JSON.parse(rows).games;

test('a migrated catalog entry still resolves to the same lookup key during rollback', () => {
  const entry = { url: next + '/sabasaba/', shareText: 'サバサバ ' + next + '/sabasaba/' };
  assert.deepEqual(catalog.withVerifiedPlayUrl(entry), {url:old+'/sabasaba/',shareText:'サバサバ '+old+'/sabasaba/'});
  assert.equal(entry.url, next + '/sabasaba/');
});

test('both share buttons use the configured public address regardless of row format or visiting site', () => {
  for (const origin of [old, next]) {
    for (const [file, html] of [['index.html', home], ['ranking.html', detail]]) {
      const page = publicPage(file, html, origin);
      const start = page.indexOf('const PUBLIC_GAME_ORIGIN');
      const end = page.indexOf('async function copyText', start);
      assert.ok(start > 0 && end > start);
      // Run the actual share formatter, including the ranking's independent fallback map.
      const aliases = file === 'ranking.html' ? page.slice(page.indexOf('const VERIFIED_PLAY_URL_MOVES'), page.indexOf('function shareTextFor')) : '';
      const format = vm.runInNewContext(aliases + '\n' + page.slice(start, end) + '\nbuildShareMessage',
        {window:{}, location:{origin:origin === old ? next : old}, cleanText:catalog.cleanText, withVerifiedPlayUrl:catalog.withVerifiedPlayUrl});
      for (const row of games) {
        const url = catalog.withVerifiedPlayUrl({url:row.game_url}).url;
        assert.ok(url.startsWith(old + '/'), row.game_slug);
        const target = origin + url.slice(old.length);
        for (const input of [row.game_url, url, next + url.slice(old.length)]) {
          for (const token of [row.game_url, url, next + url.slice(old.length), '']) {
            const shareText = ('本文 ' + token).trim();
            assert.equal(format({url:input, shareText}), '本文' + (token ? ' ' : '\n') + target, row.game_slug);
          }
        }
      }
      const foreign = 'https://chameleonjp.com.example/game/';
      const text = [foreign, next+'/other/', old+'/game/?id=1', old+'/game/#about'].join(' ');
      assert.equal(format({url:old+'/game/',shareText:text}), text + '\n' + origin + '/game/');
      assert.equal(format({url:foreign,shareText:foreign}), foreign);
    }
  }
});

test('only the approved metadata, share address and four sitemap entries change', async () => {
  for (const file of ['index.html','ranking.html','terms.html','inubo-ranking.html','games.html','sitemap.xml']) {
    const original = await source(file);
    assert.equal(publicPage(file, original, old), original);
    const updated = publicPage(file, original, next);
    const fields = updated.match(/<(?:link rel="canonical"|meta (?:property="og:(?:url|image)"|name="twitter:image"))[^>]*>|<loc>[^<]+<\/loc>/g) || [];
    assert.equal(fields.length, {'index.html':4,'ranking.html':0,'games.html':3,'sitemap.xml':4,'terms.html':1,'inubo-ranking.html':1}[file]);
    for (const field of fields) assert.ok(field.includes(next + '/chameleonjp_lab/'),field);
    assert.equal(updated.split(next+'/chameleonjp_lab/').length - original.split(next+'/chameleonjp_lab/').length, fields.length);
    if (file === 'index.html' || file === 'ranking.html') {
      assert.ok(updated.includes('const PUBLIC_GAME_ORIGIN = "'+next+'"'));
      const fallback = html => html.match(/(?:let GAMES|const GAME_PAGES) = (\[[\s\S]*?\n\]);/)?.[1];
      assert.ok(fallback(original));
      assert.equal(fallback(updated), fallback(original));
    }
  }
  for (const invalid of ['',next+'/',next+':1234',next+'.example','http://chameleonjp.com','https://www.chameleonjp.com']) {
    assert.throws(() => publicPage('index.html',home,invalid));
  }
  assert.throws(() => publicPage('index.html',home.replace('rel="canonical"','rel="other"'),next));
});

test('the catalog accepts canonical game links only, without credentials, ports or parameters', () => {
  for (const site of [old, next, 'https://chameleonjp.codeberg.page']) {
    assert.ok(isCatalogGameUrl(site + '/game-v2/'));
    for (const path of ['/', '//game/', '/game/?x', '/game/#x', '/game/../x/', '/a/b/', ':443/game/', ':8443/game/', '.example/game/']) {
      assert.equal(isCatalogGameUrl(site + path), false, site + path);
    }
    assert.equal(isCatalogGameUrl(site.replace('https://', 'https://user@') + '/game/'), false);
  }
});

const validationOrigin = "LAB_PUBLIC_ORIGIN: 'https://chameleonjp.com'";

test('count exports and Lab builds use chameleonjp.com', async () => {
  for (const [workflow, setting] of [
    ['public-play-counts', "LAB_PUBLIC_ORIGIN: 'https://chameleonjp.com'"],
    ['validate-lab', validationOrigin],
  ]) {
    const yaml = await source('.github/workflows/' + workflow + '.yml');
    const build = yaml.split(/^      - /m).filter(step => step.includes('run: npm run build'));
    assert.equal(build.length, 1, workflow);
    assert.ok(build[0].includes('        env:\n          ' + setting + '\n'), workflow);
  }
});

test('public ranking builds read the chosen release directly and reject redirects', async t => {
  const {chameleolPages} = await import('./publish-detail.mjs');
  const saved = process.env.LAB_PUBLIC_ORIGIN;
  t.after(() => {
    if (saved === undefined) delete process.env.LAB_PUBLIC_ORIGIN;
    else process.env.LAB_PUBLIC_ORIGIN = saved;
  });
  const api = 'https://example.test', base = api + '/functions/v1/kamereoru';
  for (const origin of [undefined, next, old]) {
    if (origin === undefined) delete process.env.LAB_PUBLIC_ORIGIN;
    else process.env.LAB_PUBLIC_ORIGIN = origin;
    const release = (origin ?? old) + '/chameleol/release.json';
    const seen = [];
    const pages = await chameleolPages(api, async (url, opts) => {
      assert.equal(opts.redirect, 'error');
      seen.push(String(url));
      if (url === release) return Response.json({env:'production', rankingApi:base});
      const hall = url === base + '/hall-of-fame';
      return Response.json({ok:true, version:hall ? 'a'.repeat(32) : 1, nameCount:0,
        nextAfter:null, restarted:false, rows:[]});
    });
    assert.deepEqual(seen,[release,base+'/ranking?limit=100',base+'/hall-of-fame']);
    assert.equal(pages.release.rankingApi, base);
    await assert.rejects(chameleolPages(api,async () => Response.redirect(old)), /Release unavailable/);
  }
  for (const bad of [next + '/', next + '.example', '', 'http://chameleonjp.com']) {
    process.env.LAB_PUBLIC_ORIGIN = bad;
    await assert.rejects(chameleolPages(api, () => assert.fail('unexpected network access')), /Invalid LAB_PUBLIC_ORIGIN/);
  }
});

test('Lab validation checks canonical browser links without deploying to a second host', async () => {
  const yaml = await source('.github/workflows/validate-lab.yml');
  const steps = yaml.split(/^      - /m).filter(step => step.includes('node scripts/test-ranking-origin-browser.cjs'));
  assert.equal(steps.length, 1);
  assert.ok(steps[0].includes(validationOrigin));
  assert.doesNotMatch(yaml, /github\.io|deploy-pages|upload-pages-artifact|pages:\s*write|vars\.LAB_PUBLIC_ORIGIN/);
  assert.match(yaml, /run: npm test/);
  assert.match(yaml, /npm run test:browser/);
});

test('an hourly statistics retry skips only a current public receipt', async () => {
  const { exportedThisHour } = await import('./count-export-retry.mjs');
  const now = Date.parse('2026-12-31T00:47:00Z');
  const current = { repository: 'chameleonjp-lab/chameleonjp_lab', schema: 1,
    generated_at: '2026-12-31T00:00:00.120000+00:00', sha256: 'b'.repeat(64) };
  const read = (overrides = {}) => async () => Response.json({...current, ...overrides});
  assert.equal(await exportedThisHour(read(), now), true);
  assert.equal(await exportedThisHour(read({generated_at:'2026-12-31T09:00:00+09:00'}), now), true);
  for (const bad of [{ generated_at: '2026-12-30T23:59:59Z' },
    { generated_at: '2026-12-31T00:47:01Z' }, { generated_at:'invalid' },
    { sha256:'' }, { repository:'other' }, { schema:0 }]) {
    assert.equal(await exportedThisHour(read(bad), now), false);
  }
  for (const missing of [async () => { throw new Error('offline'); },
    async () => new Response('not JSON'), async () => new Response(null, {status:503})]) {
    assert.equal(await exportedThisHour(missing, now), false);
  }
  const workflow = await source('.github/workflows/public-play-counts.yml');
  assert.ok(workflow.includes("- cron: '17 * * * *'"));
  assert.ok(workflow.includes("- cron: '47 * * * *'"));
  assert.ok(workflow.includes("github.event_name == 'schedule' && github.event.schedule == '47 * * * *'"));
  assert.ok(workflow.includes('push:\n    branches: [main]\n    paths:'));
  assert.equal(workflow.split("if: steps.retry.outputs.current != 'true'").length - 1, 3);
  assert.ok(workflow.includes('test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$GITHUB_SHA"'));
  assert.ok(!workflow.includes('actions/deploy-pages'));
});
