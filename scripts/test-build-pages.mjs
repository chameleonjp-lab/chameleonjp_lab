import './domain-transfer/test-release.mjs';
import './test-public-origin.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rename, symlink, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./build-pages.mjs', import.meta.url));
const rootFiles = ['index.html', 'games.html', 'sitemap.xml', 'lab-catalog.js', 'lab-directory.css', 'arcade-at-dusk.webp', 'park-map.webp', 'game-posters.webp', 'game-list.png', 'ranking.html', 'ranking-files.mjs', 'terms.html', 'play-start.js', 'play-start-batch.mjs', 'play-start-backup.mjs', 'play-start-retain.js', 'lab-audio.js', 'midnight-carousel.mp3', 'ikagetto-ranking.js', 'junglegym-ranking.js', 'songen3-online-ranking.js', 'inubo-ranking.html', 'inubo-ranking.js', 'inubo-data.js', 'chameleol-ranking.js', 'chameleol-hof.css', 'chameleol-hof.js', 'IMG_7589.JPG', 'banner'];
const translations = [
  'common.js', 'ranking.js', 'games-1.js', 'games-2.js', 'games-3.js',
  'extras.js', 'hall.js', 'chameleol-time-attack.js', 'terms-1.js', 'terms-2.js', 'terms-3.js',
  'runtime.js', 'language.css'
];
const files = [...rootFiles, ...translations.map(file => 'i18n/' + file)];
const sha = 'a'.repeat(40);
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'lab-pages-'));
  t.diagnostic(`Retained synthetic fixture: ${root}`);
  await mkdir(join(root, 'i18n'));
  for (const file of files) await writeFile(join(root, file), `fixture:${file}`, { flag: 'wx' });
  return root;
}
const build = (root, commit = sha, preload, refresh = '0', origin) => spawnSync(process.execPath, [...(preload ? ['--import', preload] : []), script], {
  cwd: root, env: { ...process.env, GITHUB_SHA: commit, LAB_REFRESH_GAME_GUIDE: refresh, LAB_PUBLIC_ORIGIN: origin }, encoding: 'utf8', timeout: 15000
});
async function oldOutput(root) {
  await mkdir(join(root, 'dist'));
  await writeFile(join(root, 'dist/stale.js'), 'old build', { flag: 'wx' });
}
async function verify(root, commit = sha) {
  assert.deepEqual((await readdir(join(root, 'dist', 'records'))).sort(),
    ['index.html', 'indexed.mjs', 'languages.mjs', 'page.mjs', 'pending.mjs', 'records.mjs', 'style.css']);
  assert.deepEqual((await readdir(join(root, 'dist'))).sort(), [...rootFiles, 'i18n', 'records', '.nojekyll', 'release.json'].sort());
  // Operator tools remain outside the released ranking artifact.
  assert.ok(!(await readdir(join(root, 'dist'))).some(name => name.startsWith('ranking-archive')));
  for (const file of files) assert.equal(await readFile(join(root, 'dist', file), 'utf8'), `fixture:${file}`);
  assert.deepEqual(JSON.parse(await readFile(join(root, 'dist/release.json'), 'utf8')), { commit });
}
const retained = async root => (await readdir(root)).filter(n => n.startsWith('.lab-pages-previous-'));

test('Pages allowlist and commit are unchanged; stale output is retained outside artifact', async t => {
  const root = await fixture(t);
  await writeFile(join(root, '.env'), 'PRIVATE_TEST_VALUE', { flag: 'wx' });
  await mkdir(join(root, 'docs'));
  await writeFile(join(root, 'docs/private.md'), 'development only', { flag: 'wx' });
  await oldOutput(root);
  const run = build(root);
  assert.equal(run.status, 0, run.stderr);
  await verify(root);
  const backups = await retained(root);
  assert.equal(backups.length, 1);
  assert.equal(await readFile(join(root, backups[0], 'dist/stale.js'), 'utf8'), 'old build');
  const again = build(root, 'b'.repeat(40));
  assert.equal(again.status, 0, again.stderr);
  await verify(root, 'b'.repeat(40));
  assert.equal((await retained(root)).length, 2);
  const previousRelease = (await retained(root)).find(n => n !== backups[0]);
  assert.deepEqual(JSON.parse(await readFile(join(root, previousRelease, 'dist/release.json'), 'utf8')), { commit: sha });
});

