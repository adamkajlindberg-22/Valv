// Ansökningar: den boende ansöker, styrelsen frågar, beslutar och lämnar beskedet, och medlemmen läser det på sin sida.
const { chromium } = require('playwright')
const B = 'http://localhost:4180/?visning'
let fail = 0, n = 0
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
const dagen = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) }
const enBredd = async (b, bredd, hojd) => {
  const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' })
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  const fel = []
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) }); p.on('pageerror', (e) => fel.push('PAGE ' + e.message))
  const vanta = (ms = 500) => p.waitForTimeout(ms), t = (s) => `${s} (${bredd})`
  const som = async (id) => { await p.getByLabel('Du ser appen som').selectOption(id); await vanta(900) }
  const till = async (sida) => { await p.evaluate((s) => { location.hash = s }, sida); await vanta(900) }
  const text = async (s = 'main') => (await p.locator(s).first().innerText()).replace(/[\u00a0\u202f]/g, ' ')
  const knapp = (namn) => p.locator('main').getByRole('button', { name: namn, exact: typeof namn === 'string' })
  const rad = (nr, ord) => p.locator('[data-test=ansokan]', { hasText: nr }).filter({ hasText: ord })
  const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
  const tillbaka = async () => { await p.getByRole('button', { name: /Tillbaka/ }).first().click(); await vanta() }
  try {
    // Idag säger att ansökan väntar, och knappen öppnar just den.
    await p.goto(B + '#idag'); await p.locator('main h1').waitFor({ timeout: 25000 }); await vanta(900)
    const fler = p.getByRole('button', { name: /till kan vänta/ }); if (await fler.count()) { await fler.click(); await vanta(300) }
    ok((await text()).includes('Andrahand, lägenhet 1203: ansökan väntar på er'), t('Idag säger att en ansökan väntar'))
    ok(!(await text()).includes('Karin Andersson väntar på svar'), t('ansökan räknas inte också som ett ärende'))
    await knapp('Öppna ansökan').first().click(); await vanta(900)
    ok(/#ansokningar$/.test(p.url()) && (await text('main h1')).includes('1203'), t('knappen öppnar ansökan'))

    // Innan beslutet: det som ska kollas, tidigare uthyrning och frågor till medlemmen.
    ok(/uthyrd förut: 6 månader/.test(await text('[data-test=forr]')), t('tidigare uthyrning syns'))
    const rutor = p.locator('[data-test=kolla] input[type=checkbox]')
    ok(await rutor.count() === 5, t('fem saker att kolla'))
    await rutor.nth(0).check(); await rutor.nth(1).check(); await vanta(300)
    ok((await text('[data-test=kolla]')).includes('3 saker kvar'), t('räknar det som är kvar'))
    await knapp('Be om mer uppgifter').click(); await vanta(300)
    const fraga = await p.getByLabel('Meddelande').inputValue()
    ok(/Hej Karin/.test(fraga) && (fraga.match(/^– /gm) ?? []).length <= 3 && !/varför/i.test(fraga), t('frågorna gäller bara det som inte är avbockat'))
    await knapp('Avbryt').click()

    // Beslutet: avgiften prövas mot taket, och beskedet lämnas på medlemmens sida.
    await knapp('Bevilja').click(); await vanta(300)
    ok(/Högst [\d ]+ kr/.test(await text('[data-test=hogsta]')), t('högsta avgiften räknas ut'))
    await p.getByLabel('Avgift för hela tiden, om stadgarna tillåter det').fill('90000'); await vanta(200)
    ok(/Avgiften är högre än/.test(await text('[data-test=ja-form]')), t('säger till när avgiften är för hög'))
    await knapp(/^Fyll i /).click(); await vanta(200)
    ok(!/Avgiften är högre än/.test(await text('[data-test=ja-form]')), t('fyller i högsta avgiften'))
    await knapp('Skriv in beslutet').click(); await vanta(900)
    ok(await p.locator('[data-test=besked]').count() === 1 && await knapp('Bevilja').count() === 0, t('efter beslutet är beskedet kvar'))
    const besked = await p.locator('[data-test=besked] textarea').inputValue()
    ok(/Karin/.test(besked) && /Brf Linden/.test(besked) && /1 februari|\d+ \w+ 20\d\d/.test(besked) && /kr/.test(besked), t('beskedet är ifyllt med namn, tid och avgift'))
    ok(await p.evaluate(() => document.activeElement?.id === 'an-besked'), t('beskedet får fokus'))
    ok(!(await bredare()), t('beskedet sticker inte ut åt sidan'))
    await knapp('Lämna beskedet').click(); await vanta(900)
    ok(/Beskedet lämnades/.test(await text('[data-test=avgjord]')) && await knapp('Beslutet blev fel inskrivet').count() === 0, t('beskedet är lämnat och beslutet är låst'))
    await tillbaka()
    ok(await p.locator('[data-test=uthyrda] [data-test=ansokan]', { hasText: '1203' }).count() === 1, t('lägenheten ligger under Uthyrda'))
    ok(!(await bredare()), t('listan sticker inte ut åt sidan'))

    // En ombyggnad blir klar.
    await rad('1302', 'Ombyggnad').click(); await vanta()
    await knapp('Arbetet är klart').click(); await vanta(300); await knapp('Spara').click(); await vanta(900)
    ok(/Arbetet blev klart/.test(await text('[data-test=avgjord]')), t('ombyggnaden är klar'))
    await tillbaka(); ok(await p.locator('[data-test=byggs]').count() === 0, t('Byggs om är tomt och visas inte'))

    // En ny medlem läggs in av styrelsen, får nej, och beslutet går att rätta innan beskedet är lämnat.
    await knapp('Lägg in en ansökan').click(); await vanta()
    await knapp(/^(Spara|Lägg in)/).last().click(); await vanta(300)
    ok(/Skriv lägenhetens nummer/.test(await text('[data-test=ansokan-form]')), t('formuläret säger vad som fattas'))
    await p.locator('[data-test=ansokan-form] input[name=slag]').nth(2).check(); await p.getByLabel('Lägenhet', { exact: true }).fill('1102'); await p.getByLabel('Den som köper').fill('Oskar Lind')
    await knapp(/^(Spara|Lägg in)/).last().click(); await vanta(900)
    ok((await text('main h1')).includes('1102') && /medlem/i.test(await text('main h1')), t('den nya medlemmen är inlagd'))
    await knapp('Säg nej').click(); await vanta(300); await knapp('Skriv in beslutet').click(); await vanta(300)
    ok(/Skriv varför styrelsen säger nej/.test(await text('[data-test=nej-form]')), t('ett nej kräver ett skäl'))
    await p.getByLabel('Varför säger styrelsen nej?').fill('Köparen har inte visat att avgiften kan betalas.'); await knapp('Skriv in beslutet').click(); await vanta(900)
    ok(/har inte visat/.test(await p.locator('[data-test=besked] textarea').inputValue()), t('skälet står i beskedet'))
    await p.locator('[data-test=avgjord] summary', { hasText: 'Mer' }).click(); await knapp('Beslutet blev fel inskrivet').click(); await vanta(900)
    ok(await knapp('Bevilja').count() === 1, t('beslutet går att öppna igen'))

    // Den boende ansöker. Raderna om fel försvinner när uppgiften stämmer.
    await som('medlem')
    ok((await text()).includes('Jag vill hyra ut i andra hand') && (await text()).includes('Jag vill bygga om'), t('formuläret har de två ansökningarna'))
    await p.getByText('Jag vill bygga om').click(); await knapp('Skicka ansökan').click(); await vanta(300)
    ok(await p.locator('#fel-text').count() === 1 && await p.locator('#fel-fran').count() === 1, t('ombyggnaden kräver beskrivning och start'))
    await p.fill('#lgh', '1501'); await p.fill('#namn', 'Elsa Forsberg'); await p.fill('#text', 'Riva väggen mellan kök och vardagsrum.'); await p.fill('#fran', dagen(40)); await vanta(200)
    ok(await p.locator('[id^=fel-]').count() === 0, t('felraderna försvinner när uppgifterna stämmer'))
    await p.fill('#till', dagen(10)); await knapp('Skicka ansökan').click(); await vanta(300)
    ok(await p.locator('#fel-till').count() === 1, t('slutet kan inte ligga före början'))
    await p.fill('#till', dagen(80)); await p.locator('fieldset input[type=checkbox]').first().check(); await p.fill('#kontakt', 'elsa.forsberg@exempel.se')
    ok(!(await bredare()), t('formuläret sticker inte ut åt sidan'))
    await knapp('Skicka ansökan').click(); await vanta(900)
    ok(/Vänta med att börja bygga/.test(await text()), t('kvittot säger att styrelsen prövar'))
    await p.getByText('Öppna ditt ärende').click(); await vanta(900)
    ok(/Styrelsen prövar din ansökan/.test(await text('[data-test=ansokningslage]')), t('medlemmens sida visar att ansökan prövas'))

    // Styrelsen ser den i Ärenden och frågar, medlemmen svarar, och beskedet kommer fram.
    await som('p1'); await till('arenden')
    const arende = p.locator('main li', { hasText: '1501' }).first()
    ok(/Prövas som ansökan/.test(await arende.innerText()) && await arende.getByRole('button', { name: /klart/i }).count() === 0, t('ärendet prövas som ansökan och kan inte bara markeras klart'))
    await arende.getByRole('button', { name: 'Öppna ansökan' }).click(); await vanta(900)
    ok((await text('main h1')).includes('1501') && await p.locator('[data-test=kolla] input').count() >= 3, t('ansökan öppnas från ärendet'))
    await knapp('Be om mer uppgifter').click(); await vanta(300); await knapp('Skicka till medlemmens sida').click(); await vanta(900)
    await som('folj')
    ok(/Väntar på ditt svar/.test(await text('[data-test=ansokningslage]')), t('medlemmen ser att styrelsen behöver veta mer'))
    await p.locator('main textarea').first().fill('Firman heter Exempel Bygg AB och är försäkrad.'); await knapp('Skicka').click(); await vanta(900)
    await som('p1'); await till('ansokningar')
    ok(/Medlemmen har svarat/.test(await rad('1501', 'Ombyggnad').innerText()), t('listan säger att medlemmen har svarat'))
    await rad('1501', 'Ombyggnad').click(); await vanta(); await knapp('Bevilja').click(); await vanta(300); await knapp('Skriv in beslutet').click(); await vanta(900); await knapp('Lämna beskedet').click(); await vanta(900)
    await som('folj')
    ok(/Styrelsen har sagt ja/.test(await text('[data-test=ansokningslage]')) && /Villkor|villkor/.test(await text()), t('medlemmen läser beskedet på sin sida'))
    ok(!(await bredare()), t('medlemmens sida sticker inte ut åt sidan'))
    ok(!/Margareta/.test(await text('body')), t('visningsläget säger att det är den egna ansökan'))
    // Ombyggnadens ärende är öppet tills arbetet är klart. Medlemmen skriver, styrelsen markerar, och då avslutas det.
    await p.locator('main textarea').first().fill('Nu är badrummet klart. Intygen ligger i er brevlåda.'); await knapp('Skicka').click(); await vanta(900)
    await som('p1'); await till('ansokningar')
    ok(/Medlemmen har skrivit i ärendet/.test(await rad('1501', 'Ombyggnad').innerText()), t('listan säger att medlemmen har skrivit under bygget'))
    await rad('1501', 'Ombyggnad').click(); await vanta(); ok(await knapp('Till ärendet').count() === 1, t('ärendet går att öppna från ansökan'))

    // De boendes sida har genvägar till ansökan, och överlämningen säger vilka lägenheter som har tillstånd.
    await som('boende'); await p.locator('[data-test=boende-ansok]').getByText('Bygga om i lägenheten').click(); await vanta(900)
    ok(await p.locator('input[name=typ][value=ombyggnad], input[type=radio]:checked').first().isChecked() && /Skicka ansökan/.test(await text()), t('genvägen väljer ombyggnad i formuläret'))
    await som('p1'); await till('overlamning')
    ok(/1104/.test(await text('[data-test=overlamning-tillstand]')) && /1501/.test(await text('[data-test=overlamning-tillstand]')), t('överlämningen visar lägenheterna med tillstånd'))
    await till('ansokningar'); await rad('1501', 'Ombyggnad').click(); await vanta(); await knapp('Arbetet är klart').click(); await vanta(300)
    ok(/Medlemmens ärende avslutas samtidigt/.test(await text('[data-test=folj]')), t('styrelsen ser att ärendet avslutas samtidigt'))
    await knapp('Spara').click(); await vanta(1200); await som('folj')
    ok(/Ärendet är avslutat/.test(await text()), t('ärendet avslutas när arbetet är klart')); await som('p1')
    await till('styrelsear'); ok(/ansökningar från medlemmarna är prövade/.test(await text()), t('Styrelsens år räknar ansökningarna'))

    // Den egna ansökan beslutas av någon annan, och den som inte är ordinarie skriver inte in beslut.
    await som('p1'); await till('ansokningar'); await knapp('Lägg in en ansökan').click(); await vanta()
    await p.getByLabel('Lägenhet', { exact: true }).fill('1201'); await p.getByLabel('Medlemmen som söker').fill('Birgitta Holm'); await knapp(/^(Spara|Lägg in)/).last().click(); await vanta(900)
    ok(/Ansökan är din egen/.test(await text('[data-test=beslutet]')) && await knapp('Bevilja').count() === 0, t('den egna ansökan beslutas av någon annan'))

    // Sök, Kommande och underlaget hittar ansökningarna.
    await till('sok'); await p.locator('[data-test=sok-falt]').fill('1104'); await vanta(700)
    const grupp = p.locator('[data-test=sok-grupp]', { hasText: 'Ansökningar' }); ok(await grupp.count() === 1, t('Sök hittar ansökan'))
    await grupp.locator('button').first().click(); await vanta(900); ok((await text('main h1')).includes('1104'), t('träffen öppnar ansökan'))
    await till('underlag'); ok(await p.locator('[data-test=underlag-ansokan]').count() >= 1, t('ansökan står i underlaget till mötet'))
    await till('kommande'); ok(/1104/.test(await text()), t('Kommande visar när uthyrningen slutar'))
  } catch (e) { ok(false, t('stannade: ' + e.message.split('\n').slice(0, 3).join(' '))); await p.screenshot({ path: `${process.env.KONTROLL_UT || '/tmp'}/ansokningar-${bredd}.png`, fullPage: true }).catch(() => {}) }
  ok(!fel.length, t('inga fel i webbläsaren' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : '')))
  await ctx.close()
}
;(async () => { const b = await chromium.launch(); await Promise.all([[390, 844], [1280, 900]].map(([w, h]) => enBredd(b, w, h))); await b.close(); console.log(`${n - fail} av ${n}`); process.exit(fail ? 1 : 0) })()
