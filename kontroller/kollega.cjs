// Nå en kollega: numren på sidan Styrelsen, det egna numret och Påminn där något väntar på någon annan.
const { chromium } = require('playwright')
const B = 'http://localhost:4180/?visning'
let fail = 0, n = 0
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
const enBredd = async (b, bredd, hojd, pek) => {
  const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, hasTouch: pek, isMobile: pek, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  const fel = []
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) }); p.on('pageerror', (e) => fel.push('PAGE ' + e.message))
  const vanta = (ms = 500) => p.waitForTimeout(ms), t = (s) => `${s} (${bredd})`
  const till = async (sida) => { await p.evaluate((s) => { location.hash = s }, sida); await vanta(900) }
  const ren = (s) => s.replace(/[\u00a0\u202f]/g, ' ')
  const som = async (id, sida) => { await p.getByLabel('Du ser appen som').selectOption(id); await vanta(800); if (sida) await till(sida) }
  const ruta = p.locator('[data-test=paminn]'), main = p.locator('main')
  const lank = async (namn) => decodeURIComponent((await ruta.getByRole('link', { name: namn }).getAttribute('href').catch(() => '')) ?? '')
  const oppna = async (namn, plats = main) => { await plats.getByRole('button', { name: namn }).first().click(); await ruta.locator('[data-test=paminn-text]').waitFor(); return ren(await ruta.locator('[data-test=paminn-text]').inputValue()) }
  const stang = async () => { await ruta.getByRole('button', { name: 'Stäng' }).click(); await vanta(150) }
  try {
    // Styrelsen
    await p.goto(B + '#styrelsen'); await main.locator('h1').waitFor({ timeout: 25000 }); await vanta(900)
    const rad = (namn) => main.locator('.ark > li').filter({ hasText: namn }).first()
    ok(await rad('Johan Nilsson').getByRole('link', { name: /Ring Johan Nilsson/ }).getAttribute('href') === 'tel:0701740638', t('Johans nummer går att ringa från Styrelsen'))
    ok(await rad('Johan Nilsson').getByRole('link', { name: /Mejla Johan/ }).getAttribute('href') === 'mailto:johan.nilsson@exempel.se', t('och hans e-post att mejla'))
    const alla = await p.locator('[data-test=mejla-alla]').getAttribute('href')
    ok(/johan\.nilsson.*maria\.lund/.test(alla) && !/gunnar|birgitta/.test(alla), t('Mejla hela styrelsen går till de andra, inte till revisorn eller en själv'))
    await rad('Birgitta Holm').getByRole('button', { name: 'Ändra ditt nummer' }).click(); const mitt = p.locator('[data-test=mitt-nummer]'); await mitt.waitFor()
    await mitt.locator('input').fill('ring mig'); await mitt.getByRole('button', { name: 'Spara numret' }).click(); await vanta(200)
    ok(/med siffror/.test(await mitt.locator('[role=alert]').innerText()), t('ett nummer utan siffror sparas inte'))
    await mitt.locator('input').fill('070-174 06 99'); await mitt.getByRole('button', { name: 'Spara numret' }).click(); await vanta(700)
    ok(/070-174 06 99/.test(ren(await rad('Birgitta Holm').innerText())), t('det egna numret går att ändra'))
    await rad('Birgitta Holm').getByRole('button', { name: 'Ändra ditt nummer' }).click(); await mitt.getByRole('button', { name: 'Ta bort numret' }).click(); await vanta(700)
    ok(/De andra ser inget telefonnummer till dig/.test(await rad('Birgitta Holm').innerText()), t('och att ta bort'))

    // Fakturor, som den som har lagt in dem
    await som('p3', 'ekonomi')
    let s = await oppna(/^Påminn om attesten/)
    const vem = await ruta.locator('[data-test=paminn-vem]').innerText()
    ok(/Alla fyra/.test(vem) && /Johan Nilsson/.test(vem) && !/Anna|Per Åström|Maria|Gunnar/.test(vem), t('bara de som får attestera fakturan går att påminna'))
    ok(/^Hej\n/.test(s) && /väntar på att en av er attesterar den/.test(s) && /\nAnna$/.test(s), t('till alla på en gång'))
    ok(!(await ruta.getByRole('link', { name: 'Sms' }).count()), t('ett sms går till en person i taget'))
    await ruta.getByLabel('Johan Nilsson').check(); await vanta(200)
    const falt = ruta.locator('[data-test=paminn-text]'); s = ren(await falt.inputValue())
    ok(/^Hej Johan\n/.test(s) && /Fakturan från .+ på [\d ]+ kr väntar på din attest\. Den förf/.test(s), t('texten säger vilken faktura, hur mycket och när'))
    ok(!/http|www\.|!/.test(s), t('texten har ingen länk'))
    ok((await ruta.getByRole('link', { name: 'Sms' }).count() === 1) === pek, t(pek ? 'telefonen har Sms' : 'en dator utan sms visar inte Sms'))
    await falt.fill(s + '\nRing om du undrar.'); await vanta(150)
    if (pek) ok(/^sms:0701740638\?&body=Hej Johan/.test(await lank('Sms')) && /Ring om du undrar\.$/.test(await lank('Sms')), t('sms:et har rätt nummer och det man själv skrev till'))
    ok(/^mailto:johan\.nilsson@exempel\.se\?subject=Faktura från/.test(await lank('Mejla')) && /Ring om du undrar\.$/.test(await lank('Mejla')) && await lank(/^Ring/) === 'tel:0701740638', t('mejlet och samtalet går till rätt person'))
    await ruta.getByRole('button', { name: 'Kopiera' }).click(); await vanta(300)
    ok(/^Hej Johan/.test(await p.evaluate(() => navigator.clipboard.readText())), t('texten kopieras'))
    ok(await ruta.evaluate((e) => [...e.querySelectorAll('a,button,label')].every((x) => x.getBoundingClientRect().height >= 44)) && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), t('allt går att träffa och inget sticker ut'))
    await stang(); ok(/^Påminn om attesten/.test(await p.evaluate(() => document.activeElement?.textContent ?? '')), t('fokus går tillbaka till knappen'))

    // Ett bankgiro som väntar på en andra ledamot
    await till('leverantorer')
    s = await oppna(/^Påminn om bankgirot/); ok(/Björkens/.test(s) && !/Anna Ek|Per Åström/.test(await ruta.innerText()), t('bankgirot som väntar på en till')); await stang()

    // Som ordföranden: frågan, kallelsen, beslutet, uppgiften, jävet och rutinen
    await som('p1', 'forslag')
    s = await oppna('Påminn dem som inte har svarat'); ok(/Lumen Elinstallation/.test(s) && /Svara senast \d+ [a-z]+\./.test(s), t('frågan mellan mötena')); await stang()
    await till('beslut'); s = await oppna(/^Påminn Johan/); ok(/^Hej Johan/.test(s) && /Hur går det\?/.test(s), t('beslutet som någon annan ansvarar för')); await stang()
    await till('aret'); s = await oppna(/^Påminn Anna/); ok(/Du står som ansvarig för ”Budget/.test(s), t('årets uppgift')); await stang()
    await till('jav'); s = await oppna('Påminn dem som är kvar'); ok(/jävsdeklarationer för 20\d\d/.test(s), t('jävsdeklarationen')); await stang()
    await till('rutin'); s = await oppna('Påminn dem som inte har läst'); ok(/rutin mot bedrägerier/.test(s), t('rutinen')); await stang()
    await till('moten')
    ok(await main.getByRole('button', { name: /^Påminn/ }).count() === 0, t('innan kallelsen är skickad finns inget att påminna om'))
    await main.getByRole('button', { name: 'Skicka kallelsen' }).first().click(); await vanta(300); await main.getByRole('button', { name: 'Kallelsen är skickad' }).click(); await vanta(900)
    s = await oppna('Påminn dem som inte har svarat'); ok(/klockan \d\d\.\d\d har vi styrelsemöte/.test(s), t('kallelsen, när den är skickad')); await stang()

    // Om något händer: numren syns, men varken på pappret eller i det som sparas på enheten
    await till('handelse')
    const h = p.locator('[data-test=handelse-styrelsen]')
    ok(/Johan Nilsson/.test(await h.innerText()) && !/Gunnar|Per Åström/.test(await h.innerText()) && await h.evaluate((e) => e.classList.contains('utskrift-dold')), t('styrelsens nummer står under Om något händer, men inte på pappret'))
    ok(!(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes('070-174 06 38'), t('och sparas inte på enheten'))

    // Sök hittar kollegan, och numret går att ringa därifrån
    await till('sok'); await p.locator('[data-test=sok-falt]').fill('johan nil'); await vanta(700)
    const person = p.locator('[data-test=sok-grupp]').first()
    ok(/^Styrelsen/.test(await person.innerText()) && await person.getByRole('link', { name: /Ring Johan Nilsson/ }).getAttribute('href') === 'tel:0701740638', t('Sök hittar kollegan med numret'))
    await p.locator('[data-test=sok-falt]').fill('0701740638'); await vanta(400)
    ok(/Johan Nilsson/.test(await main.innerText()), t('och den som söker på numret får veta vem det är'))
    await person.getByRole('button', { name: /Johan Nilsson/ }).click(); await vanta(900)
    ok(await main.locator('h1').innerText() === 'Styrelsen', t('träffen leder till Styrelsen'))

    // Den som är ny lägger in sitt nummer
    await som('p6', 'ny')
    const steg = p.locator('[data-test=ny-steg]').filter({ hasText: 'Lägg in ditt telefonnummer' })
    ok(await steg.count() === 1 && !/Klart/.test(await steg.innerText()), t('den som är ny får veta att numret saknas'))
    await steg.getByRole('button').click(); await vanta(800); await rad('Per Åström').getByRole('button', { name: 'Lägg in ditt telefonnummer' }).click()
    await mitt.locator('input').fill('070-174 06 77'); await mitt.getByRole('button', { name: 'Spara numret' }).click(); await vanta(700); await till('ny')
    ok(/Klart/.test(await steg.innerText()), t('och steget är klart när det är inlagt'))

    // Revisorn ser hur styrelsen nås, men driver inte på dess arbete. Boende ser inga nummer.
    await som('p8', 'styrelsen'); ok(await main.getByRole('link', { name: /Ring Johan Nilsson/ }).count() === 1, t('revisorn når styrelsen'))
    await till('ekonomi'); ok(await main.getByRole('button', { name: /^Påminn/ }).count() === 0, t('revisorn påminner ingen'))
    for (const id of ['medlem', 'folj', 'boende', 'ko']) { await som(id); ok(!/070-174 06 (18|23|38|41|77)/.test(ren(await p.locator('body').innerText())), t(`inga privata nummer för ${id}`)) }
  } catch (e) { ok(false, t('avbröts: ' + e.message.split('\n')[0])) }
  ok(fel.length === 0, t('inga konsolfel' + (fel.length ? ': ' + fel.slice(0, 2).join(' | ') : '')))
  await ctx.close()
}
;(async () => {
  const b = await chromium.launch()
  await Promise.all([enBredd(b, 390, 844, true), enBredd(b, 1440, 900, false)])
  await b.close()
  console.log(`\n${n - fail} av ${n} godkända`); process.exit(fail ? 1 : 0)
})()