test('fresh output builds without a previous-output backup', async t => {
  const root = await fixture(t);
  const run = build(root);
  assert.equal(run.status, 0, run.stderr);
  await verify(root);
  assert.deepEqual(await retained(root), []);
});

test('the deployment build switches actual share and search URLs and can return to the default', async t => {
  const root = await fixture(t);
  const pages = ['index.html', 'games.html', 'terms.html', 'inubo-ranking.html', 'ranking.html', 'sitemap.xml'];
  for (const file of pages) await writeFile(join(root, file), await readFile(new URL('../' + file, import.meta.url)));
  for (const origin of ['https://chameleonjp.com', undefined]) {
    const result = build(root, sha, undefined, '0', origin);
    assert.equal(result.status, 0, result.stderr);
    const expected = origin ?? 'https://chameleonjp-lab.github.io';
    const output = file => readFile(join(root, 'dist', file), 'utf8');
    for (const file of ['index.html', 'ranking.html']) {
      assert.ok((await output(file)).includes('const PUBLIC_GAME_ORIGIN = "' + expected + '"'), file);
    }
    assert.ok((await output('games.html')).includes('rel="canonical" href="' + expected + '/chameleonjp_lab/games.html"'));
    assert.ok((await output('sitemap.xml')).includes('<loc>' + expected + '/chameleonjp_lab/</loc>'));
  }
});

test('two catalog timeouts publish the checked-in guide with the current release', async t => {
  const root = await fixture(t);
  const index = 'const SUPABASE_URL = "https://catalog.example";\nconst SUPABASE_PUBLISHABLE_KEY = "test";';
  await writeFile(join(root, 'index.html'), index);
  const preload = join(root, 'catalog-timeout.mjs');
  await writeFile(preload, `let attempts = 0;
globalThis.fetch = async () => {
  console.log('catalog attempt', ++attempts);
  throw new DOMException('Timed out', 'TimeoutError');
};`);
  const run = build(root, sha, preload, '1');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /catalog attempt 2/);
  assert.match(run.stderr, /Catalog refresh failed after retry.*Timed out/);
  assert.equal(await readFile(join(root, 'dist/games.html'), 'utf8'), 'fixture:games.html');
  assert.deepEqual(JSON.parse(await readFile(join(root, 'dist/release.json'), 'utf8')), { commit: sha });
});

test('a repeated catalog service error publishes the checked-in guide', async t => {
  const root = await fixture(t);
  await writeFile(join(root, 'index.html'), 'const SUPABASE_URL = "https://catalog.example";\nconst SUPABASE_PUBLISHABLE_KEY = "test";');
  const preload = join(root, 'catalog-service-error.mjs');
  await writeFile(preload, `let attempts = 0;
globalThis.fetch = async () => {
  console.log('catalog attempt', ++attempts);
  return new Response(null, { status: 503 });
};`);
  const run = build(root, sha, preload, '1');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /catalog attempt 2/);
  assert.match(run.stderr, /HTTP 503/);
  assert.equal(await readFile(join(root, 'dist/games.html'), 'utf8'), 'fixture:games.html');
  assert.deepEqual(JSON.parse(await readFile(join(root, 'dist/release.json'), 'utf8')), { commit: sha });
});

test('a rejected catalog request still fails the build and preserves the previous output', async t => {
  const root = await fixture(t);
  await oldOutput(root);
  await writeFile(join(root, 'index.html'), 'const SUPABASE_URL = "https://catalog.example";\nconst SUPABASE_PUBLISHABLE_KEY = "test";');
  const preload = join(root, 'catalog-rejected.mjs');
  await writeFile(preload, 'globalThis.fetch = async () => new Response(null, { status: 403 });');
  const run = build(root, sha, preload, '1');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /Active catalog returned HTTP 403/);
  assert.equal(await readFile(join(root, 'dist/stale.js'), 'utf8'), 'old build');
});

