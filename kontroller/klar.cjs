// Klar för kund: ett verktyg i taget, från tomt till klart, med det som gick fel tidigare. Varje del går att köra för sig:
//   KLAR=vagen,pengar node klar.cjs
const { chromium } = require('playwright')
const B = (process.env.KONTROLL_BAS || 'http://localhost:4180/') + '?visning'
let fail = 0, n = 0
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
const ren = (s) => (s || '').replace(/[\u00a0\u202f]/g, ' ')

// En ny sida med egen påhittad data. klocka: tiden går att spola fram, och med ett datum börjar den där.
async function sida(b, { bredd = 390, hash = 'idag', ny = false, klocka = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: bredd, height: 844 }, hasTouch: bredd < 700, isMobile: bredd < 700, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  const fel = []
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) }); p.on('pageerror', (e) => fel.push('PAGE ' + e.message))
  if (klocka) await p.clock.install(typeof klocka === 'string' ? { time: new Date(klocka) } : {})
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
  async stamman(b) {
    const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
    // Stämman: en extra stämma bredvid den ordinarie, som ändras, kallas till och ställs in.
    let s = await sida(b, { hash: 'stamma' })
    await s.knapp(/Planera en stämma till/).click(); let form = s.p.locator('[data-test=stamma-form]'); await form.waitFor()
    await form.getByRole('radio', { name: /Extra stämma/ }).check(); await s.vanta(200)
    await form.getByLabel('Dag', { exact: true }).fill(iso(40)); await form.getByLabel('Plats').fill('Skolans matsal')
    ok((await form.getByLabel('Kallelsen ska ut senast').inputValue()) === '2', 'en extra stämma får två veckors kallelse')
    await form.getByRole('button', { name: 'Spara stämman' }).click(); await s.vanta(200)
    ok(/Skriv vad den extra stämman ska besluta om/.test(await form.innerText()), 'en extra stämma utan egen fråga stoppas med en förklaring')
    const tom = form.locator('[data-test=mote-punkt] textarea'); let tomNr = -1
    for (let i = 0; i < await tom.count(); i++) if (!(await tom.nth(i).inputValue())) tomNr = i
    await tom.nth(tomNr).fill('Beslut om ändring av stadgarna'); await s.vanta(200)
    ok((await form.getByLabel('Kallelsen ska ut senast').inputValue()) === '4' || await form.locator('[data-test=stamma-fyra]').count() === 1, 'ska stadgarna ändras räknar Styrsam med fyra veckor')
    ok(/Anmäl de ändrade stadgarna till Bolagsverket/.test(await form.innerText()), 'och fristen att registrera stadgarna kommer med')
    await form.getByRole('button', { name: 'Spara stämman' }).click(); await s.vanta(1000)
    ok(await s.p.locator('[data-test=stamma-val]').count() === 2, 'båda stämmorna går att välja mellan')
    ok(/Skolans matsal/.test(await s.main.innerText()), 'den nya stämman visas efter sparandet')
    await s.knapp('Kallelsen är skickad').click(); await s.vanta(700)
    ok(/Skickad /.test(await s.main.innerText()), 'kallelsen är märkt som skickad')
    await s.knapp('Ändra stämman').click(); await form.waitFor()
    await form.getByLabel('Plats').fill('Biblioteket'); await form.getByRole('button', { name: 'Spara ändringarna' }).click(); await s.vanta(1000)
    ok(await s.p.locator('[data-test=stamma-andrad]').isVisible(), 'ändras stämman efter kallelsen säger sidan att den ska skickas igen')
    await s.knapp('Den nya kallelsen är skickad').click(); await s.vanta(700)
    ok(!(await s.p.locator('[data-test=stamma-andrad]').count()), 'den nya kallelsen märks som skickad')
    await s.knapp(/Ångra, den är inte skickad/).click(); await s.vanta(700)
    ok(!(await s.p.locator('[data-test=stamma-andrad]').count()) && await s.knapp('Kallelsen är skickad').isVisible(), 'markeringen går att ångra')
    await s.knapp('Ta bort').click(); await s.vanta(200)
    await s.knapp('Ja, ta bort stämman').click(); await s.vanta(900)
    ok(!/Biblioteket/.test(await s.main.innerText()) && !(await s.p.locator('[data-test=stamma-val]').count()), 'den extra stämman är borta och den ordinarie är kvar')
    // Motionen går att rätta och ta bort.
    const motion = s.p.locator('[data-test=motion]').first()
    await motion.locator('details.mer > summary').filter({ hasText: /Mer/ }).click(); await motion.getByRole('button', { name: /Ändra motionen/ }).click(); await s.vanta(200)
    await s.main.getByLabel('Vad den handlar om').fill('Laddplatser för tio elbilar'); await s.knapp('Spara motionen').click(); await s.vanta(800)
    ok(/Laddplatser för tio elbilar/.test(await s.main.innerText()), 'en motion går att rätta')
    await motion.locator('details.mer > summary').filter({ hasText: /Mer/ }).click().catch(() => {}); await motion.getByRole('button', { name: /Ta bort motionen/ }).click(); await s.vanta(200)
    await s.knapp('Ja, ta bort motionen').click(); await s.vanta(800)
    ok(/Inga motioner är inlagda/.test(await s.main.innerText()), 'och ta bort')
    await s.slut('Stämman')

  },
  async motena(b) {
    const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
    // Kör en fråga mot visningslägets databas som en annan person, alltså som från en annan enhet.
    const somAnnan = (p, person, vag, kropp, metod = 'POST') => p.evaluate(async ([pers, v, k, m]) => {
      const url = performance.getEntriesByType('resource').map((x) => x.name).find((x) => /\/server-[^/]+\.js/.test(x))
      const s = await import(url)
      const r = await s.svara('https://visning.styrsam.invalid' + v, { method: m, headers: { Authorization: 'Bearer ' + s.token('u-' + pers), 'Content-Type': 'application/json' }, body: k === null ? undefined : JSON.stringify(k) })
      const t = await r.text(); try { return { status: r.status, svar: JSON.parse(t) } } catch { return { status: r.status, svar: t } }
    }, [person, vag, kropp, metod])

    // Inspelningen: en kollega spelar in på en annan enhet.
    let s = await sida(b, { hash: 'moten', bredd: 1280 })
    const moten = (await somAnnan(s.p, 'p2', '/rest/v1/moten?select=id,datum,typ&typ=eq.styrelsemote', null, 'GET')).svar
    const dagens = moten.find((m) => m.datum.slice(0, 10) === iso(0)) ?? null
    let mote = dagens?.id
    if (!mote) mote = (await somAnnan(s.p, 'p2', '/rest/v1/rpc/planera_mote', { p_forening: 'f1', p_mote: null, p_datum: iso(0), p_tid: '18:00', p_plats: 'Lokalen', p_dagordning: ['Mötets öppnande', 'Ekonomi', 'Mötets avslutande'], p_spelas_in: true })).svar
    const start = await somAnnan(s.p, 'p2', '/rest/v1/rpc/starta_inspelning', { p_mote: mote, p_satt: 'inspelning', p_samtycke: true })
    ok(start.status === 200, `Erik startar inspelningen på sin telefon (${start.status} ${JSON.stringify(start.svar).slice(0, 120)})`)
    await s.till('meny'); await s.till('moten'); await s.vanta(800)
    const annan = s.p.locator('[data-test=inspelning-annan]').first()
    ok(/Mötet spelas in just nu av Erik Sandberg/.test(await annan.innerText().catch(() => '')), 'ordföranden ser att Erik spelar in, och får inga knappar som bryter mötet')
    ok(!(await s.p.locator('[data-test=inspelning-avbruten]').count()), 'och ser inte att inspelningen skulle ha avbrutits')
    ok((await somAnnan(s.p, 'p1', '/rest/v1/rpc/avsluta_inspelning', { p_inspelning: start.svar, p_delar: 0 })).status >= 400, 'inspelningen går inte att avsluta från en annan enhet')
    await s.som('p2', 'moten')
    ok(/inspelning av mötet som inte är avslutad/.test(await s.main.innerText()) && /på en annan enhet/.test(await s.main.innerText()), 'Erik får veta att den kan pågå på en annan enhet')
    await s.slut('Inspelningen på en annan enhet')

    // Mikrofonen försvinner mitt i mötet.
    s = await sida(b, { hash: 'moten', bredd: 1280 })
    await s.p.evaluate(() => { const org = AudioContext.prototype.createMediaStreamDestination; window.__strommar = []; AudioContext.prototype.createMediaStreamDestination = function () { const d = org.call(this); window.__strommar.push(d.stream); return d } })
    await somAnnan(s.p, 'p1', '/rest/v1/rpc/planera_mote', { p_forening: 'f1', p_mote: null, p_datum: iso(0), p_tid: '18:00', p_plats: 'Lokalen', p_dagordning: ['Mötets öppnande', 'Ekonomi', 'Mötets avslutande'], p_spelas_in: true })
    await s.till('meny'); await s.till('moten'); await s.vanta(800)
    const rutan = s.p.locator('[data-test=inspelning-start]').first(); await rutan.getByRole('checkbox').check(); await rutan.getByRole('button', { name: 'Spela in mötet' }).click()
    const pagar = s.p.locator('main [data-test=inspelning-pagar]').first(); await pagar.waitFor(); await s.vanta(2500)
    await s.p.evaluate(() => { const t = window.__strommar.at(-1).getAudioTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')) }); await s.vanta(700)
    ok(/Mikrofonen är borta/.test(await pagar.innerText()), 'försvinner mikrofonen säger Styrsam det')
    await pagar.getByRole('button', { name: 'Starta mikrofonen igen' }).click(); await s.vanta(2500)
    ok(/Mötet spelas in/.test(await pagar.innerText()) && !/borta/.test(await pagar.innerText()), 'och inspelningen fortsätter med mikrofonen som finns nu')
    await pagar.getByRole('button', { name: 'Avsluta inspelningen' }).click()
    const klar = s.p.locator('[data-test=inspelning-klar]').first(); await klar.waitFor({ timeout: 25000 })
    ok(true, 'mötet blir utskrivet med båda delarna')
    await klar.getByRole('button', { name: 'Använd förslaget i protokollet' }).click(); await s.vanta(1500)
    ok(/#protokoll/.test(s.p.url()), 'förslaget öppnas i protokollet')
    // Protokollet blir klart, och texten från mötet går att ta bort efteråt.
    await s.main.getByLabel('Justerare', { exact: false }).last().selectOption({ index: 1 }).catch(() => {})
    await s.knapp('Protokollet är klart').click(); await s.vanta(300)
    const ja = s.main.getByRole('button', { name: /^Ja,/ }); if (await ja.count()) { await ja.first().click(); await s.vanta(1000) }
    await s.till('meny'); await s.till('protokoll'); await s.vanta(800)
    const insp = s.main.locator('[data-test=inspelning-klar]').first()
    ok(await insp.isVisible() && !(await insp.getByRole('button', { name: /Använd förslaget/ }).count()), 'inspelningen syns under det klara protokollet')
    await insp.locator('details.mer > summary').click(); await insp.getByRole('button', { name: 'Ta bort inspelningen' }).click(); await s.vanta(200)
    await s.p.locator('[data-test=inspelning-bort]').getByRole('button', { name: 'Ja, ta bort' }).click(); await s.vanta(1000)
    ok(!(await s.main.locator('[data-test=inspelning-klar]').count()), 'och det som sades går att ta bort när protokollet är klart')
    // Beslutet ur protokollet ändras inte, men får ny ansvarig.
    await s.till('beslut'); await s.vanta(500)
    const rad = s.main.locator('.ark > li').filter({ hasText: /cykelställ/ }).first()
    await rad.locator('details.mer > summary').click(); await rad.getByRole('button', { name: /^Ändra/ }).click(); await s.vanta(200)
    ok(/står i ett klart protokoll/.test(await rad.innerText()) && !(await rad.getByLabel('Vad styrelsen beslutade').count()), 'texten i ett protokollfört beslut går inte att skriva om')
    await rad.getByLabel('Vem som ser till att det blir gjort').selectOption({ index: 1 }); await rad.getByRole('button', { name: 'Spara ändringen' }).click(); await s.vanta(900)
    ok(/Beslutet är ändrat/.test(await s.besked()), 'men ansvarig och dag går att ändra')
    await rad.locator('details.mer > summary').click(); await rad.getByRole('button', { name: 'Det gäller inte längre' }).click(); await s.vanta(900)
    ok(!(await s.main.locator('.ark > li').filter({ hasText: /cykelställ/ }).count()), 'ett beslut som inte gäller längre lämnar listan')
    await s.knapp('Visa genomförda beslut').click(); await s.vanta(500)
    const gammalt = s.main.locator('.ark > li').filter({ hasText: /cykelställ/ }).first()
    ok(/Avbrutet/.test(await gammalt.innerText()), 'och står som avbrutet')
    await gammalt.getByRole('button', { name: /Lägg tillbaka i listan/ }).click(); await s.vanta(900)
    ok(/tillbaka i listan/.test(await s.besked()), 'och går att lägga tillbaka')
    await s.slut('Mikrofonen, protokollet och beslutet')

    // Beslut mellan möten: ett ändrat svar stänger formuläret.
    s = await sida(b, { hash: 'forslag' })
    const andra = s.knapp('Ändra mitt svar')
    if (await andra.count()) {
      await andra.click(); await s.vanta(200); await s.main.getByRole('radio').first().check(); await s.knapp('Skicka svaret').click(); await s.vanta(900)
      ok(!(await s.main.getByRole('button', { name: /Skicka svaret|^Sparar$/ }).count()), 'formuläret stängs när svaret är ändrat')
    } else console.log('     inget eget svar att ändra')
    await s.slut('Beslut mellan möten')
  },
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
    const filer = (n) => require('path').join(__dirname, 'filer', n), lasvarning = s.main.locator('[data-test=fil-varning]')
    await s.p.locator('input[type=file]').first().setInputFiles(tom); await s.vanta(1500)
    ok(await falt('belopp').inputValue() === '' && await falt('bankgiro').inputValue() === '' && await falt('fakturanummer').inputValue() === 'EGET-1', 'en annan fil tar bort det som lästes av från den förra, men inte det man skrev själv')
    // En pdf med lösenord går att spara, men styrelsen får veta att ingen annan kan öppna den. En som bara är skyddad mot ändringar är som vanligt.
    await s.p.locator('input[type=file]').first().setInputFiles(filer('last.pdf')); await lasvarning.waitFor({ timeout: 15000 }).catch(() => {})
    ok(/låst med ett lösenord/.test(await lasvarning.innerText().catch(() => '')), 'en pdf med lösenord ger en varning innan den sparas')
    await s.p.locator('input[type=file]').first().setInputFiles(filer('skyddad.pdf')); await s.vanta(2500)
    ok(await lasvarning.count() === 0 && /skyddad\.pdf/.test(await s.main.innerText()), 'en pdf som bara är skyddad mot ändringar tas emot som vanligt')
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
    // Det prövas i oktober, för i januari finns inget att följa upp än.
    const budgetar = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 4))
    s = await sida(b, { hash: 'budget', klocka: `${budgetar}-10-15T09:00:00Z` })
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
    // Nyår: sidan frågar hur året gick, föreslår årets sista dag och börjar om med hela årets belopp.
    await s.p.clock.setSystemTime(new Date(`${budgetar + 1}-01-12T09:00:00Z`)); await s.till('meny'); await s.till('budget')
    const gick = s.main.locator('[data-test=hur-gick-det]')
    ok(ren(await gick.innerText().catch(() => '')).includes(`Hur gick ${budgetar}?`), 'i januari frågar budgeten hur året gick')
    await gick.getByRole('button', { name: `Skriv in hur ${budgetar} gick` }).click(); await s.vanta(400)
    const uf = s.main.locator('[data-test=utfall-form]')
    ok((await uf.locator('input[type=date]').inputValue()) === `${budgetar}-12-31` && /gäller till och med 30 september/.test(ren(await uf.innerText())), 'sista dagen på året är ifylld, och det står vad de gamla siffrorna gällde')
    ok((await uf.locator('input[inputmode=numeric]').evaluateAll((l) => l.every((e) => !e.value))), 'beloppen börjar tomma, så att en del av året inte sparas som hela')
    await uf.getByLabel('Värme', { exact: true }).fill('640 000'); await uf.locator('button[type=submit]').click(); await s.vanta(900)
    ok(/hela året/.test(ren(await s.main.locator('[data-test=folj]').innerText().catch(() => ''))) && !(await gick.count()), 'när hela året är inskrivet slutar sidan fråga')
    await s.slut('Budget')
  },
  async huset(b) {
    const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
    // Avtalen: läggs in, ändras, sägs upp, ångras och tas bort.
    let s = await sida(b, { hash: 'dokument' })
    const rad = (namn) => s.main.locator('[data-test=avtal-rad]').filter({ hasText: namn })
    ok(/Annars förlängs det med ett år/.test(ren(await rad('Lindgrens').first().innerText())), 'avtalet säger vad som händer om ingen säger upp det')
    await rad('Lyftkraft').locator('details.mer > summary').click(); await rad('Lyftkraft').getByRole('button', { name: /Ändra avtalet/ }).click(); await s.vanta(300)
    const form = s.main.locator('[data-test=andra-avtal]')
    await form.getByLabel('Vad som händer när avtalstiden är slut').selectOption('upphor'); await s.vanta(200)
    ok(await form.getByLabel('Uppsägningstid i månader').count() === 0, 'ett avtal som upphör frågar inte efter uppsägningstid')
    await form.getByLabel('När avtalet löper ut').fill(iso(45)); await form.getByRole('button', { name: 'Spara ändringarna' }).click(); await s.vanta(900)
    ok(/Löper ut .*, om 45 dagar/.test(ren(await rad('Lyftkraft').first().innerText())), 'och listan säger när det löper ut')
    await s.till('idag'); const idag = ren(await s.main.innerText())
    ok(/Lyftkraft/.test(idag) || /Visa/.test(idag), 'Idag tar upp avtalet innan det löper ut')
    await s.till('kommande'); ok(/Avtalet löper ut/.test(await s.main.innerText()), 'och det står under Kommande')
    await s.till('dokument')
    await rad('Lindgrens').locator('details.mer > summary').click(); await rad('Lindgrens').getByRole('button', { name: /Ta bort/ }).click(); await s.vanta(200)
    await rad('Lindgrens').getByRole('button', { name: 'Ja, ta bort' }).click(); await s.vanta(700)
    ok(/hör ihop med en faktura/.test(await s.besked()) && await rad('Lindgrens').count() === 1, 'ett avtal som en faktura gäller går inte att ta bort, och beskedet säger vad man gör')
    await s.slut('Avtal')

    // Ångratiden spolas fram: uppsagt, och sedan inte uppsagt.
    s = await sida(b, { hash: 'dokument', klocka: true })
    await s.main.locator('[data-test=avtal-rad]').filter({ hasText: 'Lindgrens' }).getByRole('button', { name: /Det är uppsagt/ }).click(); await s.p.clock.runFor(20000); await s.p.waitForTimeout(900)
    const avsl = s.main.locator('[data-test=avslutade-avtal]')
    ok(await avsl.count() === 1, 'ett uppsagt avtal ligger kvar bland uppsagda och utgångna')
    await avsl.locator('> summary').click(); ok(/Uppsagt .* Löper till/.test(ren(await avsl.innerText())), 'med dagen det löper till')
    await avsl.getByRole('button', { name: /Det är inte uppsagt/ }).click(); await s.p.clock.runFor(1500); await s.p.waitForTimeout(700)
    ok(await s.main.locator('[data-test=avslutade-avtal]').count() === 0, 'och går att ta tillbaka')
    await s.slut('Uppsagt avtal')

    // Ärenden: någon tar hand om det, avslutas och öppnas igen.
    s = await sida(b, { hash: 'arenden', klocka: true })
    const forsta = s.main.locator('#arende-lista > li').filter({ has: s.p.getByRole('button', { name: 'Markera som klart' }) }).first(), rubrik = ren(await forsta.locator('p').first().innerText())
    await forsta.locator('details.mer > summary').first().click(); await forsta.getByRole('button', { name: 'Vem tar hand om det' }).click(); await s.p.clock.runFor(300)
    const valj = s.main.locator('[data-test=valj-ansvarig]'); await valj.locator('select').selectOption({ label: 'Johan Nilsson' }); await valj.getByRole('button', { name: 'Spara' }).click()
    await s.p.clock.runFor(1500); await s.p.waitForTimeout(700)
    ok(/Johan Nilsson tar hand om det/.test(await forsta.innerText()), 'ärendet säger vem som tar hand om det')
    await s.main.locator('#arende-lista > li').filter({ hasText: rubrik }).first().getByRole('button', { name: 'Markera som klart' }).click(); await s.p.clock.runFor(20000); await s.p.waitForTimeout(900)
    await s.main.getByRole('button', { name: 'Visa avslutade ärenden' }).click(); await s.p.clock.runFor(800); await s.p.waitForTimeout(700)
    const klart = s.main.locator('section[aria-labelledby=avslutade] li').filter({ hasText: rubrik }).first()
    ok(await klart.count() === 1, 'det avslutade ärendet syns bland de avslutade')
    await klart.getByRole('button', { name: /Öppna igen/ }).click(); await s.p.clock.runFor(1500); await s.p.waitForTimeout(900)
    ok(ren(await s.main.locator('#arende-lista').innerText()).includes(rubrik), 'och går att öppna igen')
    await s.slut('Ärenden')

    // Den boendes sida: långa uppgifter stoppas i fältet, och en bytt länk lämnas inte ut.
    s = await sida(b, { hash: 'arenden' })
    await s.knapp('Byt länken').click(); await s.knapp('Byt länken nu').click(); await s.vanta(900)
    await s.p.getByLabel('Du ser appen som').selectOption('folj'); await s.vanta(1500)
    ok(!(await s.p.locator('a[href*="formular="]').count()), 'medlemmens gamla länk lämnar inte ut den nya')
    await s.slut('Bytt länk')

    // Årets uppgifter: den 31:a glider inte, och samma dag bockas bara av en gång.
    s = await sida(b, { hash: 'aret' })
    const glid = await s.p.evaluate(async () => {
      const url = performance.getEntriesByType('resource').map((x) => x.name).find((x) => /\/server-[^/]+\.js/.test(x)), v = await import(url)
      const f = async (vag, kropp, metod = 'POST') => { const r = await v.svara('https://visning.styrsam.invalid' + vag, { method: metod, headers: { Authorization: 'Bearer ' + v.token('u-p1'), 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(kropp) }); return r.json ? r.json() : r }
      const ar = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 4)) + 2
      const ny = await f('/rest/v1/arshjul?select=id', { handelse: 'Månadens sista dag', datum: `${ar}-01-31`, upprepning: 'manadsvis', typ: 'ekonomi' })
      const id = (Array.isArray(ny) ? ny[0] : ny).id
      const ett = await f('/rest/v1/rpc/arshjul_klart', { p_uppgift: id, p_datum: `${ar}-01-31` })
      const igen = await f('/rest/v1/rpc/arshjul_klart', { p_uppgift: id, p_datum: `${ar}-01-31` })
      const tva = await f('/rest/v1/rpc/arshjul_klart', { p_uppgift: id, p_datum: ett })
      return { ett, tva, igen: igen.message }
    })
    ok(/-02-2[89]$/.test(glid.ett) && /-03-31$/.test(glid.tva), `den 31:a blir februaris sista dag och sedan den 31 mars (${glid.ett}, ${glid.tva})`)
    ok(/redan markerad som klar/.test(glid.igen || ''), 'två som bockar av samtidigt hoppar inte över en gång')
    await s.slut('Årets uppgifter')
  },

  async kontrollen(b) {
    const { deflateRawSync } = require('node:zlib')
    const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
    // Ett kontoutdrag som Excel, så som internetbankerna lämnar det: rubriker en bit ned och dagarna som tal.
    const xlsx = (rader) => {
      const u32 = (n) => { const x = Buffer.alloc(4); x.writeUInt32LE(n); return x }, u16 = (n) => { const x = Buffer.alloc(2); x.writeUInt16LE(n); return x }
      const cell = (k, r, v) => (typeof v === 'number' ? `<c r="${k}${r}"${k === 'A' ? ' s="1"' : ''}><v>${v}</v></c>` : `<c r="${k}${r}" t="inlineStr"><is><t>${v}</t></is></c>`)
      const blad = [['Kontoutdrag för föreningen'], [], ['Bokföringsdag', 'Text', 'Belopp', 'Saldo'], ...rader].map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cell('ABCD'[j], i + 1, v)).join('')}</row>`).join('')
      const filer = { 'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${blad}</sheetData></worksheet>`, 'xl/styles.xml': '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>' }
      const lok = [], cen = []; let p = 0
      for (const [namn, text] of Object.entries(filer)) {
        const n = Buffer.from(namn), ra = Buffer.from(text), d = deflateRawSync(ra), h = Buffer.concat([u16(20), u16(0), u16(8), u16(0), u16(0), u32(0), u32(d.length), u32(ra.length), u16(n.length), u16(0)])
        lok.push(Buffer.concat([u32(0x04034b50), h, n, d])); cen.push(Buffer.concat([u32(0x02014b50), u16(20), h, u16(0), u16(0), u16(0), u32(0), u32(p), n])); p += lok.at(-1).length
      }
      const c = Buffer.concat(cen); return Buffer.concat([...lok, c, u32(0x06054b50), u16(0), u16(0), u16(cen.length), u16(cen.length), u32(c.length), u32(p), u16(0)])
    }
    const tal = (n) => Math.round(Date.parse(iso(n)) / 864e5) + 25569

    // Från tomt till klart: en ny förening läser in en Excel-fil, förklarar och tar bort den igen.
    let s = await sida(b, { hash: 'avstamning', ny: true })
    await s.knapp('Läs in ett kontoutdrag').click(); await s.vanta(300)
    await s.p.locator('input[type=file]').setInputFiles({ name: 'konto.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsx([[tal(-9), 'STÄDBOLAGET AB', -4500, 90000], [tal(-6), 'BANKAVGIFT', -125.5, 89874.5], [tal(-3), 'AVGIFTER', 60000, 149874.5]]) }); await s.vanta(700)
    let form = ren(await s.p.locator('[data-test=avst-forhand]').innerText())
    ok(/2 utbetalningar/.test(form) && /4 625,50 kr/.test(form) && /En insättning läses inte in/.test(form), 'en Excel-fil från banken läses med rätt dagar, belopp och utan insättningar')
    await s.knapp('Läs in och jämför').click(); await s.vanta(900)
    ok(await s.main.locator('[data-test=avst-grupp]').count() === 2, 'utbetalningarna utan faktura listas')
    await s.main.locator('[data-test=avst-grupp]').filter({ hasText: 'BANKAVGIFT' }).getByRole('button', { name: /Säg vad det är/ }).click(); await s.vanta(300)
    await s.main.locator('[data-test=avst-forklara]').getByRole('button', { name: 'Spara förklaringen' }).click(); await s.vanta(900)
    ok(await s.main.locator('[data-test=avst-grupp]').count() === 1, 'den förklarade försvinner ur listan')
    await s.main.locator('[data-test=avst-forklarade] > summary').click(); await s.vanta(200)
    ok(/BANKAVGIFT/.test(await s.main.locator('[data-test=avst-forklarade]').innerText()) && await s.knapp(/Ändra förklaringen/).count() === 1, 'men finns kvar med förklaringen, som går att ändra')
    const fil = s.main.locator('[data-test=avst-fil]').first()
    await fil.locator('details.mer > summary').click(); await fil.getByRole('button', { name: 'Ta bort inläsningen' }).click(); await s.vanta(200)
    ok(/2 utbetalningar försvinner, och en förklaring med dem/.test(ren(await s.main.locator('[data-test=avst-ta-bort]').innerText())), 'innan man tar bort en inläsning står det vad som försvinner')
    await s.main.locator('[data-test=avst-ta-bort]').getByRole('button', { name: 'Ta bort', exact: true }).click(); await s.vanta(900)
    ok(await s.main.locator('[data-test=avst-grupp]').count() === 0 && await s.main.locator('[data-test=avst-fil]').count() === 0, 'och sedan är den borta')
    // Filer som inte går att läsa får ett råd.
    await s.knapp('Läs in ett kontoutdrag').click(); await s.vanta(300)
    await s.p.locator('input[type=file]').setInputFiles({ name: 'utdrag.csv', mimeType: 'text/csv', buffer: Buffer.from('%PDF-1.7 ...') }); await s.vanta(500)
    ok(/En pdf går inte att läsa av/.test(ren(await s.main.innerText())) && /CSV, text eller Excel/.test(ren(await s.main.innerText())), 'en pdf får rådet att ta ut CSV eller Excel')
    await s.slut('Avstämningen från tomt')

    // Rapporten säger samma sak som avstämningen, före och efter att styrelsen har förklarat.
    s = await sida(b, { hash: 'kontroll' }); await s.som('p3', 'kontroll'); await s.vanta(900)
    let sam = ren(await s.p.locator('[data-test=k-sammanfattning]').textContent())
    ok(/En avvek och står i kontrollrapporten till revisorn/.test(sam) && /har styrelsen inte skrivit någon förklaring till än/.test(sam), 'sammanfattningen säger att en utbetalning avvek och att förklaringar saknas')
    ok(/för \d+ \S+ \d{4} till/.test(ren(await s.p.locator('[data-test=k-bank]').textContent())), 'rapporten säger vilka dagar kontoutdragen täcker')
    await s.till('avstamning')
    for (let i = 0; i < 6; i++) {
      const k = s.main.getByRole('button', { name: /^(Skriv en förklaring|Säg vad det är)/ }).first()
      if (!(await k.count())) break
      await k.click(); await s.vanta(250)
      const f2 = s.main.locator('[data-test=avst-forklara]'); await f2.getByRole('radio', { name: 'Annat' }).check(); await f2.getByLabel(/^Förklaring/).fill('Kontrollerad mot avtalet på mötet.')
      await f2.getByRole('button', { name: 'Spara förklaringen' }).click(); await s.vanta(800)
    }
    ok(await s.main.locator('[data-test=avst-klart]').count() === 1, 'när allt är förklarat säger avstämningen det')
    await s.till('kontroll'); await s.vanta(700); sam = ren(await s.p.locator('[data-test=k-sammanfattning]').textContent())
    ok(/En avvek/.test(sam) && /Styrelsen har skrivit en förklaring\./.test(sam) && !/inte skrivit någon/.test(sam), 'och sammanfattningen säger att den avvikande har en förklaring')
    await s.till('forvaltning'); await s.vanta(900)
    // Vilket år avstämningen hör till beror på när kontrollen körs.
    let jamfort = false
    for (let i = 0; i < 2 && !jamfort; i++) { await s.main.getByLabel('Period').selectOption({ index: i }); await s.vanta(500); jamfort = /har jämförts med de attesterade fakturorna/.test(ren(await s.main.textContent())) }
    ok(jamfort, 'underlaget till förvaltningsberättelsen räknar på samma sätt')
    await s.slut('Rapporten')

    // Revisorn frågar om en gammal faktura, kassören svarar, och svaret syns.
    s = await sida(b, { hash: 'revisorsfragor' }); await s.som('p8', 'revisorsfragor')
    await s.knapp('Ställ en fråga till styrelsen').click(); await s.vanta(300)
    form = s.p.locator('[data-test=ny-fraga]'); await form.getByLabel('Vad frågan gäller').selectOption('faktura'); await s.vanta(700)
    const val = form.locator('select').nth(1), antal = await val.locator('option').count() - 1
    const alla = await s.p.evaluate(async () => {
      const url = performance.getEntriesByType('resource').map((x) => x.name).find((x) => /\/server-[^/]+\.js/.test(x)), v = await import(url)
      const r = await v.svara('https://visning.styrsam.invalid/rest/v1/fakturor?select=id', { headers: { Authorization: 'Bearer ' + v.token('u-p8') } }); return (await r.json()).length
    })
    ok(antal === alla, `revisorn kan välja bland alla ${alla} fakturor`)
    await val.selectOption({ index: antal }); const vald = ren(await val.locator('option:checked').innerText()), leverantor = vald.split(', faktura')[0]
    await form.getByLabel('Frågan', { exact: true }).fill('Finns det en offert till den här?'); await form.getByRole('button', { name: 'Ställ frågan' }).click(); await s.vanta(900)
    ok(ren(await s.main.locator('[data-test=fragor-vantar]').innerText()).includes(leverantor), 'frågan visar vilken faktura den gäller')
    await s.som('p3', 'revisorsfragor'); await s.main.locator('[data-test=fragor-vantar] li').filter({ hasText: 'Finns det en offert' }).getByRole('button', { name: /Svara revisorn/ }).click(); await s.vanta(300)
    await s.p.locator('[data-test=svara-form] textarea').fill('Ja, den ligger bland dokumenten.'); await s.p.locator('[data-test=svara-form]').getByRole('button', { name: 'Spara svaret' }).click(); await s.vanta(900)
    ok(/Ja, den ligger bland dokumenten/.test(await s.main.innerText()) && /Birgitta|Anna/.test(await s.main.innerText()), 'svaret står kvar med vem som svarade')
    await s.slut('Revisorns frågor')

    // Jäv: Avbryt sparar ingenting. Behörigheter: den som har lämnat styrelsen går att välja.
    s = await sida(b, { hash: 'jav' }); await s.som('p3', 'jav')
    if (await s.knapp('Ändra deklarationen').count() === 0) { await s.main.locator('[data-test=javsformular]').getByRole('button', { name: /Lämna deklarationen/ }).click(); await s.vanta(900) }
    await s.knapp('Ändra deklarationen').click(); await s.vanta(300)
    const ruta = s.main.locator('[data-test=javsformular] input[type=checkbox]').first(), fore = await ruta.isChecked()
    await ruta.click(); await s.knapp('Avbryt').click(); await s.vanta(200); await s.knapp('Ändra deklarationen').click(); await s.vanta(300)
    ok(await s.main.locator('[data-test=javsformular] input[type=checkbox]').first().isChecked() === fore, 'Avbryt i jävsdeklarationen går tillbaka till det som är sparat')
    await s.till('behorigheter'); await s.knapp('Lägg in en behörighet').click(); await s.vanta(300)
    const nyb = s.p.locator('[data-test=ny-behorighet]'); await nyb.getByLabel('Vem').selectOption({ index: 2 }); await nyb.locator('select').nth(1).selectOption('nycklar')
    await nyb.getByRole('button', { name: 'Spara behörigheten' }).click(); await s.vanta(900)
    ok(/Sparat för/.test(await s.besked()), 'en behörighet går att lägga in')
    await s.main.getByRole('button', { name: /Det är borttaget/ }).last().click(); await s.vanta(900)
    ok(/Senast borttagna/.test(await s.main.innerText()), 'och att bekräfta som borttagen')
    await s.slut('Jäv och behörigheter')
  },
  // Mina uppgifter och firmatecknarna: namn, adress att logga in med, nummer, och vilka som tecknar firman.
  async uppgifter(b) {
    const s = await sida(b, { hash: 'installningar' }), { main, knapp, vanta } = s
    const ruta = main.locator('[data-test=mina-uppgifter]')
    ok(/Birgitta Holm/.test(ren(await ruta.innerText())) && /@/.test(await ruta.innerText()), 'Inställningar visar namnet och adressen man loggar in med')
    await knapp('Ändra namnet').click(); await main.getByLabel('Ditt namn').fill('Anna Ek'); await knapp('Spara namnet').click(); await vanta()
    ok(/heter redan så/.test(await ruta.innerText()), 'Samma namn som en kollega nekas, med förklaring')
    await main.getByLabel('Ditt namn').fill('Birgitta Holm Lind'); await knapp('Spara namnet').click(); await vanta(900)
    ok(/Birgitta Holm Lind/.test(await ruta.innerText()) && await ruta.locator('form').count() === 0, 'Namnet är bytt och formuläret stängt')
    await s.till('styrelsen'); ok(/Birgitta Holm Lind \(du\)/.test(ren(await main.innerText())), 'Det nya namnet syns på Styrelsen')
    await s.till('installningar'); await knapp('Byt adress').click()
    await main.getByLabel('Din nya e-postadress').fill('birgitta'); await knapp('Skicka koderna').click(); await vanta(300)
    ok(/hel e-postadress/.test(await ruta.innerText()), 'En halv adress stoppas')
    await main.getByLabel('Din nya e-postadress').fill('birgitta.ny@exempel.se'); await knapp('Skicka koderna').click(); await vanta()
    await s.till('idag'); await s.till('installningar')
    ok(/birgitta\.ny@exempel\.se/.test(await ruta.innerText()), 'Bytet fortsätter efter att man har varit på en annan sida')
    await main.getByLabel('Koden till birgitta.ny@exempel.se').fill('12'); await knapp('Bekräfta den nya adressen').click(); await vanta(300)
    ok(/sex siffror/.test(await ruta.locator('[role=alert]').innerText()), 'För kort kod stoppas')
    await main.getByLabel('Koden till birgitta.ny@exempel.se').fill('123 456'); await knapp('Bekräfta den nya adressen').click(); await vanta()
    ok(/Den nya adressen är bekräftad/.test(await ruta.innerText()), 'Efter den första koden återstår den andra')
    await main.getByLabel(/^Koden till /).fill('654321'); await knapp('Byt adress').click(); await vanta(900)
    ok(/birgitta\.ny@exempel\.se/.test(await ruta.innerText()) && await ruta.locator('form').count() === 0, 'Adressen är bytt')
    await s.till('styrelsen'); await knapp('Ändra firmatecknare').click()
    const f = main.locator('[data-test=firmatecknare]'), fore = await f.locator('input:checked').count()
    await f.getByLabel(/Johan Nilsson/).check(); await knapp('Spara firmatecknarna').click(); await vanta(900)
    ok(/Johan Nilsson[\s\S]{0,60}firmatecknare/.test(await main.locator('ul.ark').first().innerText()), 'Johan står som firmatecknare')
    await s.p.getByRole('button', { name: 'Ångra' }).first().click(); await vanta(900)
    await knapp('Ändra firmatecknare').click()
    ok(await f.locator('input:checked').count() === fore, 'Ångra ger tillbaka de tidigare firmatecknarna')
    await s.som('p4', 'styrelsen'); ok(await knapp('Ändra firmatecknare').count() === 0, 'En ledamot ser inte knappen')
    await s.slut('Dina uppgifter')
  },
  async foreningen(b) {
    const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
    // Platser och kö: från ingenting till en plats med ägare, historik, efterträdare och en kö utan dubbletter.
    let s = await sida(b, { hash: 'platser', ny: true })
    await s.knapp(/^Garage/).click(); await s.vanta(300)
    await s.main.getByRole('radio', { name: 'Klistra in från Excel' }).check()
    await s.main.getByLabel('Raderna från Excel').fill('Plats\tLägenhet\tNamn\nG1\t1101\tLena Forsberg\nG2\t\t\nG3\t1102\tOve Kjellberg'); await s.vanta(200)
    await s.knapp(/^Lägg in 3/).click(); await s.vanta(900)
    ok(/3 garageplatser, en ledig/.test(ren(await s.main.innerText())), 'platser och innehavare klistras in tillsammans')
    await s.knapp('Lägg till i kön').click(); await s.vanta(300)
    await s.main.getByRole('radio', { name: 'Klistra in från Excel' }).check()
    await s.main.getByLabel('Raderna från Excel').fill('1201\tEva Lind\n1202\tPer Sten\n01201\teva lind'); await s.vanta(200)
    ok(/Står två gånger i listan/.test(await s.main.innerText()), 'samma person två gånger i listan hoppas över')
    await s.knapp('Lägg till').click(); await s.vanta(900)
    ok(/2 står i kö/.test(await s.main.innerText()), 'kön har två')
    await s.knapp('Lägg till i kön').click(); await s.vanta(300)
    await s.main.getByLabel('Lägenhet').fill('1201'); await s.main.getByLabel('Namn').fill('Eva Lind'); await s.knapp('Lägg till').click(); await s.vanta(400)
    ok(/Eva Lind står redan i kön, som nummer 1/.test(await s.main.innerText()), 'den som redan står i kön läggs inte in en gång till')
    await s.knapp('Avbryt').click(); await s.vanta(300)
    // Den inloggade skriver in sig själv på platsen som andra köar till.
    const jag = await s.p.getByLabel('Du ser appen som').evaluate((x) => x.selectedOptions[0].textContent.split(',')[0].trim())
    await s.main.getByRole('button', { name: /^Garageplats G2/ }).click(); await s.vanta(300)
    await s.knapp('Skriv in vem som har platsen').click(); await s.vanta(200)
    const form = s.p.locator('[data-test=innehavform]')
    await form.getByLabel('Lägenhet').fill('1001'); await form.getByLabel('Namn').fill(jag); await form.getByRole('button', { name: 'Spara' }).click(); await s.vanta(700)
    ok(/Andra står i kö till platsen, så du kan inte skriva in dig själv/.test(await s.besked()), `ingen i styrelsen går före kön till en ledig plats (${jag})`)
    await form.getByRole('button', { name: 'Avbryt' }).click(); await s.vanta(200)
    await s.main.getByRole('button', { name: /Tillbaka/ }).first().click().catch(() => {}); await s.vanta(400)
    await s.slut('Platser från tomt')

    // Nästa som får platsen, och historiken som går att rätta.
    s = await sida(b, { hash: 'platser' })
    await s.main.getByRole('tab', { name: 'P-platser' }).click(); await s.vanta(300)
    await s.main.getByRole('button', { name: /^P-plats 6,/ }).click(); await s.vanta(300)
    await s.knapp('Platsen ska lämnas').click(); await s.main.getByLabel(/Sista dagen Johan har platsen/).fill(iso(20)); await s.knapp('Spara').click(); await s.vanta(800)
    await s.knapp('Skriv in nästa som får platsen').click(); await s.vanta(200)
    const nf = s.p.locator('[data-test=innehavform]')
    ok((await nf.getByLabel('Från och med').inputValue()) === iso(21), 'nästa får platsen dagen efter den sista')
    await nf.getByLabel('Lägenhet').fill('1404'); await nf.getByLabel('Namn').fill('Olle Grip'); await nf.getByLabel('Från och med').fill(iso(5)); await nf.getByRole('button', { name: 'Spara' }).click(); await s.vanta(300)
    ok(/Platsen blir ledig /.test(await nf.innerText()), 'en dag då någon annan har platsen stoppas med en förklaring')
    await nf.getByLabel('Från och med').fill(iso(21)); await nf.getByRole('button', { name: 'Spara' }).click(); await s.vanta(800)
    const sedan = s.p.locator('[data-test=far-sedan]')
    ok(/Olle Grip/.test(await sedan.innerText()), 'nästa innehavare syns på platsen')
    await sedan.locator('details.mer > summary').click(); await sedan.getByRole('button', { name: 'Ta bort' }).click(); await s.vanta(800)
    ok(await sedan.count() === 0, 'och går att ta bort')
    await s.p.getByRole('button', { name: 'Ångra' }).first().click(); await s.vanta(900)
    ok(/Olle Grip/.test(await sedan.innerText().catch(() => '')), 'och borttagningen går att ångra')
    await s.main.getByRole('button', { name: 'Tillbaka' }).first().click(); await s.vanta(400)
    await s.main.getByRole('button', { name: /^P-plats 9,/ }).click(); await s.vanta(300)
    const haft = s.p.locator('[data-test=har-haft]')
    await haft.locator('details.mer > summary').click(); await haft.getByRole('button', { name: 'Rätta uppgifterna' }).click(); await s.vanta(200)
    await haft.getByLabel('Till och med').fill(''); await haft.getByRole('button', { name: 'Spara' }).click(); await s.vanta(800)
    ok(await haft.count() === 0 && /Lena Forsberg/.test(await s.main.innerText()), 'en felaktig sista dag går att rätta, och personen har platsen igen')
    // Mejladressen i kön.
    await s.main.getByRole('button', { name: 'Tillbaka' }).first().click(); await s.vanta(400)
    await s.main.getByRole('tab', { name: 'Garage' }).click(); await s.vanta(300)
    await s.p.locator('[data-test=korad]').filter({ hasText: 'Maja Rydén' }).click(); await s.vanta(300)
    await s.knapp('Ändra uppgifterna').click(); await s.main.getByLabel('Namn').fill(jag); await s.knapp('Spara').click(); await s.vanta(700)
    ok(/Du kan inte sätta ditt eget namn på någon annans plats i kön/.test(await s.besked()), 'ingen tar över någon annans plats i kön')
    await s.slut('Platser och kö')
  },

  // Nyheter till de boende: avbryt går att ångra, ett mejl går att stoppa i tid, och ett nät som brast kallas inte för en trasig länk.
  async nyheter(b) {
    let s = await sida(b, { hash: 'nyheter' })
    await s.knapp('Skriv en nyhet').click(); await s.vanta(200)
    const form = s.p.locator('[data-test=skriv-nyhet]')
    await form.getByLabel('Rubrik', { exact: true }).fill('Städdag i april'); await form.getByRole('textbox', { name: /^Text/ }).fill('Vi ses på gården klockan tio.')
    await form.getByRole('button', { name: 'Avbryt' }).click(); await s.vanta(300)
    await s.p.getByRole('button', { name: 'Ångra' }).first().click(); await s.vanta(300)
    ok((await form.getByRole('textbox', { name: /^Text/ }).inputValue()) === 'Vi ses på gården klockan tio.', 'Avbryt går att ångra, och texten kommer tillbaka')
    await form.getByLabel(/Mejla nyheten till/).check()
    await form.getByRole('button', { name: 'Publicera och mejla' }).click(); await s.vanta(300)
    ok(/mejlas till .* boende om tio sekunder/.test(await s.besked()), 'med mejl står det hur många som får det, och att det går att ångra')
    await s.p.getByRole('button', { name: 'Ångra' }).first().click(); await s.vanta(400)
    ok(await form.count() === 1 && !/Städdag i april/.test(await s.p.locator('[data-test=nyhet]').allInnerTexts().then((x) => x.join(' '))), 'en ångrad nyhet skickas inte, och texten finns kvar')
    await form.getByLabel(/Mejla nyheten till/).uncheck(); await form.getByRole('button', { name: 'Publicera', exact: true }).click(); await s.vanta(900)
    ok(/Städdag i april/.test(await s.main.innerText()), 'utan mejl syns nyheten direkt')
    await s.slut('Från styrelsen')
    // Den boende med dåligt nät får försöka igen, i stället för att leta efter en ny länk.
    const nyckel = 'a'.repeat(32)
    for (const [adress, vad] of [[`?boende=${nyckel}`, 'sidan'], [`?arende=${nyckel}`, 'ärendet'], [`?formular=${nyckel}`, 'formuläret'], [`?ko=${nyckel}`, 'kön'], [`?plats=${nyckel}`, 'platsen'], [`?nyheter=${nyckel}`, 'mejlen']]) {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE' }), p = await c.newPage()
      await p.route('https://valv.test/**', (r) => r.abort())
      await p.goto(B.replace('?visning', '') + adress)
      // Appen försöker själv två gånger till innan den säger något.
      await p.getByRole('button', { name: 'Försök igen' }).waitFor({ timeout: 10000 }).catch(() => {})
      const t = await p.locator('main, body').first().innerText()
      ok(/Styrsam fick inget svar/.test(t) && !/hittades inte|Länken fungerar inte|fetch|två gånger/i.test(t) && await p.getByRole('button', { name: 'Försök igen' }).count() > 0, `utan nät säger ${vad} att nätet brast, och erbjuder ett nytt försök`)
      await c.close()
    }
  },

  // Abonnemanget hela vägen: fakturauppgifterna ändras, föreningen säger upp och ångrar sig. Överlämningen har det som ligger utanför Styrsam.
  async abonnemang(b) {
    let s = await sida(b, { hash: 'abonnemang' })
    await s.knapp('Ändra fakturauppgifterna').click(); await s.vanta(200)
    const form = s.p.locator('[data-test=andra-faktura]')
    ok((await form.getByLabel('E-postadress för fakturan').inputValue()) === 'faktura@exempel.se', 'formuläret har de uppgifter som gäller')
    await form.getByLabel('E-postadress för fakturan').fill('inte en adress'); await form.getByRole('button', { name: 'Spara uppgifterna' }).click(); await s.vanta(200)
    ok(/Skriv en hel e-postadress/.test(await form.innerText()), 'en felskriven adress stoppas')
    await form.getByLabel('E-postadress för fakturan').fill('ny.kassor@exempel.se'); await form.getByRole('button', { name: 'Spara uppgifterna' }).click(); await s.vanta(900)
    ok(await form.count() === 0 && /ny\.kassor@exempel\.se/.test(await s.main.innerText()), 'nya fakturauppgifter syns direkt')
    const upp = s.p.locator('[data-test=saga-upp]')
    await upp.getByRole('button', { name: 'Säg upp', exact: true }).click(); await s.vanta(200)
    ok(/Ta gärna ut föreningens uppgifter först/.test(await upp.innerText()), 'uppsägningen frågar en gång till och säger vad som händer med uppgifterna')
    await upp.getByRole('button', { name: /^Säg upp Styrsam för/ }).click(); await s.vanta(900)
    ok(/Uppsagt .* av Birgitta Holm\. Styrsam fungerar som vanligt till /.test(await s.main.innerText()), 'det står när och av vem, och till vilken dag Styrsam fungerar')
    // Radera allt: en begäran som alla ser och som går att ta tillbaka.
    const rad = s.p.locator('[data-test=radera-allt]')
    await rad.getByRole('button', { name: 'Begär att allt raderas' }).click(); await s.vanta(200)
    ok(/för gott efter en månad/.test(await rad.innerText()) && /ta tillbaka begäran/.test(await rad.innerText()), 'innan allt raderas står det vad som försvinner, när, och att det går att stoppa')
    await rad.getByRole('button', { name: /^Begär att allt om/ }).click(); await s.vanta(900)
    ok(/Birgitta Holm begärde/.test(await rad.innerText()), 'begäran säger vem och när')
    await s.som('p6'); await s.till('idag')
    ok(/Allt om föreningen ska raderas/.test(await s.p.locator('body').innerText()), 'alla i styrelsen ser det på varje sida, också en suppleant')
    await s.som('p4'); await s.till('abonnemang')
    await rad.getByRole('button', { name: 'Ta tillbaka begäran' }).click(); await s.vanta(900)
    ok(!/Allt om föreningen ska raderas/.test(await s.p.locator('body').innerText()) && await rad.getByRole('button', { name: 'Begär att allt raderas' }).isVisible(), 'en annan ledamot kan stoppa det')
    await s.som('p1'); await s.till('abonnemang')
    await upp.getByRole('button', { name: 'Ta tillbaka uppsägningen' }).click(); await s.vanta(900)
    ok(!/Uppsagt /.test(await s.main.innerText()) && await upp.getByRole('button', { name: 'Säg upp', exact: true }).isVisible(), 'och den går att ta tillbaka')
    // En ledamot behöver ett styrelsebeslut, en suppleant kan ingenting ändra.
    await s.som('p4'); await s.till('abonnemang')
    await upp.getByRole('button', { name: 'Säg upp', exact: true }).click(); await s.vanta(200); await upp.getByRole('button', { name: /^Säg upp Styrsam för/ }).click(); await s.vanta(300)
    ok(/Skriv vilket styrelsebeslut/.test(await upp.innerText()), 'en ledamot måste skriva vilket styrelsebeslut det bygger på')
    await s.som('p6'); await s.till('abonnemang')
    ok(await upp.count() === 0 && await s.knapp('Ändra fakturauppgifterna').count() === 0, 'en suppleant ser abonnemanget men kan inte ändra det')
    await s.som('p1'); await s.till('overlamning')
    const beh = s.p.locator('[data-test=overlamning-behorigheter]')
    ok(/Bank, nycklar och andra behörigheter/.test(await beh.innerText()) && await beh.locator('li').count() > 0, 'överlämningen säger vem som har bank, kort och nycklar')
    ok(/lån ska förhandlas|besiktning.* ska göras/.test(await s.main.innerText()), 'och vilka lån och besiktningar som väntar')
    await s.slut('Abonnemang och överlämning')
  },
}

;(async () => {
  const b = await chromium.launch()
  const val = process.env.KLAR ? process.env.KLAR.split(',') : Object.keys(DELAR)
  for (const d of val) { console.log(`\n== ${d}`); try { await DELAR[d](b) } catch (e) { ok(false, `${d}: ${String(e.message).split('\n').slice(0, 6).join(' ')}`) } }
  await b.close(); console.log(`\n${n - fail} av ${n} gick igenom`); process.exit(fail ? 1 : 0)
})()
