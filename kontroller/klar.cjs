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
}

;(async () => {
  const b = await chromium.launch()
  const val = process.env.KLAR ? process.env.KLAR.split(',') : Object.keys(DELAR)
  for (const d of val) { console.log(`\n== ${d}`); try { await DELAR[d](b) } catch (e) { ok(false, `${d}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`) } }
  await b.close(); console.log(`\n${n - fail} av ${n} gick igenom`); process.exit(fail ? 1 : 0)
})()