test('invalid commit and missing input preserve the existing artifact', async t => {
  const root = await fixture(t);
  await oldOutput(root);
  assert.notEqual(build(root, 'not-a-sha').status, 0);
  assert.equal(await readFile(join(root, 'dist/stale.js'), 'utf8'), 'old build');
  await rename(join(root, 'banner'), join(root, 'saved-banner'));
  assert.notEqual(build(root).status, 0);
  assert.equal(await readFile(join(root, 'dist/stale.js'), 'utf8'), 'old build');
  assert.equal(await readFile(join(root, 'saved-banner'), 'utf8'), 'fixture:banner');
  assert.deepEqual(await retained(root), []);
});

for (const kind of ['file', 'symlink', 'dangling']) {
  test(`unsafe dist ${kind} is rejected without changing target`, async t => {
    const root = await fixture(t);
    if (kind === 'file') await writeFile(join(root, 'dist'), 'preserve-file', { flag: 'wx' });
    else {
      if (kind === 'symlink') {
        await mkdir(join(root, 'target'));
        await writeFile(join(root, 'target/marker'), 'preserve-target', { flag: 'wx' });
      }
      await symlink(join(root, 'target'), join(root, 'dist'));
    }
    const run = build(root);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /Unsafe output path/);
    if (kind === 'file') assert.equal(await readFile(join(root, 'dist'), 'utf8'), 'preserve-file');
    else assert.equal((await lstat(join(root, 'dist'))).isSymbolicLink(), true);
    if (kind === 'symlink') assert.equal(await readFile(join(root, 'target/marker'), 'utf8'), 'preserve-target');
  });
}

for (const kind of ['symlink', 'directory']) {
  test(`unsafe input ${kind} is rejected and prior output retained`, async t => {
    const root = await fixture(t);
    await oldOutput(root);
    await rename(join(root, 'banner'), join(root, 'saved-banner'));
    if (kind === 'symlink') await symlink(join(root, 'saved-banner'), join(root, 'banner'));
    else await mkdir(join(root, 'banner'));
    const run = build(root);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /Unsafe source path/);
    assert.equal(await readFile(join(root, 'dist/stale.js'), 'utf8'), 'old build');
    assert.equal(await readFile(join(root, 'saved-banner'), 'utf8'), 'fixture:banner');
  });
}

test('injected copy failure retains partial stage and leaves old artifact untouched', async t => {
  const root = await fixture(t);
  await oldOutput(root);
  const preload = join(root, 'fail-copy.mjs');
  await writeFile(preload, `import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
const original=fs.copyFile;
fs.copyFile=async (...args)=>{if(String(args[0]).endsWith('/ranking.html')) throw new Error('injected copy failure');return original(...args);};
syncBuiltinESMExports();`, { flag: 'wx' });
  const run = build(root, sha, preload);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /injected copy failure/);
  assert.equal(await readFile(join(root, 'dist/stale.js'), 'utf8'), 'old build');
  const stages = (await readdir(root)).filter(n => n.startsWith('.lab-pages-build-'));
  assert.equal(stages.length, 1);
  assert.equal(await readFile(join(root, stages[0], 'index.html'), 'utf8'), 'fixture:index.html');
  assert.deepEqual(await retained(root), []);
});

test('injected promotion failure retains old artifact and complete staged output', async t => {
  const root = await fixture(t);
  await oldOutput(root);
  const preload = join(root, 'fail-promotion.mjs');
  await writeFile(preload, `import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { basename } from 'node:path';
const original=fs.rename;
fs.rename=async (...args)=>{if(basename(args[0]).startsWith('.lab-pages-build-')) throw new Error('injected promotion failure');return original(...args);};
syncBuiltinESMExports();`, { flag: 'wx' });
  const run = build(root, sha, preload);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /injected promotion failure/);
  await assert.rejects(lstat(join(root, 'dist')), { code: 'ENOENT' });
  const backups = await retained(root);
  assert.equal(backups.length, 1);
  assert.equal(await readFile(join(root, backups[0], 'dist/stale.js'), 'utf8'), 'old build');
  const stages = (await readdir(root)).filter(n => n.startsWith('.lab-pages-build-'));
  assert.equal(stages.length, 1);
  assert.deepEqual((await readdir(join(root, stages[0]))).sort(), [...rootFiles, 'i18n', 'records', '.nojekyll', 'release.json'].sort());
});

