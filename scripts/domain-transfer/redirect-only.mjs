// Leave the export page and shared game resources accessible on the original origin.
import {readFile, writeFile, access, copyFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const script = await readFile(new URL('./lab-entry.js',import.meta.url),'utf8');
const old = 'https://chameleonjp-lab.github.io/chameleonjp_lab/';
const site = 'https://chameleonjp.com/chameleonjp_lab/';
function visit(href) {
  const targets = [];
  runInNewContext(script, {URL, location:{href,replace:url=>targets.push(url)}});
  return targets;
}
await access('dist/records/index.html');
for (const page of ['', 'index.html','games.html','terms.html','ranking.html','inubo-ranking.html']) {
  assert.deepEqual(visit(site+page), []);
  assert.deepEqual(visit(old+page), [site+page]);
  assert.deepEqual(visit(old+page+'?legacy=1&game=takkeu&lang=ja&next=https://example.org#directoryTitle'),
    [site+page+'?lang=ja&game=takkeu#directoryTitle']);
  if (!page) continue;
  const url = site+page;
  await writeFile('dist/'+page, '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>カメレオンJPの実験場</title><link rel="canonical" href="'+url+'"><script>'+script+'</script><noscript><meta http-equiv="refresh" content="0;url='+url+'"></noscript><a href="'+url+'">新しいページを開く</a></html>');
}
for (const path of ['records/','records/index.html','ranking-index.json','../takkeu/']) {
  assert.deepEqual(visit(new URL(path,old).href), []);
}
await writeFile('dist/lab-entry-v1.js',script);

for (const name of ['play-start.js','play-start-backup.mjs','play-start-batch.mjs','records/pending.mjs']) {
  await access('dist/'+name);
}
await copyFile(new URL('./migration-retry.mjs',import.meta.url), 'dist/migration-retry.mjs');
