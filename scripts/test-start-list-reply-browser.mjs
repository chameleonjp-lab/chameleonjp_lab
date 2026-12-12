// Serve all content in memory under a secure test origin, including the decoder.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium, webkit } from 'playwright';

const slug = 'liquid_reversi';
const ids = Array.from({length: 16}, (_, i) => 'abc00000-0000-4000-8000-' + String(i + 1).padStart(12, '0'));
const receipt = 'all:' + createHash('sha256').update('lab-start-list/1:' + slug + ':' + ids.join(',')).digest('base64');
const origin = 'https://start-check.invalid';
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium && process.env.CHROMIUM_PATH ?
    {executablePath: process.env.CHROMIUM_PATH} : {});
  try {
    const page = await browser.newPage({serviceWorkers: 'block', viewport: {width: 402, height: 874}});
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === origin + '/') return route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Test</title>'});
      if (url === origin + '/trial.mjs') return route.fulfill({
        contentType: 'text/javascript', path: 'scripts/fixtures/start-list-reply.mjs'
      });
      return route.abort();
    });
    await page.goto(origin);
    const results = await page.evaluate(async ({slug, ids, receipt}) => {
      const {decodeReply} = await import('/trial.mjs');
      const request = [...ids];
      const held = decodeReply(slug, request, receipt);
      request[0] = 'changed-in-another-tab';
      return [
        await held,
        await decodeReply(slug, ids.toReversed(), receipt),
        await decodeReply('galaxy_shark', ids, receipt),
        await decodeReply(slug, ids, receipt, null),
        await decodeReply(slug, ids, [ids[1]]),
        await decodeReply(slug, ids, []),
        await decodeReply(slug, ids, true),
      ];
    }, {slug, ids, receipt});
    assert.deepEqual(results, [ids, null, null, null, [ids[1]], [], null]);
    console.log(engine.name(), 'full, changed order, wrong game, unavailable digest, partial, empty, invalid: OK');
  } finally {
    await browser.close();
  }
}