test('static directory follows active modes, moved URLs and escaped catalog text', async () => {
  const { renderGuide } = await import('./game-guide.mjs');
  const source = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
  const index = await source('index.html');
  const guide = await source('games.html');
  const { games } = JSON.parse(await source('catalog/games.json'));
  const normal = games.find(game => game.game_slug === 'sabasaba_normal');
  const endless = games.find(game => game.game_slug === 'sabasaba_endless');
  const tiger = games.find(game => game.game_slug === 'torani_yasashiku');
  const rows = [normal, endless, { ...tiger, title: 'A & B', description: '<example>' },
    { ...tiger, game_slug: 'hidden_game', is_active: false },
    { ...tiger, game_slug: 'songen_wo_kakeyouka3' },
    { ...tiger, game_slug: 'missing_url', game_url: '' }];
  const html = renderGuide(guide, index, rows);
  assert.equal((html.match(/itemtype="https:\/\/schema.org\/VideoGame"/g) || []).length, 4);
  assert.match(html, /A &amp; B/);
  assert.match(html, /&lt;example&gt;/);
  assert.match(html, /href="\/toraniyasashiku\/"/);
  assert.match(html, /href="\/chameleonjp_lab\/ranking.html\?game=sabasaba"/);
  assert.doesNotMatch(html, /hidden_game|songen_wo_kakeyouka3|missing_url/);
  assert.equal(html, renderGuide(html, index, rows));
  const noRanked = renderGuide(html, index, []);
  assert.equal((noRanked.match(/itemtype="https:\/\/schema.org\/VideoGame"/g) || []).length, 2);
  assert.doesNotMatch(noRanked, /title-inu_to_amayadori/);
  assert.doesNotMatch(noRanked, /rank-inu_to_amayadori/);
  assert.match(noRanked, /title-head_spinner/);
  assert.doesNotMatch(noRanked, /rank-head_spinner/);
  assert.match(noRanked, /title-rotation_reversi/);
  assert.doesNotMatch(noRanked, /ranking\.html\?game=rotation_reversi/);
});

test('Spellweaver keeps its linked artwork when the published directory is regenerated', async () => {
  const { renderGuide } = await import('./game-guide.mjs');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, guide, catalog] = await Promise.all(['index.html', 'games.html', 'catalog/games.json'].map(source));
  const game = JSON.parse(catalog).games.find(row => row.game_slug === 'mojisu_mahou');
  const entry = html => html.match(/<h3 id="title-mojisu_mahou">[^]*?<\/li>/)?.[0];
  const card = entry(renderGuide(guide, index, [game]));
  assert.equal(card, entry(guide));
  assert.ok(card.includes(`href="${new URL(game.game_url).pathname}"`));
  assert.ok(card.includes(`src="${new URL(game.game_url).pathname}assets/share-mage.jpg"`));
  assert.ok(card.includes('ranking.html?game=mojisu_mahou'));
  assert.equal(entry(renderGuide(guide, index, [{ ...game, is_active: false }])), undefined);
});

test('home loads the current catalog and combines both Elevator Jump modes into one card', async () => {
  const { createHash } = await import('node:crypto');
  const { default: catalog } = await import('../lab-catalog.js');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, script, data] = await Promise.all(['index.html', 'lab-catalog.js', 'catalog/games.json'].map(source));
  const version = createHash('sha256').update(script).digest('hex').slice(0, 12);
  const url = './lab-catalog.js?v=' + version;
  assert.ok(index.includes('href="' + url + '" as="script"'));
  assert.ok(index.includes('<script src="' + url + '"></script>'));
  const cards = JSON.parse(index.match(/let GAMES = (\[[\s\S]*?\n\]);/)[1]);
  const rows = JSON.parse(data).games.filter(row => row.game_url === 'https://chameleonjp-lab.github.io/elevator_jump/');
  assert.equal(rows.length, 2);
  const otherModes = cards.find(game => game.slug === 'sabasaba');
  for (const games of [cards, catalog.buildGamesFromRows(rows, otherModes),
      catalog.buildGamesFromRows([...rows].reverse(), otherModes)]) {
    const elevator = games.filter(game => game.url === rows[0].game_url);
    assert.equal(elevator.length, 1);
    assert.equal(elevator[0].title, 'エレベータージャンプ');
    assert.deepEqual(elevator[0].statsSlugs, rows.map(row => row.game_slug));
    assert.equal(catalog.detailUrlFor(elevator[0]), '/chameleonjp_lab/ranking.html?game=elevator_jump');
  }
});

