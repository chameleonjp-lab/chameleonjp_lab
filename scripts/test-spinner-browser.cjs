const pw = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const base = 'https://chameleonjp.com/chameleonjp_lab/'
const game = 'https://chameleonjp.com/head_spinner/'
const cover = game + 'assets/head-spinner-share.jpg'
const languages = ['ja','en','es','pt-BR','zh-Hans','fr','de','ko','ru','it','zh-Hant','id','tr','vi','th']
const now = Date.parse('2026-01-31T18:00:00Z')

async function checkLanguages(page, value, suffix) {
  // Compare rendered values with the actual locale columns, including the JST suffix.
  const rows = await page.evaluate(languages => {
    const text = selector => document.querySelector(selector).textContent
    const dictionary = new Map(window.LabI18nRows.map(row => [row[0],row]))
    const description = text('#game-head_spinner .game-description')
    const rows = languages.map((language,i) => {
      window.LabI18n.setLanguage(language)
      return {
        language: document.documentElement.lang, title: text('#title-head_spinner'),
        description: text('#game-head_spinner .game-description'), expected: dictionary.get(description)?.[i],
        count: text('#plays-head_spinner'), unit: dictionary.get('回')[i],
        missing: dictionary.get('未集計')[i], unavailable: dictionary.get('取得できませんでした')[i]
      }
    })
    window.LabI18n.setLanguage('ja')
    return rows
  }, languages)
  for (const [i,row] of rows.entries()) {
    assert.equal(row.language, languages[i])
    assert.equal(row.title, i ? 'Head Spinner' : 'ヘッドスピナー')
    assert.equal(row.description, row.expected, row.language)
    assert.match(row.description, /20/)
    if (i) assert.notEqual(row.description, rows[0].description)
    const space = ['ja','zh-Hans','zh-Hant','ko'].includes(row.language) ? '' : ' '
    const expected = value === null ? row.unavailable : value === 'missing' ? row.missing : value + space + row.unit + suffix
    assert.equal(row.count, expected, row.language + ' count')
  }
}

