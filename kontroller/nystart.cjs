// Första dagen i en ny förening: vad som kommer först, och att de tomma sidorna säger vad man gör.
const UT = require('./ut.cjs')
const { chromium } = require('playwright')
let n = 0, fel = 0
const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
;(async () => {
  const b = await chromium.launch()
  await Promise.all([[390, 844], [1280, 900]].map(async ([w, h]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' })
    const p = await c.newPage(), konsol = []
    p.on('pageerror', (e) => konsol.push(String(e))); p.on('console', (m) => m.type() === 'error' && konsol.push(m.text()))
    await p.goto('http://127.0.0.1:4180/?visning&ny#idag'); await p.getByRole('heading', { name: 'Kom igång' }).waitFor()
    await p.waitForTimeout(600)
    const text = await p.locator('main').innerText()
    ok(/6 steg kvar till start/.test(text), `${w}: Idag säger hur många steg som är kvar`)
    ok(text.indexOf('Kom igång') < text.indexOf('Väntar också på dig'), `${w}: Kom igång kommer före det som väntar på ledamoten`)
    ok(await p.locator('[aria-labelledby=kom-igang] .stegfonster').count() === 6 && await p.locator('.stegfonster-tant').count() === 0, `${w}: sex släckta fönster`)
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}: inget sticker ut`)
    await p.screenshot({ path: UT + `nystart-${w}.png`, fullPage: true })
    await p.getByRole('button', { name: 'Bjud in styrelsen' }).click(); await p.waitForTimeout(700)
    ok(await p.getByRole('heading', { name: 'Bjud in hela styrelsen' }).isVisible() && await p.getByRole('button', { name: 'Ta bort' }).count() === 0, `${w}: första steget leder till inbjudan, utan onödiga Ta bort`)
    const sida = async (s) => { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(700) }
    await sida('ekonomi')
    ok(await p.getByText('Inga fakturor än').isVisible() && await p.getByText('Fotografera fakturan eller välj en pdf').isVisible(), `${w}: Fakturor säger hur man börjar`)
    await sida('kommande'); await p.getByRole('button', { name: 'Lägg in årets uppgifter' }).click(); await p.waitForTimeout(700)
    ok(await p.getByRole('heading', { name: 'Årets uppgifter', level: 1 }).isVisible(), `${w}: Kommande leder vidare till årets uppgifter`)
    await sida('underlag')
    ok(await p.getByText('Inget väntar på styrelsen just nu').isVisible() && await p.getByRole('button', { name: 'Skriv ut underlaget' }).count() === 0, `${w}: underlaget säger att inget väntar, utan att be någon skriva ut det`)
    for (const [sida, knapp] of [['beslut', 'Visa genomförda beslut'], ['arenden', 'Visa avslutade ärenden']]) {
      await p.evaluate((x) => { location.hash = x }, sida); await p.waitForTimeout(1200)
      ok(await p.getByRole('button', { name: knapp }).count() === 0, `${w}: ${knapp} visas inte när det inte finns något att visa`)
    }
    ok(konsol.length === 0, `${w}: inga fel ` + konsol.join(' | '))
    await c.close()
  }))
  console.log(`\n${n - fel} av ${n}`); await b.close(); process.exit(fel ? 1 : 0)
})()