test('published Santa links to the game and ranking and shows its SNS cover in both directories', async () => {
  const { default: catalog } = await import('../lab-catalog.js');
  const { renderGuide } = await import('./game-guide.mjs');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, guide, data] = await Promise.all(['index.html', 'games.html', 'catalog/games.json'].map(source));
  const slug = 'haken_no_santaclaus';
  const row = JSON.parse(data).games.find(game => game.game_slug === slug);
  const cards = JSON.parse(index.match(/let GAMES = (\[[\s\S]*?\n\]);/)[1]);
  const cover = 'og-image.jpg?v=b8827dde3cc4';
  for (const [santa, live] of [[cards.find(game => game.slug === slug), false],
    [catalog.buildGamesFromRows([row], cards.find(game => game.slug === 'sabasaba'))[0], true]]) {
    assert.equal(catalog.isVisibleGame(santa, live), true);
    assert.equal(santa.url, row.game_url);
    assert.equal(catalog.detailUrlFor(santa), '/chameleonjp_lab/ranking.html?game=' + slug);
  }
  assert.ok(index.includes(`["${slug}/", "${cover}"]`));
  for (const html of [guide, renderGuide(guide, index, [row])]) {
    const card = html.match(/<h3 id="title-haken_no_santaclaus">[^]*?<\/li>/)[0];
    assert.ok(card.includes(`href="${new URL(row.game_url).pathname}"`));
    assert.ok(card.includes(`src="${new URL(row.game_url).pathname}${cover}"`));
    assert.ok(card.includes('ranking.html?game=' + slug));
  }
});

test('Liquid Reversi lists one game with its share image and play count', async () => {
  const { default: catalog } = await import('../lab-catalog.js');
  const { renderGuide } = await import('./game-guide.mjs');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, guide, data] = await Promise.all(['index.html', 'games.html', 'catalog/games.json'].map(source));
  const slug = 'liquid_reversi';
  const games = JSON.parse(data).games.filter(row => row.game_slug === slug);
  assert.equal(games.length, 1);
  const [row] = games;
  const legacyRows = [{ ...row, title: '液体オセロ', share_text: '液体オセロ' }];
  const fallback = JSON.parse(index.match(/let GAMES = (\[[\s\S]*?\n\]);/)[1]);
  const combined = fallback.find(card => card.slug === 'sabasaba');
  for (const game of [fallback.find(card => card.slug === slug),
      catalog.buildGamesFromRows(games, combined)[0],
      catalog.buildGamesFromRows(legacyRows, combined)[0]]) {
    assert.equal(game.title, 'リキッドリバーシ');
    assert.equal(game.shareText, game.title);
    assert.equal(game.url, row.game_url);
    assert.deepEqual(game.statsSlugs ?? [game.slug], [slug]);
  }
  const image = 'assets/liquid-reversi-share.jpg?v=2';
  assert.ok(index.includes('["' + slug + '/", "' + image + '"]'));
  for (const html of [guide, renderGuide(guide, index, games), renderGuide(guide, index, legacyRows)]) {
    const card = html.match(/<h3 id="title-liquid_reversi">[^]*?<\/li>/)[0];
    assert.ok(card.includes('href="' + new URL(row.game_url).pathname + '"'));
    assert.ok(card.includes('src="' + new URL(row.game_url).pathname + image + '"'));
    assert.ok(card.includes('>リキッドリバーシ</span>'));
    assert.ok(!card.includes('ranking.html'));
  }
});

test('curated public guide copy survives refresh without replacing new or inactive records', async () => {
  const { renderGuide } = await import('./game-guide.mjs');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, guide, raw] = await Promise.all(['index.html', 'games.html', 'catalog/games.json'].map(source));
  const ids = ["songen_wo_kakeyouka3_online","junglegym_onigokko","ikagetto","chameleol","goriragouu","hito_wo_yurusuna","nayuta_no_himatsubushi","torani_yasashiku","kuma_no_fpsagashi"];
  const rows = JSON.parse(raw).games.filter(row => ids.includes(row.game_slug));
  assert.equal(rows.length, ids.length);
  const refreshed = renderGuide(guide, index, rows);
  const description = (html, id) => {
    const start = html.indexOf('id="title-' + id + '"');
    assert.notEqual(start, -1, id);
    return html.slice(start).match(/<p itemprop="description">([^<]*)<\/p>/)?.[1];
  };
  for (const row of rows) assert.equal(description(refreshed, row.game_slug), description(guide, row.game_slug), row.game_slug);
  const tiger = rows.find(row => row.game_slug === 'torani_yasashiku');
  assert.equal(description(renderGuide(guide, index, [{ ...tiger, description: '新しい & 正式な説明' }]), tiger.game_slug), '新しい &amp; 正式な説明');
  assert.doesNotMatch(renderGuide(guide, index, [{ ...tiger, is_active: false }]), /title-torani_yasashiku/);
});