async function checkCatalog(browser,engine) {
  const {publicPage,customOrigin} = await import('./public-origin.mjs')
  const index = publicPage('index.html',fs.readFileSync('index.html','utf8'),customOrigin)
    .replace('</head>','<meta name="lab-public-statistics" content="1"></head>')
  const catalog = fs.readFileSync('lab-catalog.js','utf8')
  const guide = fs.readFileSync('games.html','utf8')
  const held = 'game.slug !== "head_spinner" && isVisibleGame(game, hasLiveGamesCatalog)'
  assert.equal(index.split(held).length,2)
  assert.match(catalog,/HIDDEN_GAME_CARD_SLUGS = new Set\(\[\n    "head_spinner",/)
  // Exercise the existing share/image/locale and count contracts in an explicit
  // display-enabled fixture, independently of the actual non-listed pages.
  const listedIndex = index.replace(held,'isVisibleGame(game, hasLiveGamesCatalog)')
  const listedCatalog = catalog.replace(/(HIDDEN_GAME_CARD_SLUGS = new Set\(\[\n)    "head_spinner",\n/,'$1')
  const dataModule = bytes => 'data:text/javascript;base64,' + Buffer.from(bytes,'utf8').toString('base64')
  const source = fs.readFileSync('scripts/game-guide.mjs','utf8')
  const importLine = "import catalog from '../lab-catalog.js';"
  assert.equal(source.split(importLine).length,2)
  const loadGuide = bytes => import(dataModule(source.replace(importLine,
    'import catalog from ' + JSON.stringify(dataModule(bytes + '\nexport default LabCatalog;')) + ';')))
  const {renderGuide} = await loadGuide(catalog)
  const {renderGuide:renderListedGuide} = await loadGuide(listedCatalog)
  const controlGuide = renderListedGuide(guide,listedIndex,[])
  let snapshot
  // These pages have different browser contexts and immutable HTML/catalog
  // routes. Reusing a context for both could reuse the other profile's code.
  const profilePage = async listed => {
    const profile = listed ? 'listed-control' : 'held-candidate'
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
    page.setDefaultTimeout(7000)
    await page.clock.setFixedTime(new Date(now))
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'share',{value:async data => { window.shared = data.text }})
    })
    await page.context().route('**/*', r => {
      const url = r.request().url()
      if (url === cover) return r.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"/>'})
      if (!url.startsWith(base)) return r.abort()
      const file = url.slice(base.length).split('?')[0] || 'index.html'
      const headers = {'x-lab-test-profile':profile,'cache-control':'no-store'}
      if (file === 'public-stats.json') return snapshot ? r.fulfill({json:snapshot}) : r.abort()
      if (file === 'index.html') return r.fulfill({headers,contentType:'text/html',body:listed ? listedIndex : index})
      if (file === 'games.html') {
        const generated = !listed && new URL(url).searchParams.get('lab-fixture-guide') === 'generated'
        return r.fulfill({headers:{...headers,'x-lab-test-guide':listed ? 'control' : generated ? 'generated' : 'fixed'},
          contentType:'text/html',body:listed ? controlGuide : generated ? renderGuide(guide,index,snapshot?.games || []) : guide})
      }
      if (file === 'lab-catalog.js') return r.fulfill({headers,contentType:'application/javascript',body:listed ? listedCatalog : catalog})
      if (/^(i18n\/)?[\w-]+\.(js|css|webp|html|mp3)$/.test(file) && fs.existsSync(file)) return r.fulfill({path:file})
      return r.abort()
    })
    return page
  }
  const heldPage = await profilePage(false), p = await profilePage(true)
  assert.notEqual(heldPage.context(),p.context())
  const home = async (page, listed, state) => {
    const response = await page.goto(base + '?lab-fixture-state=' + encodeURIComponent(String(state)))
    const profile = listed ? 'listed-control' : 'held-candidate'
    assert.equal(response?.headers()['x-lab-test-profile'],profile)
    assert.equal(await page.evaluate(() => LabCatalog.isVisibleGame({slug:'head_spinner',isActive:true},true)),listed,
      profile + ' must actually load its matching catalog script')
  }
  const assertHeldGuide = async (kind,state) => {
    const response = await heldPage.goto(base + 'games.html?lab-fixture-guide=' + kind + '&state=' + encodeURIComponent(String(state)))
    assert.equal(response?.headers()['x-lab-test-profile'],'held-candidate')
    assert.equal(response?.headers()['x-lab-test-guide'],kind)
    assert.equal(await heldPage.locator('#title-head_spinner, #rank-head_spinner, a[href*="/head_spinner/"]').count(),0)
    assert.equal(await heldPage.locator('#title-rotation_reversi').count(),1)
    assert.equal(new URL(await heldPage.locator('#title-rotation_reversi a').getAttribute('href'),base).pathname,'/rotation_reversi/')
  }
  await assertHeldGuide('fixed','initial')
  const positiveGuide = await p.goto(base + 'games.html')
  assert.equal(positiveGuide?.headers()['x-lab-test-guide'],'control')
  assert.equal(await p.locator('#title-head_spinner').count(),1)
  const entry = p.locator('section[aria-labelledby="action"] #title-head_spinner a')
  assert.equal(await entry.getAttribute('href'),game)
  assert.equal(await entry.locator('img').getAttribute('src'),cover)
  assert.equal(await p.locator('#rank-head_spinner').count(),0)
  console.log(engine,'static action listing and share image PASS')

  const old = {game_slug:'head_spinner',title:'old',game_url:'https://invalid.example/',is_active:true,release_date:'2025-01-01'}
  const puzzle = {game_slug:'binkarabin',title:'Puzzle',game_url:'https://chameleonjp.com/binkarabin/',is_active:true}
  const otherAction = {game_slug:'inubo',title:'Inubo',game_url:'https://chameleonjp.com/inubo/',is_active:true}
  for (const n of [null,'missing',0,3,7]) {
    const age = n === 7 ? 3*3600000+1 : n === 3 ? 3*3600000 : 0
    const suffix = n === 7 ? ' (2026-01-31 23:59 JST)' : ''
    snapshot = n === null ? null : {
      schema_version:1,generated_at:new Date(now-age).toISOString(),
      stats:n === 'missing' ? {} : {head_spinner:{total_play_count:n}},
      summary:{},monthly:[],games:n === 'missing' ? [puzzle] : [old,puzzle,...(n === 3 ? [otherAction] : []),old]
    }
    // Exercise the unmodified candidate and actual guide generator against
    // the same unsuccessful, missing, old/duplicated and stale snapshots.
    for (const kind of ['fixed','generated']) await assertHeldGuide(kind,n)
    await home(heldPage,false,n)
    if (snapshot) await heldPage.waitForFunction(() => hasLiveGamesCatalog)
    const other = heldPage.locator('#game-binkarabin')
    await other.waitFor()
    const withheldCards = heldPage.locator('#game-head_spinner, #title-head_spinner, #plays-head_spinner')
    assert.equal(await withheldCards.count(),0)
    for (const query of ['Head Spinner','ヘッドスピナー']) {
      await heldPage.fill('#gameSearch',query)
      assert.equal(await withheldCards.count(),0)
    }
    const search = heldPage.locator('#gameSearch')
    const actionPin = heldPage.locator('.map-pin[data-area=action]')
    // A held game cannot enable an otherwise empty area. A live snapshot
    // with unrelated Inubo provides the independent enabled control.
    assert.equal(await actionPin.isEnabled(),n === null || n === 3)
    if (n === null || n === 3) {
      await actionPin.click()
      assert.equal(await actionPin.getAttribute('aria-pressed'),'true')
      assert.equal(await search.inputValue(),'')
      assert.equal(await other.isVisible(),false)
      if (n === 3) await heldPage.locator('#game-inubo').waitFor()
    } else {
      assert.equal(await actionPin.getAttribute('aria-pressed'),'false')
      assert.equal(await search.inputValue(),'ヘッドスピナー')
    }
    assert.equal(await withheldCards.count(),0)
    await heldPage.click('.map-pin[data-area=puzzle]')
    assert.equal(await search.inputValue(),'')
    await other.waitFor()
    if (n === 3) assert.equal(await heldPage.locator('#game-inubo').isVisible(),false)
    assert.equal(await withheldCards.count(),0)
    await home(p,true,n)
    if (snapshot) await p.waitForFunction(() => hasLiveGamesCatalog)
    const card = p.locator('#game-head_spinner')
    await card.waitFor()
    assert.equal(await card.count(),1)
    assert.equal(await p.locator('#detail-head_spinner,#players-head_spinner,#game-head_spinner time').count(),0)
    assert.equal(await card.getAttribute('data-area'),'action')
    if (n === 0) {
      await p.click('.map-pin[data-area=puzzle]')
      assert.equal(await card.isVisible(),false)
      await p.click('.map-pin[data-area=action]')
      assert.equal(await card.isVisible(),true)
      await p.fill('#gameSearch','not-a-spinner-title')
      assert.equal(await card.isVisible(),false)
      await p.fill('#gameSearch','ヘッドスピナー')
      assert.equal(await card.isVisible(),true)
    }
    await p.fill('#gameSearch','Head Spinner')
    await card.locator('button.accordion-toggle').click()
    await p.waitForFunction(expected => document.querySelector('#plays-head_spinner').textContent === expected,
      n === null ? '取得できませんでした' : n === 'missing' ? '未集計' : n+'回'+suffix)
    assert.equal(await card.locator('.actions a').getAttribute('href'),game)
    assert.equal(await card.locator('.live-cover').getAttribute('src'),cover)
    await card.locator('.game-thumbnail').waitFor()
    assert.equal(await card.locator('.game-thumbnail img').getAttribute('src'),cover)
    await card.locator('.share-button').click()
    assert.deepEqual(await p.evaluate(() => window.shared.match(/https?:\/\/\S+/g)),[game])
    await checkLanguages(p,n,suffix)
    const refresh = () => p.evaluate(() => {
      snapshotPromise = null
      return fetchGameStats({slug:'head_spinner'})
    })
    if (n === 'missing') {
      for (const bad of [-1,0.5,Number.MAX_SAFE_INTEGER+1,'<b>7</b>']) {
        snapshot.stats = {head_spinner:{total_play_count:bad}}
        assert.equal(await refresh(),null)
      }
      console.log(engine,'malformed totals rejected PASS')
    }
    if (n === 7) {
      snapshot = {...snapshot,generated_at:new Date(now).toISOString(),stats:{head_spinner:{total_play_count:1}}}
      const stale = await refresh()
      assert.equal(stale.totalPlayCount,7)
      assert.equal(stale.stale,true)
      snapshot.stats.head_spinner.total_play_count = 8
      assert.equal((await refresh()).totalPlayCount,8)
    }
    console.log(engine,'catalog, share and 15 languages',n,'PASS')
  }
  await heldPage.close()
  await p.close()
}

async function run(engine) {
  const browser = await pw[engine].launch(engine === 'webkit' && process.env.WK ? {executablePath:process.env.WK} : {})
  try {
    await checkCatalog(browser,engine)
    await require('./fixtures/spinner-starts.cjs')(browser,engine)
  } finally { await browser.close() }
}
run(process.argv[2] || 'chromium')
