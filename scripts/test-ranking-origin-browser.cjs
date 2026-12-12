// Run from the repository root. All document and asset requests stay in this test.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { chromium, webkit } = require("playwright");
const games = [
  ["elevator_jump", "/elevator_jump/images/share.jpg"],
  ["mojisu_mahou", "/mojisu_mahou/assets/share-mage.jpg"],
  ["tsunawataru", "/tsunawataru/social/tsunawataru-home.jpg"]
];
const sites = ["https://chameleonjp-lab.github.io", "https://chameleonjp.com"];

async function verify(engine) {
  const browser = await engine.launch(engine === chromium && process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 402, height: 700 }, locale: "ja-JP", serviceWorkers: "block" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", async route => {
      const u = new URL(route.request().url());
      const file = u.pathname.slice("/chameleonjp_lab/".length);
      if (sites.includes(u.origin) && u.pathname.startsWith("/chameleonjp_lab/") &&
          /^(ranking\.html|i18n\/[a-z0-9-]+\.js|lab-audio\.js)$/.test(file)) {
        return route.fulfill({ body: await readFile(file), contentType: file.endsWith(".js")
          ? "text/javascript;charset=utf-8" : "text/html;charset=utf-8" });
      }
      // Use the built-in catalog. No external scripts, gameplay or score submissions.
      return route.abort();
    });
    for (const site of sites) {
      for (const [game, image] of games) {
        await page.goto(site + "/chameleonjp_lab/ranking.html?game=" + game);
        const cover = page.locator(".summary-cover").first();
        await cover.waitFor({ state: "attached", timeout: 5000 });
        assert.equal(await cover.evaluate(node => node.src), site + image);
        const link = await page.locator("a.link-callout").first().evaluate(node => node.href);
        assert.equal(new URL(link).origin + new URL(link).pathname, site + "/" + game + "/");
      }
    }
    assert.deepEqual(errors, []);
    console.log(engine.name(), "6 ranking covers and return links OK");
  } finally {
    await browser.close();
  }
}
(async () => { for (const engine of [chromium, webkit]) await verify(engine); })()
  .catch(error => { console.error(error); process.exitCode = 1; });