test('curated guide descriptions cover published cards outside the git catalog snapshot', async () => {
  const {renderGuide}=await import('./game-guide.mjs');
  const source=file=>readFile(new URL('../'+file,import.meta.url),'utf8');
  const [index, guide]=await Promise.all(['index.html','games.html'].map(source));
  const rows=[{"game_slug":"takkeu","title":"タッケウ","description":"タップとドラッグでラケットを動かし、ラリーをつなぐ卓球ゲーム。","game_url":"https://chameleonjp-lab.github.io/takkeu/","display_order":99,"is_active":true},{"game_slug":"hanabin","title":"ハナビン","description":"同じ色の花火をつないで60秒の連鎖スコアを競うゲームです。","game_url":"https://chameleonjp-lab.github.io/hanabin/","display_order":99,"is_active":true}];
  const result=renderGuide(guide,index,rows);
  const description=(html,slug)=>html.split('id="title-'+slug+'"')[1]?.match(/<p itemprop="description">([^<]*)<\/p>/)?.[1];
  for (const row of rows) {
    assert.notEqual(description(guide,row.game_slug),row.description,row.game_slug);
    assert.equal(description(result,row.game_slug),description(guide,row.game_slug),row.game_slug);
    assert.ok(result.includes('href="'+new URL(row.game_url).pathname+'"'));
  }
});

test('the static directory keeps local paths and never recasts other hosts as local games', async () => {
  const { renderGuide } = await import('./game-guide.mjs');
  const source = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
  const [guide, index] = await Promise.all(['games.html', 'index.html'].map(source));
  for (const [input, expected] of [
    ['https://chameleonjp.com/sample/?mode=1#go', '/sample/?mode=1#go'],
    ['https://chameleonjp-lab.github.io/sample/', '/sample/'],
    ['https://chameleonjp.com.invalid/sample/', 'https://chameleonjp.com.invalid/sample/'],
    ['https://chameleonjp.com//other.invalid/', 'https://chameleonjp.com//other.invalid/']
  ]) {
    const html = renderGuide(guide, index, [{game_url: input, game_slug: 'sample', is_active: true, title: 'Test'}]);
    assert.equal(html.match(/id="title-sample"><a itemprop="url" href="([^"]+)"/)?.[1], expected);
  }
});

