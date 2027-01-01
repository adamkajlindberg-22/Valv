// Den som har börjat fylla i ett formulär ska aldrig bli av med det utan att ha fått frågan: inte när man trycker i menyn,
// på Tillbaka eller på bakåt i telefonen, och inte när appen legat i fickan en stund. Är inget ändrat, eller är allt
// sparat, ska appen inte fråga alls.
const { chromium } = require('playwright')
const B = (process.env.KONTROLL_BAS || 'http://localhost:4180/') + '?visning'
let fail = 0
const ok = (v, t, mer = '') => { if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t + (v ? '' : ' ' + mer)) }

// Sidan, knappen som öppnar formuläret och fältet man skriver i. Det sista är vad man skriver.
const FALL = [
  ['moten', 'Bestäm ett möte till', /^Plats/, 'Tvättstugan'],
  ['platser', 'Lägg till i kön', /^Namn/, 'Karin Andersson'],
  ['leverantorer', 'Lägg in en leverantör', /^Leverantör/, 'Hisskompaniet'],
  ['besiktningar', 'Lägg till en besiktning', /^Vad/, 'Portens stängare'],
  ['lan', 'Lägg till ett lån', /^(Bank|Långivare)/, 'Exempelbanken'],
  ['aret', 'Lägg till en uppgift', /^(Uppgift|Vad)/, 'Byt filter'],
  ['handelse', 'Lägg till ett nummer', /^(Namn|Vem|Vad)/, 'Jourlåset'],
  ['behorigheter', 'Lägg in en behörighet', /^/, 'Porttelefonen'],
]

;(async () => {
  const b = await chromium.launch()
  const sida = async (hash) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' }), p = await ctx.newPage()
    p.setDefaultTimeout(9000); const sidfel = [], s = { p, m: p.locator('main'), fragor: [], svar: false }
    p.on('pageerror', (e) => sidfel.push(e.message)); p.on('dialog', (d) => { s.fragor.push(d.message()); return s.svar ? d.accept() : d.dismiss() })
    await p.goto(B + '#idag'); await s.m.locator('h1').first().waitFor({ timeout: 25000 }); await p.evaluate((h) => { location.hash = h }, hash); await p.waitForTimeout(900)
    s.var = () => p.evaluate(() => location.hash.slice(1))
    s.idag = async () => { await p.locator('nav').getByRole('button', { name: /^Idag/ }).last().click(); await p.waitForTimeout(400) }
    s.slut = async (namn) => { ok(sidfel.length === 0, `${namn}: inga fel i sidan`, sidfel[0]); await ctx.close() }
    return s
  }
  const ett = async ([hash, knapp, falt, text]) => {
    const s = await sida(hash), oppna = async () => { await s.m.getByRole('button', { name: knapp }).first().click(); await s.p.waitForTimeout(400) }
    try {
      await oppna(); await s.idag(); ok(s.fragor.length === 0 && await s.var() === 'idag', `${hash}: ett orört formulär lämnas utan fråga`, s.fragor.join())
      await s.p.evaluate((h) => { location.hash = h }, hash); await s.p.waitForTimeout(700); await oppna()
      const f = s.m.locator('form').getByLabel(falt).and(s.p.locator('input:not([type=date]):not([type=checkbox]):not([type=radio]), textarea')).first(); await f.fill(text)
      await s.idag(); ok(s.fragor.length === 1 && /inte sparat/.test(s.fragor[0]), `${hash}: menyn frågar innan det skrivna försvinner`, JSON.stringify(s.fragor))
      ok(await s.var() === hash && await f.inputValue() === text, `${hash}: med nej står texten kvar`)
      await s.p.goBack(); await s.p.waitForTimeout(400); ok(s.fragor.length === 2 && await s.var() === hash && await f.inputValue() === text, `${hash}: bakåt i telefonen frågar också`, `${s.fragor.length} ${await s.var()}`)
      await s.p.evaluate(() => { const nu = Date.now; Date.now = () => nu() + 120000; dispatchEvent(new Event('focus')) }); await s.p.waitForTimeout(800)
      ok(await f.inputValue() === text, `${hash}: texten står kvar när appen tas fram igen`)
      s.svar = true; await s.idag(); ok(s.fragor.length === 3 && await s.var() === 'idag', `${hash}: med ja lämnas sidan efter en enda fråga`, `${s.fragor.length} ${await s.var()}`)
      await s.p.evaluate((h) => { location.hash = h }, hash); await s.p.waitForTimeout(600); ok(s.fragor.length === 3, `${hash}: sedan frågas det inte igen`)
    } catch (e) { ok(false, `${hash}: går att gå igenom`, e.message.split('\n').slice(0, 2).join(' ')) }
    await s.slut(hash)
  }
  const sparat = async () => {
    const s = await sida('platser'); await s.m.getByRole('button', { name: 'Lägg till i kön' }).first().click(); await s.p.waitForTimeout(400)
    const form = s.m.locator('form').first(); await form.getByRole('button', { name: /Lägg till|Spara/ }).last().click(); await s.p.waitForTimeout(500)
    await form.getByLabel(/^Namn/).first().fill('Petra Lind'); await form.getByLabel(/^Lägenhet/).first().fill('1907')
    await form.getByRole('button', { name: /Lägg till|Spara/ }).last().click(); await s.p.waitForTimeout(900)
    ok(/Petra Lind/.test(await s.m.innerText()) && !(await form.isVisible()), 'raden sparas', (await s.m.locator('[role=alert]').allInnerTexts()).join())
    await s.idag(); ok(s.fragor.length === 0 && await s.var() === 'idag', 'efter en sparad rad frågar appen inte', s.fragor.join()); await s.slut('Sparat')
  }
  const utkast = async () => {
    const s = await sida('tycktill'); const f = s.m.locator('form textarea').first(); await f.fill('Bra att allt ligger på ett ställe'); await s.idag()
    ok(s.fragor.length === 0, 'där texten sparas som utkast behövs ingen fråga', s.fragor.join()); await s.p.evaluate(() => { location.hash = 'tycktill' }); await s.p.waitForTimeout(700)
    ok(await s.m.locator('form textarea').first().inputValue() === 'Bra att allt ligger på ett ställe', 'och texten ligger kvar'); await s.slut('Utkast')
  }
  const jobb = [...FALL.map((x) => () => ett(x)), sparat, utkast]; let i = 0
  await Promise.all([1, 2, 3].map(async () => { while (i < jobb.length) await jobb[i++]() }))
  await b.close(); console.log(fail ? `\n${fail} FEL` : '\nAllt klart'); process.exit(fail ? 1 : 0)
})()
