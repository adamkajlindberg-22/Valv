// Klar för kund: ett verktyg i taget, från tomt till klart, med det som gick fel tidigare. Varje del går att köra för sig:
//   KLAR=vagen,pengar node klar.cjs
const { chromium } = require('playwright')
const B = (process.env.KONTROLL_BAS || 'http://localhost:4180/') + '?visning'
let fail = 0, n = 0
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
const ren = (s) => (s || '').replace(/[\u00a0\u202f]/g, ' ')

// En ny sida med egen påhittad data. klocka: tiden går att spola fram.
async function sida(b, { bredd = 390, hash = 'idag', ny = false, klocka = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: bredd, height: 844 }, hasTouch: bredd < 700, isMobile: bredd < 700, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  const fel = []
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) }); p.on('pageerror', (e) => fel.push('PAGE ' + e.message))
  if (klocka) await p.clock.install()
  await p.goto(B + (ny ? '&ny' : '') + '#' + hash); const main = p.locator('main'); await main.locator('h1').first().waitFor({ timeout: 25000 })
  const vanta = (ms = 500) => p.waitForTimeout(ms)
  await vanta(800)
  const till = async (s) => { await p.evaluate((x) => { location.hash = x }, s); await vanta(900) }
  const som = async (id, s) => { await p.getByLabel('Du ser appen som').selectOption(id); await vanta(800); if (s) await till(s) }
  const besked = async () => ren(await p.locator('[aria-live], [role=status], [role=alert]').allInnerTexts().then((x) => x.join(' ')))
  const knapp = (namn, plats = main) => plats.getByRole('button', { name: namn }).first()
  const slut = async (namn) => { ok(fel.filter((f) => !/valv\.test|ERR_/.test(f)).length === 0, `${namn}: inga fel i webbläsaren${fel.length ? ' ' + fel[0].slice(0, 200) : ''}`); await ctx.close() }
  return { p, main, ctx, vanta, till, som, besked, knapp, slut }
}

