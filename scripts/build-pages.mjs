import { stageLabEntry } from './domain-transfer/stage-entry.mjs';
import { copyFile, lstat, mkdtemp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

import { currentOrigin, publicFiles, publicPage } from './public-origin.mjs';
import { publishStatistics } from './publish-statistics.mjs';
import { publishedRows, renderGuide } from './game-guide.mjs';

// Explicit allowlist: never publish repository metadata, tests, SQL or secrets.
const rootFiles = ['index.html', 'games.html', 'sitemap.xml', 'lab-catalog.js', 'lab-directory.css', 'arcade-at-dusk.webp', 'park-map.webp', 'game-posters.webp', 'game-list.png', 'ranking.html', 'ranking-files.mjs', 'terms.html', 'play-start.js', 'play-start-batch.mjs', 'play-start-backup.mjs', 'play-start-retain.js', 'lab-audio.js', 'midnight-carousel.mp3', 'ikagetto-ranking.js', 'junglegym-ranking.js', 'songen3-online-ranking.js', 'inubo-ranking.html', 'inubo-ranking.js', 'inubo-data.js', 'chameleol-ranking.js', 'chameleol-hof.css', 'chameleol-hof.js', 'IMG_7589.JPG', 'banner'];
const translations = [
  'common.js', 'ranking.js', 'games-1.js', 'games-2.js', 'games-3.js',
  'extras.js', 'hall.js', 'chameleol-time-attack.js', 'terms-1.js', 'terms-2.js', 'terms-3.js',
  'runtime.js', 'language.css'
];
const files = [...rootFiles, ...translations.map(file => 'i18n/' + file)];
const commit = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full commit SHA is required');
const root = process.cwd();
const destination = resolve(root, 'dist');
// Trusted build root, no concurrent writers. This is not a hostile-filesystem sandbox.
async function outputState() {
  try {
    const info = await lstat(destination);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe output path: dist must be a real directory or absent');
    return info;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
const original = await outputState();
const translationDirectory = await lstat(join(root, 'i18n'));
if (!translationDirectory.isDirectory() || translationDirectory.isSymbolicLink()) {
  throw new Error('Unsafe source path: i18n must be a real directory');
}
for (const file of files) {
  const info = await lstat(join(root, file));
  if (!info.isFile() || info.isSymbolicLink()) throw new Error(`Unsafe source path: ${file}`);
}
// Exclusive sibling paths keep retained history outside the published dist allowlist.
const stage = await mkdtemp(join(root, '.lab-pages-build-'));
console.log(`Build staging retained on failure: ${stage}`);
await mkdir(join(stage, 'i18n'));
// Keep test data and operational scripts out of the Pages artifact.
const transfer = new URL('./domain-transfer/', import.meta.url);
if (!(await lstat(transfer)).isDirectory()) throw new Error('Unsafe transfer directory');
await mkdir(join(stage, 'records'));
const recordFiles = ['index.html', 'indexed.mjs', 'pending.mjs', 'records.mjs', 'page.mjs', 'languages.mjs', 'style.css'];
for (const name of recordFiles) {
  const file = new URL(name, transfer);
  if (!(await lstat(file)).isFile()) throw new Error('Unsafe transfer source: ' + name);
  await copyFile(file, join(stage, 'records', name), constants.COPYFILE_EXCL);
}
for (const file of files) await copyFile(join(root, file), join(stage, file), constants.COPYFILE_EXCL);
// Publication refreshes the guide from the same active records as the home page.
if (process.env.LAB_REFRESH_GAME_GUIDE === '1') {
  const index = await readFile(join(stage, 'index.html'), 'utf8');
  const rows = await publishedRows(index).catch(error => {
    if (error.name !== 'TimeoutError' && error.name !== 'CatalogServiceError') throw error;
    console.warn(`Catalog refresh failed after retry (${error.message}). Publishing the checked-in games.html.`);
    return undefined;
  });
  if (rows !== undefined) {
    const guidePath = join(stage, 'games.html');
    const guide = await readFile(guidePath, 'utf8');
    await writeFile(guidePath, renderGuide(guide, index, rows));
  }
}
if (process.env.LAB_PUBLISH_STATISTICS === '1') {
  await publishStatistics(stage);
  const snapshot = JSON.parse(await readFile(join(stage, 'public-stats.json'), 'utf8'));
  const guidePath = join(stage, 'games.html');
  const guide = await readFile(guidePath, 'utf8');
  const index = await readFile(join(stage, 'index.html'), 'utf8');
  await writeFile(guidePath, renderGuide(guide, index, snapshot.games));
}
// Set both the manual release and hourly rebuild from the same default.
const publicOrigin = process.env.LAB_PUBLIC_ORIGIN ?? currentOrigin;
if (publicOrigin !== currentOrigin) {
  for (const file of publicFiles) {
    const path = join(stage, file);
    await writeFile(path, publicPage(file, await readFile(path, 'utf8'), publicOrigin));
  }
}
if (process.env.LAB_PUBLISH_STATISTICS === '1') await stageLabEntry(stage);
await writeFile(join(stage, '.nojekyll'), '', { flag: 'wx' });
await writeFile(join(stage, 'release.json'), `${JSON.stringify({ commit })}\n`, { flag: 'wx' });
const current = await outputState();
if (Boolean(original) !== Boolean(current) || (original && (original.dev !== current.dev || original.ino !== current.ino))) {
  throw new Error('Output changed during build; staging retained without replacement');
}
if (current) {
  const retained = await mkdtemp(join(root, '.lab-pages-previous-'));
  const previous = join(retained, 'dist');
  console.log(`Previous output will be retained at: ${previous}`);
  await rename(destination, previous);
}
// If this fails, old output remains in its retained directory; no deletion/overwrite recovery.
await rename(stage, destination);
console.log(`Built ${files.length + recordFiles.length} runtime files for ${commit}`);
