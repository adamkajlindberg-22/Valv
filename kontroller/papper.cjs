// Det som skrivs ut: anslaget, kallelsen, protokollet och rapporterna. Samma form, rätt typsnitt och inga tomma blad.
const UT = require('./ut.cjs')
const { chromium } = require('playwright')
let n = 0, fel = 0
const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
const blad = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length
;(async () => {
  const b = await chromium.launch()
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' })
  await c.addInitScript(() => { window.print = () => { window.utskrivet = (window.utskrivet ?? 0) + 1 } })
  const p = await c.newPage(), konsol = []
  p.on('pageerror', (e) => konsol.push(String(e)))
  await p.goto('http://127.0.0.1:4180/?visning#idag'); await p.getByRole('heading', { name: 'Hej Birgitta' }).waitFor()
  const sida = async (s) => { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(800) }
  const brev = async (s, knapp) => {
    await sida(s)
    const [f] = await Promise.all([p.waitForEvent('popup'), p.getByRole('button', { name: knapp }).first().click()])
    await f.waitForFunction(() => document.fonts.status === 'loaded' && !!document.querySelector('.huvud')); await f.waitForTimeout(400)
    return f
  }
  const form = (f) => f.evaluate(() => ({
    rubrik: getComputedStyle(document.querySelector('h1')).fontFamily, laddat: [...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family).join(),
    huvud: document.querySelector('.huvud').innerText,
  }))

  let f = await brev('nyheter', /Skriv ut anslag/)
  let i = await form(f)
  ok(/Jost/.test(i.rubrik) && /Jost/.test(i.laddat) && /Atkinson/.test(i.laddat), 'anslaget har Styrsams typsnitt')
  ok(i.huvud === 'Brf Linden' && await f.locator('.hus .gavel').isVisible() && await f.locator('.hus .vagg svg').isVisible(), 'anslaget har föreningens namn och koden i huset')
  const kod = await f.locator('.hus .vagg svg').boundingBox()
  ok(kod.width > 260 && Math.abs(kod.width - kod.height) < 2, 'koden är minst sju centimeter bred och kvadratisk')
  ok(await f.locator('.jour').evaluate((e) => e.getClientRects().length === 1 && e.scrollWidth <= e.clientWidth && getComputedStyle(e).whiteSpace === 'nowrap'), 'jourens nummer står på en rad')
  ok(blad(await f.pdf({ format: 'A4', preferCSSPageSize: true })) === 1, 'anslaget får plats på ett blad'); await f.screenshot({ path: UT + 'papper-anslag.png', fullPage: true }); await f.close()

  f = await brev('stamma', 'Skriv ut kallelsen'); i = await form(f)
  ok(/^Brf Linden/.test(i.huvud) && blad(await f.pdf({ preferCSSPageSize: true })) === 1, 'kallelsen får plats på ett blad med föreningens namn överst'); await f.close()

  f = await brev('protokoll', /Skriv ut/); i = await form(f)
  ok(/^Brf Linden/.test(i.huvud) && await f.locator('.ihop > section + .signaturer').count() === 1, 'underskrifterna hålls ihop med protokollets sista paragraf')
  ok(blad(await f.pdf({ preferCSSPageSize: true })) === 1, 'ett vanligt protokoll får plats på ett blad'); await f.close()

  // Listan till förvaltaren finns när föreningen har sagt att förvaltaren betalar.
  await sida('foreningen'); await p.locator('main').getByRole('button', { name: /^Ändra/ }).first().click(); await p.waitForTimeout(300)
  await p.locator('select').filter({ hasText: 'Förvaltaren betalar' }).selectOption('nej'); await p.getByRole('button', { name: /^Spara/ }).first().click(); await p.waitForTimeout(500)
  await sida('ekonomi'); await p.getByRole('tab', { name: /Attesterade/ }).click(); await p.waitForTimeout(300)
  const oppna = p.waitForEvent('popup'); await p.getByRole('button', { name: 'Skriv ut listan' }).click(); f = await oppna
  await f.waitForFunction(() => document.fonts.status === 'loaded' && !!document.querySelector('.sum')); await f.waitForTimeout(400); i = await form(f)
  ok(/^Brf Linden/.test(i.huvud) && /Jost/.test(i.laddat) && /Atkinson/.test(i.laddat) && blad(await f.pdf({ preferCSSPageSize: true })) === 1, 'listan till förvaltaren har samma form och får plats på ett blad')
  ok(await f.locator('table').evaluate((e) => e.scrollWidth <= e.parentElement.clientWidth && e.querySelectorAll('tbody tr').length > 1), 'tabellen ryms i sidans bredd'); await f.close()

  // Rapporterna: ett avsnitt får delas mellan bladen, så att det första bladet inte blir halvtomt.
  await p.emulateMedia({ media: 'print' })
  for (const [s, mest] of [['besiktningar', 2], ['forvaltning', 3], ['handelse', 5], ['underhall', 2]]) {
    await sida(s); const antal = blad(await p.pdf({ format: 'A4' })); ok(antal <= mest, `${s}: högst ${mest} blad (${antal})`)
  }
  await sida('avstamning')
  ok(await p.locator('[data-test=avst-stammer] li').first().isVisible(), 'avstämningen skriver ut det som är hopfällt på skärmen')
  // Färgade ytor skrivs bara ut om man ber om det, och en händelse delas aldrig mellan två blad.
  await p.emulateMedia({ media: 'print' })
  const stil = (v, k) => p.locator(v).first().evaluate((e, k) => getComputedStyle(e)[k], k)
  await sida('underhall')
  ok(await stil('.staplar', 'printColorAdjust') === 'exact', 'underhållsplanens staplar kommer med på papper')
  ok(await p.locator('.stapelyta b').evaluateAll((l) => l.length > 1 && l.every((e) => e.getClientRects().length > 0)), 'varje stapel har sitt belopp på papper')
  await sida('lan')
  ok(await stil('[data-test=lan-ar] .stapel', 'printColorAdjust') === 'exact', 'lånens staplar kommer med på papper')
  await sida('handelse')
  ok(await p.locator('.egen.grupp-lage').evaluateAll((l) => l.length > 3 && l.every((e) => getComputedStyle(e).breakInside === 'avoid')), 'allt om en vattenläcka står på ett blad')
  ok(!(await p.getByText('Syns för de boende').first().isVisible()), 'appens märken följer inte med på lappen till väggen')
  // Sidnumret finns bara i det färdiga pappret, så det läses ur pdf:en.
  const fs = require('node:fs'), pdf = UT + 'papper-handelse.pdf'
  fs.writeFileSync(pdf, await p.pdf({ format: 'A4', preferCSSPageSize: true }))
  const las = require('node:child_process').spawnSync('pdftotext', [pdf, '-'], { encoding: 'utf8' })
  if (las.error) console.log('Hoppar över sidnumren, pdftotext finns inte här')
  else ok(/Sida 1 av [2-9]/.test(las.stdout) && /Sida 2 av/.test(las.stdout), 'varje blad har sidnummer')
  await sida('kommande')
  ok(await p.locator('main summary svg').evaluateAll((l) => l.every((e) => e.getClientRects().length === 0)), 'inga utfällningspilar på papper')
  await p.emulateMedia({ media: null })
  ok(konsol.length === 0, 'inga fel ' + konsol.join(' | '))
  console.log(`\n${n - fel} av ${n}`); await b.close(); process.exit(fel ? 1 : 0)
})()