test('public Lab entry pages do not advertise the opt-in record transfer page', async () => {
  const root = new URL('../', import.meta.url);
  const source = path => readFile(new URL(path, root), 'utf8');
  const [home, listing, catalog] = await Promise.all(['index.html', 'games.html', 'catalog/games.json'].map(source));
  const { renderGuide } = await import('./game-guide.mjs');
  const hasRecordTransferLink = (html)=>Array.from(html.matchAll(/<a\b[^>]*\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))
 .some(([,a,b,c])=>/(?:^|\/)records(?:\/|$)/i.test((a??b??c).split(/[?#]/,1)[0]));
  // Cover link styles that do not use the original class or Japanese label.
  for (const link of ["<a href='./records/?lang=en'>Transfer</a>", '<a href="/chameleonjp_lab/records">Open</a>']) {
    assert.equal(hasRecordTransferLink(link), true);
  }
  assert.equal(hasRecordTransferLink('<a data-href="./records/" href="/rotation_reversi/">Game</a>'), false);
  assert.match(home, /id="playSummary"/);
  assert.match(home, /id="directoryTitle"/);
  const rendered = renderGuide(listing, home, JSON.parse(catalog).games);
  for (const [label, html] of [['home', home], ['listing fallback', listing], ['listing regenerated', rendered]]) {
    assert.equal(hasRecordTransferLink(html), false, label + ' must not link to the transfer page');
  }
  // Keep the transfer page available for explicit handoffs; only remove links to it.
  assert.ok((await source('scripts/domain-transfer/index.html')).includes('<html'));
});

test('Porch Pirate Trap uses the new origin for the game and its image and only appears when active', async () => {
  const { renderGuide } = await import('./game-guide.mjs');
  const [guide, index] = await Promise.all(['games.html','index.html'].map(name => readFile(new URL('../'+name, import.meta.url),'utf8')));
  const row = { game_slug:'porch_pirate', title:'置き配トラップ〜Porch Pirate Trap〜', game_url:'https://chameleonjp.com/porch_pirate/', is_active:true };
  const card = renderGuide(guide, index, [row, row]).match(/<h3 id="title-porch_pirate">[^]*?<\/li>/g);
  assert.equal(card?.length,1);
  assert.ok(card[0].includes('itemprop="name">置き配トラップ〜Porch Pirate Trap〜</span>'));
  assert.ok(card[0].includes('href="'+row.game_url+'"'));
  assert.ok(card[0].includes('src="'+row.game_url+'assets/art/share-frame.jpg?v=2"'));
  assert.doesNotMatch(card[0], /ranking\.html/);
  assert.doesNotMatch(renderGuide(guide,index,[{...row,is_active:false}]),/title-porch_pirate/);
});

test('Sruatnec keeps its canonical action card, cover and count-only guide', async () => {
  const { default: catalog } = await import('../lab-catalog.js');
  const { renderGuide } = await import('./game-guide.mjs');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, guide] = await Promise.all(['index.html', 'games.html'].map(source));
  const slug = 'sruatnec', url = 'https://chameleonjp.com/sruatnec/';
  const row = { game_slug: slug, title: 'スロウタンケ', game_url: url, is_active: true };
  const games = catalog.buildGamesFromRows([row], {statsSlugs:[]}).map(catalog.withVerifiedPlayUrl);
  const race = games.find(game => game.slug === slug);
  assert.equal(race.url, url);
  assert.equal(race.playOnly, true);
  assert.equal(catalog.areaByGame.get(slug), 'action');
  assert.ok(index.includes('["sruatnec/", "assets/images/share.jpg"]'));
  const html = renderGuide(guide, index, [row]);
  assert.equal(html.split('id="title-sruatnec"').length, 2);
  assert.ok(html.includes('href="' + url + '"'));
  assert.ok(html.includes('src="' + url + 'assets/images/share.jpg"'));
  assert.doesNotMatch(html, /rank-sruatnec/);
  assert.doesNotMatch(renderGuide(guide, index, [{...row, is_active:false}]), /title-sruatnec/);
});

test('Joya keeps its canonical timing card, cover and count-only guide', async () => {
  const { default: catalog } = await import('../lab-catalog.js');
  const { renderGuide } = await import('./game-guide.mjs');
  const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [index, guide] = await Promise.all(['index.html', 'games.html'].map(source));
  const slug = 'bonnoumekkyaku_joyanokane', url = 'https://chameleonjp.com/bonnoumekkyaku_joyanokane/';
  const row = { game_slug: slug, title: '煩悩滅却の一打　除夜の鐘', game_url: url, is_active: true };
  const games = catalog.buildGamesFromRows([row], {statsSlugs:[]}).map(catalog.withVerifiedPlayUrl);
  const bell = games.find(game => game.slug === slug);
  assert.equal(bell.url, url);
  assert.equal(bell.playOnly, true);
  assert.equal(catalog.areaByGame.get(slug), 'timing');
  assert.ok(index.includes('["bonnoumekkyaku_joyanokane/", "share/joya-bell.jpg"]'));
  const html = renderGuide(guide, index, [row]);
  assert.equal(html.split('id="title-bonnoumekkyaku_joyanokane"').length, 2);
  assert.ok(html.includes('href="' + url + '"'));
  assert.ok(html.includes('src="' + url + 'share/joya-bell.jpg"'));
  assert.doesNotMatch(html, /rank-bonnoumekkyaku_joyanokane/);
  assert.doesNotMatch(renderGuide(guide, index, [{...row, is_active:false}]), /title-bonnoumekkyaku_joyanokane/);
});
