// Formulären: felet står vid fältet och markören är där, man hamnar vid rubriken och kommer tillbaka dit man var.
// Dessutom det som inte får gå att spara orört, Ångra i underhållsplanen och Styrelsens år.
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
    await p.goto('http://127.0.0.1:4180/?visning#moten'); await p.locator('main h1').waitFor(); await p.waitForTimeout(900)
    const sida = async (s) => { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(900) }
    const knapp = (namn, i = 0) => p.getByRole('button', { name: namn }).nth(i)
    const lage = () => p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(); return { y: Math.round(scrollY), tag: a.tagName, text: (a.labels?.[0] ?? a).innerText?.trim() ?? '', fel: a.getAttribute('aria-invalid') === 'true', rad: document.getElementById(a.getAttribute('aria-describedby') ?? '')?.innerText ?? '', syns: r.top >= 0 && r.bottom <= innerHeight } })

    // En hel sida som formulär: rubriken överst, och tillbaka till samma plats efteråt.
    const andra = knapp('Ändra mötet'); await andra.scrollIntoViewIfNeeded(); await p.waitForTimeout(150)
    const fore = (await lage()).y; await andra.click(); await p.waitForTimeout(400)
    let l = await lage()
    ok(l.tag === 'H1' && l.text === 'Ändra mötet' && l.syns, `${w}: formuläret öppnas vid sin rubrik (${l.tag})`)
    await p.getByLabel('Dag', { exact: true }).fill(''); await knapp('Spara ändringarna').click(); await p.waitForTimeout(300)
    l = await lage()
    ok(l.fel && l.text.startsWith('Dag') && l.syns && /Välj vilken dag/.test(l.rad), `${w}: en saknad dag markeras, med markören i fältet`)
    ok(await p.locator('[data-fel]').count() === 1, `${w}: felet står vid fältet när knappen är långt bort`)
    await p.getByLabel('Dag', { exact: true }).fill('2031-02-03'); await p.waitForTimeout(100)
    ok(await p.locator('[data-fel], [aria-invalid]').count() === 0, `${w}: markeringen försvinner när fältet rättas`)
    p.once('dialog', (d) => d.accept()); await knapp('Avbryt').click(); await p.waitForTimeout(900)
    l = await lage()
    ok(Math.abs(l.y - fore) < 5 && l.text === 'Ändra mötet', `${w}: Avbryt leder tillbaka till samma plats (${fore} → ${l.y})`)

    // Det som inte får gå att spara utan att någon har svarat.
    await sida('besiktningar'); await knapp('Lägg till en besiktning').click(); await p.waitForTimeout(300)
    await p.getByLabel('Besiktningen gjordes').fill('2026-01-15'); await knapp('Spara besiktningen').click(); await p.waitForTimeout(300)
    l = await lage()
    ok(l.text === 'Utan anmärkning' && l.fel && await p.locator('fieldset[data-fel], [data-test=besiktning-form] [role=alert]').count() > 0, `${w}: en besiktning sparas inte utan resultat`)
    await p.screenshot({ path: UT + `formular-${w}.png` })
    await sida('behorigheter'); await knapp('Lägg in en behörighet').click(); await p.waitForTimeout(300)
    await knapp('Spara behörigheten').click(); await p.waitForTimeout(300)
    l = await lage(); ok(l.text.startsWith('Vem') && l.fel, `${w}: en behörighet sparas inte utan person`)

    // Ångra i underhållsplanen, och förkortningar behåller stora bokstäver.
    await sida('underhall'); const antal = await p.locator('[data-test=underhall-rad]').count()
    await knapp(/^Det är gjort/).click(); await p.waitForTimeout(500)
    ok(await p.getByText(/belysningen till LED .* är markerat som gjort/).isVisible(), `${w}: beskedet skriver LED med stora bokstäver`)
    await knapp('Ångra').click(); await p.waitForTimeout(700)
    ok(await p.locator('[data-test=underhall-rad]').count() === antal && await p.getByText(/står i planen igen/).isVisible(), `${w}: arbetet går att ångra`)

    // Styrelsens år och förslaget till de boende.
    await sida('styrelsear')
    ok(await p.locator('[data-test=ar-fakturor] .arstal').innerText() !== '0' && await p.locator('[data-test=styrelsear] li').count() >= 4, `${w}: Styrelsens år visar vad som är gjort`)
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}: inget sticker ut`)
    await p.screenshot({ path: UT + `styrelsear-${w}.png`, fullPage: true })
    await knapp('Berätta för de boende').click(); await p.waitForTimeout(900)
    const nyhet = await p.locator('[data-test=skriv-nyhet] textarea').inputValue()
    ok(/har styrelsen/.test(nyhet) && !/\d\s?kr\b|falsk|stoppa/.test(nyhet), `${w}: förslaget till nyhet har inga belopp eller stoppade fakturor`)
    ok(await p.locator('[data-test=boendedok]').count() >= 0 && !/Nyheten syns nu/.test(await p.locator('body').innerText()), `${w}: inget publiceras av sig självt`)
    await knapp('Avbryt').click(); await sida('idag'); await sida('nyheter')
    ok(await p.locator('[data-test=skriv-nyhet]').count() === 0, `${w}: förslaget kommer inte tillbaka nästa gång`)
    ok(konsol.length === 0, `${w}: inga fel ` + konsol.join(' | '))
    await c.close()
  }))
  console.log(`\n${n - fel} av ${n}`); await b.close(); process.exit(fel ? 1 : 0)
})()
