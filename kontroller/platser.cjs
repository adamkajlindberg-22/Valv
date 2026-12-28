// Platser och kö: den boende svarar på ett erbjudande och ställer sig i kö, styrelsen erbjuder, lämnar över och lägger in listan från Excel.
const { chromium } = require('playwright')
const B = 'http://localhost:4180/?visning'
let fail = 0, n = 0
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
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
  const flik = async (namn) => { await p.getByRole('tab', { name: namn }).click(); await vanta(300) }
  const plats = (namn) => p.locator('main').getByRole('button', { name: new RegExp(`^${namn},`) })
  const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
  const tillbaka = async () => { await p.getByRole('button', { name: /Tillbaka/ }).first().click(); await vanta() }
  try {
    // Den boende har fått ett erbjudande och svarar med sin egen länk.
    await p.goto(B + '#idag'); await p.locator('main h1').waitFor({ timeout: 25000 }); await vanta(900)
    await som('ko')
    ok(/Vill du ha garageplats G5\?/.test(await text('[data-test=erbjudande]')) && /650 kronor i månaden/.test(await text('[data-test=erbjudande]')), t('den boende ser platsen, avgiften och sista svarsdagen'))
    ok(!/Emma|Strand|Wester|Winter/.test(await text()), t('den boende ser inga andra namn'))
    await knapp('Ja, jag vill ha platsen').click(); await vanta(900)
    ok(/Du har tackat ja till garageplats G5/.test(await text('[data-test=tackat-ja]')), t('svaret syns för den boende'))
    ok(!(await bredare()), t('den boendes sida sticker inte ut åt sidan'))

    // Styrelsen ser svaret, både i Idag och på sidan.
    await som('p1'); await till('platser')
    ok(/Garageplats G5\. Mats Hedin har tackat ja/.test(await text('[data-test=platser-vantar]')), t('styrelsen ser att den boende har tackat ja'))
    ok(await p.locator('main .bas').count() === 14 && /14 p-platser, en ledig/.test(await text('[data-test=platsantal]')), t('alla p-platser är ritade och räknade'))
    ok(await plats('P-plats 9').count() === 1 && /ledig/i.test(await plats('P-plats 9').getAttribute('aria-label') ?? await plats('P-plats 9').innerText()), t('en ledig plats säger ledig också för skärmläsare'))

    // En ledig plats erbjuds den som står på tur. Ska någon gå före krävs ett skäl.
    await p.locator('[data-test=platser-vantar] li', { hasText: 'P-plats 9' }).getByRole('button').click(); await vanta()
    ok(/P-plats 9/.test(await text('main h1')) && /^1\. Karin Andersson/.test(await p.locator('[data-test=erbjud] select').first().evaluate((s) => s.selectedOptions[0].textContent)), t('den som står först är förvald'))
    await p.locator('[data-test=erbjud] select').first().selectOption({ index: 1 }); await vanta(200); await knapp('Erbjud Olle platsen').click(); await vanta(300)
    ok(await p.locator('[data-test=erbjud] [role=alert]').count() >= 1 && await p.locator('[data-test=erbjudandet]').count() === 0, t('någon annan än den första kräver ett skäl'))
    await p.locator('[data-test=erbjud] select').first().selectOption({ index: 0 }); await vanta(200); await knapp('Erbjud Karin platsen').click(); await vanta(900)
    const brev = await p.locator('[data-test=erbjudandet] textarea, [data-test=platsbrev] textarea').first().inputValue()
    ok(/Hej Karin/.test(brev) && /p-plats 9/.test(brev) && /\?plats=[0-9a-f]{64}/.test(brev), t('erbjudandet är skrivet med platsen och den boendes egen länk'))
    ok(!(await bredare()), t('erbjudandet sticker inte ut åt sidan'))
    // Den boende svarar nej på annat sätt än med länken, och nästa i kön står på tur.
    await knapp('Karin har tackat nej').click(); await vanta(300); await p.locator('[data-test=erbjudandet]').getByRole('button', { name: /^(Spara|Skriv in)/ }).click(); await vanta(900)
    ok(await p.locator('[data-test=erbjud]').count() === 1 && /Olle Grip/.test(await p.locator('[data-test=erbjud] select').first().evaluate((s) => s.selectedOptions[0].textContent)), t('efter ett nej står nästa på tur'))
    await tillbaka()

    // Platsen lämnas över när avtalet är skrivet.
    await p.locator('[data-test=platser-vantar] li', { hasText: 'G2' }).getByRole('button').click(); await vanta()
    await knapp('Ge Emma platsen').click(); await vanta(900)
    ok(/Emma Strand/.test(await text('[data-test=en-plats]')) && /Lägenhet 1103/.test(await text('[data-test=en-plats]')), t('Emma har platsen'))
    await tillbaka(); await flik('Garage')
    ok(!/Emma Strand/.test(await text('[data-test=platsko]')), t('den som har fått platsen är ute ur kön'))

    // Den som har en plats lämnar den. Då blir den ledig efter sista dagen.
    await flik('P-platser'); await plats('P-plats 7').click(); await vanta()
    await knapp('Platsen ska lämnas').click(); await vanta(200); await knapp('Spara').click(); await vanta(900)
    ok(/till och med/.test(await text('[data-test=en-plats]')), t('sista dagen syns på platsen'))
    await tillbaka()

    // Listan från Excel: raderna som inte går säger varför.
    await knapp('Lägg in fler platser').click(); await vanta(); await p.getByLabel('Klistra in från Excel').check()
    await p.getByLabel(/Raderna från Excel/).fill('Plats\tLägenhet\tNamn\tE-post\tFrån\tAvgift\n20\t1101\tKerstin Vall\tkerstin@exempel.se\t2021-04-01\t450\n21\t\t\t\t\t450\n3\t1204\tNils Ek\t\t\t'); await vanta(400)
    const forhand = await text('[data-test=forhand]')
    ok(/2 rader går att lägga in, 1 hoppas över/.test(forhand) || (/Platsen finns redan/.test(forhand) && /Kerstin Vall/.test(forhand)), t('förhandsvisningen skiljer på det som går och inte går'))
    await knapp('Lägg in 2 p-platser').click(); await vanta(900)
    ok(await p.locator('main .bas').count() === 16, t('de två platserna är inlagda'))

    // Styrelsen lägger in någon i kön med det datum som gäller.
    await knapp('Lägg till i kön').click(); await vanta(); await knapp(/^(Spara|Lägg till)/).last().click(); await vanta(300)
    ok(await p.locator('[data-test=ny-i-ko] [role=alert]').count() >= 1, t('formuläret säger vad som fattas'))
    await tillbaka()
    await p.locator('[data-test=korad]').nth(1).click(); await vanta()
    ok(/i kön till p-platser/.test(await text('main')), t('en rad i kön går att öppna')); await tillbaka()

    // Reglerna och momsen.
    await knapp('Ändra reglerna').click(); await vanta(); ok(await p.locator('[data-test=regelform]').count() === 1, t('reglerna går att ändra')); await tillbaka()
    const moms = await text('[data-test=platsmoms]'); ok(/1 april 2027/.test(moms) && /inte slutligt avgjord/.test(moms) && /inga skatteråd/.test(moms), t('momsen: dagen, att frågan är öppen och att det inte är ett råd'))
    await knapp('Gå igenom avtalen').click(); await vanta(300); ok(await p.locator('[data-test=momsavtal] select, [data-test=momsavtal] input, [data-test=momsavtal] button').count() > 0, t('avtalen går att gå igenom ett och ett'))
    ok(!(await bredare()), t('sidan sticker inte ut åt sidan'))

    // En boende ställer sig i kö från sidan med nyheterna.
    await som('boende'); await p.locator('[data-test=boende-ko]').getByText('P-platser').click(); await vanta(900)
    await knapp('Ställ mig i kön').click(); await vanta(300); ok(await p.locator('[id^=ko-fel-]').count() === 2, t('köformuläret säger vad som fattas'))
    await p.fill('#ko-lgh', '1301'); await p.fill('#ko-namn', 'Lisa Berg'); await p.fill('#ko-kontakt', 'lisa.berg@exempel.se'); await knapp('Ställ mig i kön').click(); await vanta(900)
    ok(/Du står som nummer \d+ i kön/.test(await text()) && /\?plats=[0-9a-f]{64}/.test((await text()).replace(/\s/g, '')), t('den boende får sitt nummer och sin egen länk'))
    await p.getByText('Se din köplats').click(); await vanta(900)
    ok(/Du står som nummer \d+/.test(await text('[data-test=min-koplats]')) && await p.locator('.kobild .du').count() === 1, t('den egna platsen i kön är ritad'))
    await knapp('Jag vill inte stå i kön längre').click(); await vanta(400); await knapp('Lämna kön').click(); await vanta(900)
    ok(await p.locator('[data-test=ute-ur-kon]').count() === 1, t('den boende kan lämna kön själv'))

    // Sidorna runt omkring vet vad som händer med platserna.
    await som('p1'); await till('sok'); await p.locator('[data-test=sok-falt]').fill('G3'); await vanta(700)
    const grupp = p.locator('[data-test=sok-grupp]', { hasText: 'Platser och kö' }); ok(await grupp.count() === 1, t('Sök hittar platsen'))
    await grupp.locator('button').first().click(); await vanta(900); ok(/G3/.test(await text('main h1')), t('träffen öppnar platsen'))
    await till('overlamning'); ok(/p-platser/.test(await text('[data-test=overlamning-platser]')), t('överlämningen räknar platserna och kön'))
    await till('underlag'); ok(await p.locator('[data-test=underlag-plats]').count() >= 1, t('platserna att fördela står i underlaget till mötet'))
    await till('kommande'); ok(/[Pp]-plats 7|G5/.test(await text()), t('Kommande visar när en plats blir ledig'))

    // Revisorn läser men ändrar inget.
    await som('p8'); await till('platser')
    ok(await knapp('Lägg in fler platser').count() === 0 && await knapp('Ändra reglerna').count() === 0, t('revisorn ser platserna men kan inte ändra'))
  } catch (e) { ok(false, t('stannade: ' + e.message.split('\n').slice(0, 3).join(' '))); await p.screenshot({ path: `${process.env.KONTROLL_UT || '/tmp'}/platser-${bredd}.png`, fullPage: true }).catch(() => {}) }
  ok(fel.length === 0, t('inga fel i konsolen ' + fel.slice(0, 3).join(' | ')))
  await ctx.close()
}
// En ny förening: sidan är en inbjudan att börja, och de boende ser ingen kö som inte finns.
const nyForening = async (b) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' })
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  try {
    await p.goto(B + '&ny#platser'); await p.locator('[data-test=platser-tomt]').waitFor({ timeout: 25000 })
    await p.getByRole('button', { name: 'Garage' }).click(); await p.waitForTimeout(400)
    await p.getByLabel('Bokstav framför').fill('G'); await p.getByLabel('Från nummer').fill('1'); await p.getByLabel('Till nummer').fill('8'); await p.waitForTimeout(200)
    await p.locator('main').getByRole('button', { name: /^Lägg in/ }).last().click(); await p.waitForTimeout(900)
    ok(await p.locator('main .bas').count() === 8, 'ny förening: åtta garageplatser på en gång')
    await p.getByLabel('Du ser appen som').selectOption('boende'); await p.waitForTimeout(900)
    ok(await p.locator('[data-test=boende-ko]').count() === 1, 'ny förening: kön syns för de boende när det finns platser')
  } catch (e) { ok(false, 'ny förening stannade: ' + e.message.split('\n').slice(0, 3).join(' ')); await p.screenshot({ path: `${process.env.KONTROLL_UT || '/tmp'}/platser-ny.png`, fullPage: true }).catch(() => {}) }
  await ctx.close()
}
;(async () => { const b = await chromium.launch(); await Promise.all([enBredd(b, 390, 844), enBredd(b, 1280, 900), nyForening(b)]); await b.close(); console.log(`${n - fail} av ${n}`); process.exit(fail ? 1 : 0) })()