const DELAR = {
  async vagen(b) {
    // Byt uppdrag efter stämman, utan ny inbjudan.
    let s = await sida(b, { hash: 'styrelsen' })
    await s.knapp('Byt eller avsluta ett uppdrag').click(); await s.vanta(200)
    const johan = s.main.locator('.ark > li').filter({ hasText: 'Johan Nilsson' }).first()
    await johan.getByRole('button', { name: /Byt uppdrag/ }).click(); const form = s.p.locator('[data-test=byt-uppdrag]'); await form.waitFor()
    await form.getByRole('button', { name: 'Byt uppdrag' }).click(); await s.vanta(150)
    ok(/Välj det nya uppdraget/.test(await form.innerText()), 'byte av uppdrag utan val säger vad som saknas')
    await form.locator('select').selectOption('kassor'); await form.getByRole('button', { name: 'Byt uppdrag' }).click(); await s.vanta(900)
    ok(/Johan Nilsson är nu kassör/.test(await s.besked()), 'bytet bekräftas med det nya uppdraget')
    ok(/Kassör/.test(await s.main.locator('.ark > li').filter({ hasText: 'Johan Nilsson' }).first().innerText()), 'Johan står som kassör i listan')
    await s.slut('Styrelsen')

    // Sök leder till raden, också i en utfälld lista.
    s = await sida(b, { hash: 'sok' })
    for (const [ord, vad, plats] of [['ventilation', 'Besiktningar', 'besiktningar'], ['hiss', 'Avtal', 'dokument'], ['tak', 'Underhållsplan', 'underhall']]) {
      await s.till('sok'); await s.p.locator('[data-test=sok-falt]').fill(ord); await s.vanta(500)
      const grupp = s.p.locator('[data-test=sok-grupp]').filter({ hasText: vad }).first()
      if (!(await grupp.count())) { console.log('     ingen träff för', ord, vad, (await s.p.locator('[data-test=sok-grupp] h2').allInnerTexts()).join('|')); continue }
      await grupp.locator('ul button').first().click(); await s.vanta(1500)
      const lyser = await s.p.evaluate(() => { const e = document.activeElement?.closest('[data-traff]'); if (!e) return null; const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 })
      ok(s.p.url().endsWith('#' + plats) && lyser === true, `en träff under ${vad} leder till raden, som syns och har fokus`)
    }
    await s.slut('Sök')

    // Utgångna inbjudningar syns och går att göra om.
    s = await sida(b, { hash: 'styrelsen', klocka: true })
    await s.p.clock.fastForward(15 * 864e5); await s.till('meny'); await s.till('styrelsen'); await s.vanta(600)
    const ute = s.main.locator('li').filter({ hasText: 'mats.wall@exempel.se' }).first()
    ok(/Länken har gått ut/.test(await ute.innerText().catch(() => '')), 'en inbjudan som gått ut står kvar och säger det')
    await ute.getByRole('button', { name: 'Ny länk' }).click(); await s.vanta(900)
    ok(await s.p.locator('[data-test=nya-lankar]').isVisible(), 'och den går att göra om')
    await s.slut('Utgången inbjudan')

    // Logga ut på en dator går genom samma skydd som på telefonen: det osparade tappas inte utan fråga.
    s = await sida(b, { bredd: 1440, hash: 'beslut' })
    await s.knapp('Skriv in ett beslut').click(); await s.main.locator('textarea').first().fill('Ett beslut som inte är sparat än'); await s.vanta(300)
    let fraga = 0; s.p.on('dialog', (d) => { fraga++; void d.dismiss() })
    const ut = s.p.locator('nav, aside').getByRole('button', { name: 'Logga ut' }).first()
    if (await ut.count()) { await ut.click(); await s.vanta(500); ok(await s.p.locator('main h1').isVisible() && /Beslut/.test(await s.main.innerText()), 'Logga ut i sidomenyn lämnar inte sidan utan att fråga') }
    await s.slut('Logga ut')
  },
  async pengar(b) {
    const fil = require('path').join(__dirname, 'filer', 'faktura.pdf'), tom = { name: 'annan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') }
    // Fakturan: utkastet ligger kvar, en annan fil tar bort det avlästa, och punkt som tusental tolkas rätt.
    let s = await sida(b, { hash: 'ekonomi' }); await s.som('p3', 'ekonomi')
    await s.knapp('Lägg in en faktura').click()
    const falt = (n) => s.main.locator(`[data-falt="${n}"]`)
    await s.p.locator('input[type=file]').first().setInputFiles(fil)
    await s.main.getByText(/Styrsam har fyllt i/).waitFor({ timeout: 30000 })
    ok(await falt('belopp').inputValue() !== '' && await falt('bankgiro').inputValue() !== '', 'fakturan läses av')
    await falt('fakturanummer').fill('EGET-1')
    await s.p.locator('input[type=file]').first().setInputFiles(tom); await s.vanta(1500)
    ok(await falt('belopp').inputValue() === '' && await falt('bankgiro').inputValue() === '' && await falt('fakturanummer').inputValue() === 'EGET-1', 'en annan fil tar bort det som lästes av från den förra, men inte det man skrev själv')
    await falt('leverantor').fill('Lyftkraft Hiss AB'); await falt('belopp').fill('12.450,50'); await falt('bankgiro').fill('55120937')
    await falt('forfaller').fill(await s.p.evaluate(() => new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10))); await s.vanta(600)
    await s.till('meny'); await s.till('ekonomi')
    await s.knapp('Fortsätt med fakturan du började på').click(); await s.vanta(300)
    ok(await falt('belopp').inputValue() === '12.450,50' && await falt('leverantor').inputValue() === 'Lyftkraft Hiss AB' && await s.p.locator('[data-test=utkast-rad]').isVisible(), 'det som var ifyllt finns kvar om man lämnar sidan')
    await s.p.locator('input[type=file]').first().setInputFiles(tom); await s.vanta(800)
    const lagg = async () => { await s.main.locator('input[name^="grund"]').first().check(); await s.vanta(150); const v = s.main.locator('[data-falt="grund-val"]'); if (await v.count()) await v.selectOption({ index: 1 }); await s.knapp('Spara fakturan').click(); await s.vanta(1500) }
    await lagg()
    const kort = (nr) => s.main.locator('.ark > li').filter({ hasText: nr }).first()
    ok(/12 450,50/.test(ren(await kort('EGET-1').innerText().catch(() => ''))), '12.450,50 blir 12 450,50 kronor')
    ok(await s.main.getByRole('button', { name: 'Lägg in en faktura' }).isVisible(), 'och utkastet är borta när fakturan är sparad')
    // Avvisas och läggs in igen med samma nummer.
    await kort('EGET-1').getByRole('button', { name: /Något stämmer inte/ }).click(); await kort('EGET-1').getByRole('button', { name: /^Fakturan är fel/ }).click()
    await kort('EGET-1').locator('input').first().fill('Fel belopp'); await kort('EGET-1').getByRole('button', { name: 'Avvisa och lägg in en rättad faktura' }).click(); await s.vanta(800)
    await falt('belopp').fill('9 900'); await s.p.locator('input[type=file]').first().setInputFiles(tom); await s.vanta(800); await lagg()
    ok(/9 900 kr/.test(ren(await kort('EGET-1').innerText().catch(() => ''))), 'en rättad faktura läggs in igen med samma nummer')
    // En leverantör döms ut. Det som redan är attesterat ska inte betalas.
    await s.som('p1', 'ekonomi')
    await s.main.getByRole('tab', { name: /Att betala/ }).click(); await s.vanta(300)
    ok(await s.p.locator('[data-test=betala-inte]').count() === 0, 'innan något är spärrat finns ingen varning')
    await s.main.getByRole('tab', { name: /Att attestera/ }).click(); await s.vanta(200)
    await kort('9930417').getByRole('button', { name: /Något stämmer inte/ }).click(); await kort('9930417').getByRole('button', { name: /tror att fakturan är falsk/ }).click()
    await kort('9930417').locator('input').first().fill('Bolaget finns inte'); await kort('9930417').getByRole('button', { name: 'Avvisa som misstänkt bedrägeri' }).click(); await s.vanta(900)
    await s.main.getByRole('tab', { name: /Att betala/ }).click(); await s.vanta(300)
    const inte = s.p.locator('[data-test=betala-inte]')
    ok(/9930388/.test(await inte.innerText()) && !(await inte.getByRole('button', { name: 'Markera som betald', exact: true }).count()), 'en attesterad faktura från en spärrad leverantör står under Betala inte')
    await inte.getByRole('button', { name: /Något stämmer inte/ }).click(); await inte.getByRole('button', { name: 'Fakturan är fel' }).click(); await inte.locator('input').fill('Leverantören är spärrad'); await inte.getByRole('button', { name: 'Avvisa fakturan' }).click(); await s.vanta(900)
    ok(await inte.count() === 0, 'och går att avvisa')
    await s.main.getByRole('button', { name: /Visa (den betalda|\d+ betalda)/ }).click(); await s.vanta(200)
    const betald = kort('24-1142'); await betald.getByRole('button', { name: /Fakturan var falsk/ }).click()
    ok(/Ring banken först/.test(await betald.innerText()), 'är den redan betald står det att ringa banken'); await betald.getByRole('button', { name: 'Avbryt' }).click()
    await s.slut('Fakturor')

    // Leverantörer: numret följer med, uppgifterna går att rätta, och en som lades in av misstag går att ta bort.
    s = await sida(b, { hash: 'leverantorer' })
    await s.knapp('Lägg in en leverantör').click()
    await s.main.getByLabel(/^Leverantör/).fill('Hisservise AB'); await s.main.getByLabel(/^Organisationsnummer/).fill('5566009901'); await s.main.getByLabel(/^Bankgiro/).fill('5555-0001'); await s.main.getByLabel(/^Telefonnummer/).fill('08-465 004 77')
    await s.knapp('Spara leverantören').click(); await s.vanta(900)
    ok(/Hisservise AB/.test(await s.main.innerText()), 'leverantören är inlagd')
    const lev = (n) => s.main.locator('.ark > li').filter({ hasText: n }).first()
    await lev('Hisservise AB').getByRole('button', { name: /Ta bort förslaget/ }).click(); await s.vanta(900)
    await lev('Exempelregistret AB').getByRole('button', { name: /^Rätta/ }).click()
    const form = s.p.locator('[data-test=ratta-leverantor]')
    await form.locator('input').first().fill('Exempelregistret Sverige AB'); await form.locator('input').nth(1).fill('7696123456'); await form.getByRole('button', { name: 'Spara' }).click(); await s.vanta(500)
    ok(/föreningens eget organisationsnummer/.test(await form.innerText()), 'föreningens eget nummer tas inte emot')
    await form.locator('input').nth(1).fill('5566009902'); await form.getByRole('button', { name: 'Spara' }).click(); await s.vanta(800)
    ok(/556600-9902/.test(await lev('Exempelregistret Sverige AB').innerText().catch(() => '')), 'namnet och numret går att rätta')
    await lev('Exempelregistret Sverige AB').getByRole('button', { name: /^Rätta/ }).click(); await form.getByRole('button', { name: 'Ta bort leverantören' }).click(); await form.getByRole('button', { name: 'Ja, ta bort' }).click(); await s.vanta(500)
    ok(/har fakturor i Styrsam/.test(await form.innerText()), 'en leverantör med fakturor tas inte bort, och det står varför')
    await s.slut('Leverantörer')

    // Underhållsplanen och beställningen tolkar belopp som alla andra.
    s = await sida(b, { hash: 'underhall' })
    await s.main.getByRole('button', { name: 'Lägg till ett arbete' }).click(); await s.vanta(200)
    const f = s.main.locator('form').first(), inp = f.locator('input')
    await inp.nth(0).fill('Provtak'); await inp.nth(1).fill('Läggs om'); await inp.nth(2).fill('2031'); await inp.nth(3).fill('250.000'); await f.locator('button[type=submit]').click(); await s.vanta(900)
    ok(/250 000 kr/.test(ren(await s.main.innerText())), '250.000 i underhållsplanen blir 250 000 kronor')
    await s.slut('Underhåll')

    // Budgeten: det som är inskrivet om hur året har gått ligger kvar när budgeten öppnas och sparas igen.
    s = await sida(b, { hash: 'budget' })
    const fore = await s.p.evaluate(() => document.querySelector('[data-test=folj]')?.textContent ?? '')
    await s.main.locator('.mer summary').first().click().catch(() => {})
    const oppna = s.main.getByRole('button', { name: 'Öppna budgeten igen' })
    if (await oppna.count()) {
      await oppna.click(); await s.vanta(900)
      await s.main.getByRole('button', { name: 'Ändra beloppen' }).click(); await s.vanta(400)
      await s.main.locator('form button[type=submit]').first().click(); await s.vanta(900)
      await s.main.getByRole('button', { name: 'Styrelsen har antagit budgeten' }).click(); await s.vanta(300)
      await s.knapp('Spara att den är antagen').click(); await s.vanta(900)
      const efter = await s.p.evaluate(() => document.querySelector('[data-test=folj]')?.textContent ?? '')
      ok(fore !== '' && efter === fore, 'uppföljningen ligger kvar när budgeten öppnas och sparas igen')
    } else ok(false, 'budgeten går att öppna igen')
    await s.slut('Budget')
  },
}

;(async () => {
  const b = await chromium.launch()
  const val = process.env.KLAR ? process.env.KLAR.split(',') : Object.keys(DELAR)
  for (const d of val) { console.log(`\n== ${d}`); try { await DELAR[d](b) } catch (e) { ok(false, `${d}: ${String(e.message).split('\n').slice(0, 6).join(' ')}`) } }
  await b.close(); console.log(`\n${n - fail} av ${n} gick igenom`); process.exit(fail ? 1 : 0)
})()
