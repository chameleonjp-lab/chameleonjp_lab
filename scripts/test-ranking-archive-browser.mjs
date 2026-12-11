import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium, webkit} from 'playwright';
import {readFileContents} from '../ranking-archive.mjs';

const supplied = process.env.RANK_ARCHIVE_TEST_FILE;
const rows = Array.from({length: 503}, (_, i) => [i + 1, '<example-' + i + '>', 503 - i]);
const fixture = {version: 1, game:'fixture', savedAt:'2026-12-01T00:00:00.000Z', boards:{first:rows,best:rows,plays:rows}};
const bytes = supplied ? await readFile(supplied) : Buffer.from(JSON.stringify(fixture));
const entries = readFileContents(JSON.parse(bytes));
const file = buffer => ({name:'ranking.json', mimeType:'application/json', buffer});
const allowed = new Set(['ranking-archive.html','ranking-archive.mjs','ranking-archive-worker.js']);
let serving = true;
const server = createServer(async (req,res) => {
  if (!serving) {req.socket.destroy(); return;}
  const name = req.url.slice(1);
  if (!allowed.has(name)) { res.writeHead(404).end(); return; }
  res.setHeader('Content-Type', name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/javascript');
  res.end(await readFile(new URL('../' + name, import.meta.url)));
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const url = 'http://127.0.0.1:' + server.address().port + '/ranking-archive.html';
try {
  for (const engine of process.env.RANK_TEST_CHROME ? [chromium] : [chromium,webkit]) {
    serving = true;
    const browser = await engine.launch(process.env.RANK_TEST_CHROME ? {executablePath:process.env.RANK_TEST_CHROME} : {});
    try {
      const context = await browser.newContext({viewport:{width:402,height:700}});
      const page = await context.newPage();
      const errors = [], unexpected = [];
      page.on('pageerror', e => errors.push(e.message));
      context.on('request', req => {if (!req.url().startsWith(new URL(url).origin + '/') || req.method() !== 'GET') unexpected.push(req.method());});
      await page.goto(url);
      await page.locator('#files:enabled').setInputFiles(file(bytes));
      await page.getByText('1ファイルを保存しました。',{exact:true}).waitFor();
      await page.getByText('オフラインで開く準備ができました。').waitFor();
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      serving = false;
      await page.close();
      const reopened = await context.newPage();
      reopened.on('pageerror', e => errors.push(e.message));
      await reopened.goto(url);
      await reopened.locator('#files:enabled').waitFor();
      let total = 0;
      for (const data of entries) {
        await reopened.selectOption('#game',data.game);
        await reopened.waitForFunction(game => document.querySelector('#viewer').dataset.game === game, data.game);
        for (const [board, expected] of Object.entries(data.boards)) {
          await reopened.selectOption('#board',board);
          await reopened.waitForFunction(({game, expected}) => document.querySelector('#game').value === game &&
            document.querySelector('#details').textContent.includes('全' + expected + '件'), {game:data.game, expected:expected.length});
          const actual = [];
          for (let i=0; i<Math.max(expected.length,1); i+=500) {
            if (i) await reopened.locator('#next').click();
            actual.push(...await reopened.locator('tbody tr').evaluateAll(trs => trs.map(tr => {
              const [rank,name,value] = Array.from(tr.cells, td => td.textContent);
              return [Number(rank),name,value];
            })));
          }
          assert.ok(JSON.stringify(actual) === JSON.stringify(expected.map(([rank,name,value])=>[rank,name,String(value)])),'Offline ranking contents changed');
          total += actual.length;
        }
      }
      const old = {...entries[0],savedAt:'2000-01-01T00:00:00.000Z'};
      await reopened.locator('#files').setInputFiles(file(Buffer.from(JSON.stringify(old))));
      await reopened.getByText(/0ファイルを保存しました。.*新しい順位/).waitFor();
      assert.deepEqual(unexpected,[]); assert.deepEqual(errors,[]);
      console.log(engine.name() + ': offline reopen, exact rows ' + total + ', games ' + entries.length + ', outbound data uploads 0');
    } finally {await browser.close();}
  }
} finally {server.close();}
