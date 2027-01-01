// Registreringen på hemsidan, mot en låtsad databas: fel i fälten, rätt skickat, fel från databasen, och att inget sticker ut.
const UT = require('./ut.cjs');
const { chromium } = require('playwright')
const B = 'http://127.0.0.1:4190/'
let ok = 0, fel = 0
const kolla = (v, t) => { if (v) { ok++; console.log('OK  ' + t) } else { fel++; console.log('FEL ' + t) } }
;(async () => {
  const b = await chromium.launch()
  for (const [namn, w, h] of [['mobil', 390, 844], ['dator', 1280, 900], ['smal', 320, 640]]) {
    const c = await b.newContext({ viewport: { width: w, height: h } })
    const p = await c.newPage()
    const konsol = []; p.on('pageerror', (e) => konsol.push(String(e)))
    p.on('console', (m) => { if (m.type() === 'error' && !/400|503/.test(m.text())) konsol.push(m.text()) })
    let skickat = null, svar = { status: 204, body: '' }
    await p.route('**/rest/v1/rpc/anmal_intresse', (r) => { skickat = { body: JSON.parse(r.request().postData()), h: r.request().headers() }; r.fulfill({ status: svar.status, body: svar.body, contentType: 'application/json' }) })
    await p.goto(B + '#registrera'); await p.waitForTimeout(500)
    const f = p.locator('#anmalan')
    kolla(await f.isVisible(), `${namn}: formuläret syns i Kom igång`)
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(200)
    kolla((await f.locator('[role=alert]').innerText()) === 'Skriv föreningens namn.' && await p.evaluate(() => document.activeElement.name) === 'forening', `${namn}: tomt formulär säger vad som saknas och flyttar fokus`)
    kolla(skickat === null, `${namn}: inget skickas när något saknas`)
    await f.getByLabel('Föreningens namn').fill('Brf Kastanjen')
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(200)
    kolla((await f.locator('[role=alert]').innerText()).startsWith('Skriv föreningens organisationsnummer') && await p.evaluate(() => document.activeElement.name) === 'orgnr', `${namn}: organisationsnumret krävs`)
    await f.getByLabel('Organisationsnummer').fill('76960')
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(200)
    kolla((await f.locator('[role=alert]').innerText()).startsWith('Skriv föreningens organisationsnummer') && skickat === null, `${namn}: ett för kort organisationsnummer stoppas`)
    await f.getByLabel('Organisationsnummer').fill('769612 3456')
    // Den som har skrivit en siffra fel får veta det direkt, när resten är ifyllt.
    await f.getByLabel('Ditt namn').fill('Sara Lind'); await f.getByLabel('Din roll').selectOption('ordforande'); await f.getByLabel('E-post').fill('sara@exempel.se')
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(200)
    kolla((await f.locator('[role=alert]').innerText()).startsWith('Någon siffra i organisationsnumret är fel') && await p.evaluate(() => document.activeElement.name) === 'orgnr' && skickat === null, `${namn}: en felskriven siffra i organisationsnumret stoppas`)
    kolla(await p.evaluate(() => { const f = document.activeElement.getBoundingClientRect(), t = document.querySelector('#anmalan [role=alert]').getBoundingClientRect(); return t.top >= f.bottom && t.top - f.bottom < 40 && t.bottom <= innerHeight && t.height > 0 }), `${namn}: förklaringen står under fältet och syns på skärmen`)
    await f.getByLabel('Organisationsnummer').fill('769612 3459')
    await f.getByLabel('Antal hushåll').fill('42')
    await f.getByLabel('Ditt namn').fill('Sara Lind')
    await f.getByLabel('Din roll').selectOption('ordforande')
    svar = { status: 400, body: JSON.stringify({ code: '22023', message: 'Skriv en e-postadress vi kan svara till' }) }
    await f.getByLabel('E-post').fill('sara@exempel')
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(200)
    kolla(skickat === null || (await f.locator('[role=alert]').innerText()).includes('e-post'), `${namn}: en ofullständig e-postadress stoppas i webbläsaren eller av databasen`)
    // Databasen säger nej.
    await f.getByLabel('E-post').fill('sara@exempel.se')
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(400)
    kolla((await f.locator('[role=alert]').innerText()) === 'Skriv en e-postadress vi kan svara till.', `${namn}: databasens felmeddelande visas`)
    kolla(await f.getByRole('button', { name: 'Skicka registreringen' }).isEnabled(), `${namn}: knappen går att trycka igen`)
    svar = { status: 503, body: '{}' }
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(400)
    kolla((await f.locator('[role=alert]').innerText()).startsWith('Registreringen skickades inte.'), `${namn}: ett okänt fel säger att registreringen inte skickades`)
    // Mitt i registreringen provar hen appen, och kommer tillbaka till hemsidan på nytt.
    await p.goto(B + 'integritet/'); await p.goto(B + '#registrera'); await p.waitForTimeout(500)
    kolla(await f.getByLabel('Föreningens namn').inputValue() === 'Brf Kastanjen' && await f.getByLabel('Organisationsnummer').inputValue() === '769612 3459' && await f.getByLabel('Din roll').inputValue() === 'ordforande' && await f.getByLabel('E-post').inputValue() === 'sara@exempel.se', `${namn}: det ifyllda finns kvar när man har varit på en annan sida`)
    svar = { status: 204, body: '' }
    await f.getByRole('button', { name: 'Skicka registreringen' }).click(); await p.waitForTimeout(500)
    kolla(skickat && skickat.body.p_forening === 'Brf Kastanjen' && skickat.body.p_hushall === 42 && skickat.body.p_roll === 'ordforande' && skickat.body.p_telefon === null && skickat.body.p_orgnr === '769612 3459' && !!skickat.h.apikey, `${namn}: rätt uppgifter skickas med den publika nyckeln`)
    kolla(await p.locator('#anmalan-klar').isVisible() && !(await f.isVisible()) && await p.evaluate(() => document.activeElement.id) === 'anmalan-klar', `${namn}: tack visas och får fokus`)
    kolla(await p.locator('#anmalan-klar').getByText('kontrollerar hos Bolagsverket').isVisible() && await p.locator('#anmalan-klar').getByText('bjuder in resten av styrelsen på en gång').isVisible(), `${namn}: tacket säger vad som händer sedan`)
    kolla(p.url().endsWith('#registrera'), `${namn}: länken till registreringen stannar på hemsidan (${p.url()})`)
    const bredd = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    kolla(bredd <= 0, `${namn}: inget sticker ut i sidled (${bredd})`)
    kolla(konsol.length === 0, `${namn}: inga fel i konsolen ${konsol.join(' | ')}`)
    await p.reload(); await p.waitForTimeout(400); kolla(await f.getByLabel('Föreningens namn').inputValue() === '', `${namn}: efter en skickad registrering är formuläret tomt`)
    if (namn === 'mobil') { await p.reload(); await p.waitForTimeout(400); await p.locator('#anmalan').screenshot({ path: `${UT}anmalan.png` }) }
    await c.close()
  }
  const csp = await (await b.newPage()).goto(B).then((r) => r.text())
  kolla(/connect-src 'self' https:\/\/[a-z0-9]+\.supabase\.co/.test(csp), 'säkerhetspolicyn släpper bara fram databasen')
  await b.close()
  console.log(`\n${ok} av ${ok + fel} gick igenom`)
  process.exit(fel ? 1 : 0)
})()
