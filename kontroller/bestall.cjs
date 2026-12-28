// Beställ hjälp: från en felanmälan till ett färdigt mejl, raden i händelseloggen och meddelandet till medlemmen.
const { chromium } = require('playwright')
const B = 'http://localhost:4180/?visning'
let fail = 0, n = 0
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
const enBredd = async (b, bredd, hojd) => {
  const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  const fel = []
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) }); p.on('pageerror', (e) => fel.push('PAGE ' + e.message))
  const vanta = (ms = 500) => p.waitForTimeout(ms), t = (s) => `${s} (${bredd})`
  const till = async (sida) => { await p.evaluate((s) => { location.hash = s }, sida); await vanta(900) }
  const ren = (s) => s.replace(/[\u00a0\u202f]/g, ' ')
  const arende = (ord) => p.locator('main li').filter({ hasText: /Ärende A\d/ }).filter({ hasText: ord }).first()
  const form = p.locator('[data-test=bestall]')
  try {
    await p.goto(B + '#arenden'); await p.locator('main h1').waitFor({ timeout: 25000 }); await vanta(900)
    const a = arende('tvättstugan droppar')
    await a.getByRole('button', { name: 'Beställ hjälp' }).click(); await form.waitFor(); await form.locator('[data-test=bestall-vem]').waitFor()
    ok(await form.getByLabel(/Exempelförvaltning AB/).isChecked(), t('förvaltaren är förvald när ingen särskild firma passar felet'))
    ok(!/Försäkringsbolaget|Huvudkranen/.test(await form.innerText()), t('försäkringsbolaget och platserna står inte bland firmorna'))
    const ruta = form.locator('[data-test=bestall-text]')
    let s = ren(await ruta.inputValue())
    ok(/Kranen i tvättstugan droppar/.test(s) && /Skriv ärende A4 på fakturan/.test(s) && /Birgitta Holm\nStyrelsen i Brf Linden/.test(s), t('texten säger vad som är fel, vad som ska stå på fakturan och vem som frågar'))
    ok(!/Lars Berg|070-174/.test(s), t('medlemmens namn och nummer lämnas inte ut av sig självt'))
    ok(!/namn och hur de når dig/.test(await form.locator('[data-test=bestall-medlem]').innerText()), t('medlemmen får inte veta något som inte stämmer'))
    await form.getByLabel(/Exempellås/).check(); await form.getByLabel(/Ta med medlemmens/).check(); await form.getByLabel(/Ring oss om/).fill('5 000'); await vanta(200)
    s = ren(await ruta.inputValue())
    ok(/Kontakt på plats: Lars Berg, 070-174 06 13/.test(s) && /dyrare än 5 000 kronor/.test(s), t('kontakten och taket kommer med när man väljer det'))
    ok(/Vi har bett Exempellås AB om hjälp/.test(await form.locator('[data-test=bestall-medlem]').innerText()), t('meddelandet till medlemmen följer firman'))
    ok(/^mailto:\?subject=.*A4&body=/.test(await form.getByRole('link', { name: 'Mejla' }).getAttribute('href')) && await form.getByRole('link', { name: /Ring 08-465 004 40/ }).getAttribute('href') === 'tel:0846500440', t('mejlet och samtalet öppnas med rätt innehåll'))
    await form.getByRole('button', { name: 'Kopiera' }).click(); await vanta(300)
    ok(ren(await p.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === s, t('hela texten kopieras'))
    await ruta.fill(s + '\nPorten står öppen på dagen.'); await vanta(200)
    ok(await form.getByRole('button', { name: 'Hämta tillbaka förslaget' }).count() === 1, t('den som ändrat kan få tillbaka förslaget'))
    ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), t('formuläret sticker inte ut åt sidan'))
    ok(await form.evaluate((e) => [...e.querySelectorAll('a,button,label')].every((x) => x.getBoundingClientRect().height >= 44)), t('allt går att träffa med tummen'))
    // Det som är skrivet finns kvar om man går till en annan sida och tillbaka.
    await till('idag'); await till('arenden'); await arende('tvättstugan droppar').getByRole('button', { name: 'Beställ hjälp' }).click(); await form.locator('[data-test=bestall-vem]').waitFor()
    ok(await form.getByLabel(/Exempellås/).isChecked() && /Porten står öppen/.test(await ruta.inputValue()), t('utkastet finns kvar efter en annan sida'))
    await form.getByRole('button', { name: 'Det är beställt' }).click(); await vanta(1000)
    const efter = ren(await arende('tvättstugan droppar').innerText())
    ok(/Exempellås AB har fått jobbet, \d+ [a-z]+/.test(efter), t('ärendet säger vem som har fått jobbet'))
    ok(/Beställde hjälp av Exempellås AB/.test(efter) && /Vi har bett firman ringa om det blir dyrare än 5 000 kronor/.test(efter), t('händelseloggen har beställningen'))
    ok(/Vi har bett Exempellås AB om hjälp med det du skrev om\. Firman har fått ditt namn/.test(efter), t('medlemmen har fått veta det'))
    ok(await arende('tvättstugan droppar').getByRole('button', { name: 'Beställ hjälp', exact: true }).count() === 0, t('knappen frågar inte en gång till'))
    // En ansökan beställer man inte hjälp till, och en firma som inte finns i listan går att skriva in.
    const andra = arende(/hög musik/)
    ok(await arende(/andrahand/i).getByRole('button', { name: 'Beställ hjälp' }).count() === 0, t('en ansökan om andrahand visar inte Beställ hjälp'))
    await andra.locator('details.mer summary').click(); await vanta(200); await andra.getByRole('button', { name: 'Beställ hjälp' }).click(); await form.locator('[data-test=bestall-vem]').waitFor()
    await form.getByLabel('Någon annan').check(); await form.getByRole('button', { name: 'Det är beställt' }).click(); await vanta(300)
    ok(/Skriv vem som har fått jobbet/.test(await form.locator('[role=alert]').innerText()), t('utan namn på firman sparas inget'))
    await form.getByRole('button', { name: 'Avbryt' }).click(); await vanta(300)
    ok(await form.count() === 0, t('Avbryt stänger formuläret'))
    // Revisorn läser, men beställer inte.
    await p.getByLabel('Du ser appen som').selectOption('p8'); await vanta(900); await till('arenden')
    ok(await p.locator('main').getByRole('button', { name: /Beställ hjälp/ }).count() === 0, t('revisorn beställer ingenting'))
  } catch (e) { ok(false, t('avbröts: ' + e.message.split('\n')[0])) }
  ok(fel.length === 0, t('inga konsolfel' + (fel.length ? ': ' + fel.slice(0, 2).join(' | ') : '')))
  await ctx.close()
}
;(async () => {
  const b = await chromium.launch()
  await Promise.all([enBredd(b, 390, 844), enBredd(b, 1280, 900)])
  await b.close(); console.log(`${n - fail} av ${n}`); process.exit(fail ? 1 : 0)
})()
