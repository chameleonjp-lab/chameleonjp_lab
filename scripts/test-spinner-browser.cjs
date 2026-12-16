const pw=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const base='https://chameleonjp.com/chameleonjp_lab/'
async function run(engine) {
 const browser=await pw[engine].launch(engine==='webkit'&&process.env.WK?{executablePath:process.env.WK}:{})
 try {
  const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  p.setDefaultTimeout(7000)
  let snapshot
  await p.route('**/*',r=>{
    const url=r.request().url()
    if(!url.startsWith(base))return r.abort()
    const file=url.slice(base.length).split('?')[0]||'index.html'
    if(file==='public-stats.json')return snapshot?r.fulfill({json:snapshot}):r.abort()
    if(file==='index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('</head>','<meta name="lab-public-statistics" content="1"></head>')})
    if(!file.includes('..') && fs.existsSync(file))return r.fulfill({path:file})
    return r.abort()
  })
  for(const n of [null,'missing',0,3,7]) {
    snapshot=n===null?null:{schema_version:1,generated_at:new Date(Date.now()-(n===7?86400000:0)).toISOString(),
      stats:n==='missing'?{}:{head_spinner:{total_play_count:n}},summary:{},monthly:[],
      games:[{game_slug:'head_spinner',title:'old',game_url:'invalid',is_active:true}]}
    await p.goto(base)
    await p.waitForSelector('#game-head_spinner')
    assert.equal(await p.locator('#game-head_spinner').count(),1)
    assert.equal(await p.locator('#detail-head_spinner,#players-head_spinner,#game-head_spinner time').count(),0)
    assert.equal(await p.locator('#game-head_spinner').getAttribute('data-area'),'action')
    await p.fill('#gameSearch','Head Spinner')
    await p.click('#game-head_spinner button.accordion-toggle')
    await p.waitForFunction(n=>document.querySelector('#plays-head_spinner').textContent.includes(n===null?'取得できません':n==='missing'?'未集計':n+'回'),n)
    assert.equal((await p.textContent('#plays-head_spinner')).includes('JST'),n===7)
    assert.equal(await p.locator('#game-head_spinner .live-cover').getAttribute('src'),'https://chameleonjp.com/head_spinner/assets/head-spinner-share.jpg')
    if(n===7) {
      const text=await p.textContent('#plays-head_spinner')
      assert.match(text,/7回 .*\d{4}-\d{2}-\d{2} \d{2}:\d{2} JST/)
      snapshot={...snapshot,generated_at:new Date().toISOString(),stats:{head_spinner:{total_play_count:1}}}
      const stale=await p.evaluate(async()=>{
        snapshotPromise=null
        return fetchGameStats({slug:'head_spinner'})
      })
      assert.equal(stale.totalPlayCount,7)
      assert.equal(stale.stale,true)
    }
    console.log(engine,n,'PASS')
  }
 } finally {await browser.close()}
}
run(process.argv[2]||'chromium')
