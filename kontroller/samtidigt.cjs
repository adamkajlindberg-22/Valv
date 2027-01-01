// Flera i styrelsen arbetar samtidigt. En kollega ändrar något bakom sidan, och sedan trycker man på den gamla bilden.
// Sidan ska säga vad som har hänt och själv visa hur det är nu. Den som skriver något ska aldrig bli av med texten.
const { chromium } = require('playwright')
const B = (process.env.KONTROLL_BAS || 'http://localhost:4180/') + '?visning'
let fail = 0, n = 0
const ok = (v, t, mer = '') => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t + (v ? '' : ' ' + mer)) }

;(async () => {
  const b = await chromium.launch()
  const sida = async (hash) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' }), p = await ctx.newPage()
    p.setDefaultTimeout(9000); const sidfel = []; p.on('pageerror', (e) => sidfel.push(e.message))
    await p.goto(B + '#' + hash); const m = p.locator('main'); await m.locator('h1').first().waitFor({ timeout: 25000 }); await p.waitForTimeout(900)
    // Kollegan: ett eget anrop till samma påhittade server, utan att sidan vet om det.
    const kollega = (vem, vag, kropp, metod = 'POST') => p.evaluate(async ([vem, vag, kropp, metod]) => {
      const url = performance.getEntriesByType('resource').map((x) => x.name).find((x) => /\/server-[^/]+\.js/.test(x)), v = await import(url)
      const r = await v.svara('https://visning.styrsam.invalid/rest/v1/' + vag, { method: metod, headers: { Authorization: 'Bearer ' + v.token('u-' + vem), 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(kropp ? { body: JSON.stringify(kropp) } : {}) })
      const t = await r.text(); try { return JSON.parse(t) } catch { return t }
    }, [vem, vag, kropp, metod])
    const besked = async () => (await p.locator('.pointer-events-none[aria-live]').allInnerTexts()).join(' ').replace(/\s+/g, ' ')
    const text = async () => (await m.innerText()).replace(/\s+/g, ' ')
    // Som att telefonen legat i fickan en stund och appen tas fram igen.
    const taFram = async () => { await p.evaluate(() => { const D = new Date().constructor, nu = D.now.bind(D); D.now = () => nu() + 90000; dispatchEvent(new Event('focus')) }); await p.waitForTimeout(900) }
    return { p, m, kollega, besked, text, taFram, slut: async (namn) => { ok(sidfel.length === 0, `${namn}: inga fel i sidan`, sidfel[0]); await ctx.close() } }
  }
  const fall = {
    async motet() {
      const s = await sida('moten'); await s.m.getByRole('button', { name: 'Skicka kallelsen' }).first().click(); await s.p.waitForTimeout(400)
      const bort = s.m.getByRole('button', { name: /Jag har skickat|har skickat kallelsen|är skickad/ }).first(); await bort.waitFor()
      const moten = await s.kollega('p2', 'moten?select=id,datum&typ=eq.styrelsemote&order=datum', null, 'GET'), nu = new Date().toISOString()
      for (const x of moten.filter((x) => x.datum > nu)) await s.kollega('p2', 'rpc/ta_bort_mote', { p_mote: x.id })
      await bort.click(); await s.p.waitForTimeout(1200)
      const t = await s.besked()
      ok(/finns inte kvar/.test(t) && !/Bara styrelsen/.test(t), 'den som trycker på ett borttaget möte får veta att det är borta', t)
      ok(!(await bort.isVisible()), 'och mötet försvinner från sidan av sig självt'); await s.slut('Mötet')
    },
    async attesten() {
      const s = await sida('ekonomi')
      const kort = s.m.locator('[id^="faktura-"]').filter({ has: s.p.getByRole('button', { name: 'Attestera' }) })
      const egna = (await s.kollega('p3', 'fakturor?select=id&status=eq.att_attestera&inlagd_av=eq.p3', null, 'GET')).map((x) => x.id)
      let id = ''
      for (let i = 0; i < await kort.count() && !id; i++) { const x = (await kort.nth(i).getAttribute('id')).slice(8); if (!egna.includes(x) && !/har attesterat/.test(await kort.nth(i).innerText())) id = x }
      const mitt = s.p.locator('#faktura-' + id), [f] = await s.kollega('p3', `fakturor?select=forening_id&id=eq.${id}`, null, 'GET')
      const svar = await s.kollega('p3', 'attester', { forening_id: f.forening_id, faktura_id: id }); ok(!svar?.code, 'kollegan attesterar först', JSON.stringify(svar))
      await mitt.getByRole('button', { name: 'Attestera' }).click(); await s.p.waitForTimeout(11500)
      const t = await s.besked(); ok(/nu färdigattesterad/.test(t), 'den som attesterar en gammal sida får veta att fakturan blev färdigattesterad', t)
      await s.slut('Attesten')
    },
    async budgeten() {
      const s = await sida('budget'); const k = s.m.getByRole('button', { name: /Börja på budgeten/ }).first(); await k.waitFor()
      const [f] = await s.kollega('p3', 'foreningar?select=id', null, 'GET'), finns = await s.kollega('p3', 'budgetar?select=ar', null, 'GET'), ar = Math.max(...finns.map((x) => x.ar)) + 1
      const svar = await s.kollega('p3', 'budgetar', { forening_id: f.id, ar, rader: [] }); ok(!svar?.code, 'kollegan börjar på budgeten', JSON.stringify(svar))
      await k.click(); await s.p.waitForTimeout(1200)
      const t = await s.besked(); ok(/redan börjat på budgeten/.test(t) && !/Ladda om/.test(t), 'den som också börjar får veta att en kollega hann före', t)
      ok(new RegExp('utkast för ' + ar).test(await s.text()), 'och ser kollegans budget'); await s.slut('Budgeten')
    },
    async texten() {
      const s = await sida('arenden'); await s.m.getByRole('button', { name: 'Skriv till medlemmen' }).first().click()
      const ruta = s.m.locator('textarea').first(); await ruta.fill('Vi kommer på torsdag.')
      const alla = await s.kollega('p2', 'arenden?select=id,rubrik&avslutad=is.null', null, 'GET'); const visad = []
      for (const x of alla) if ((await s.text()).includes(x.rubrik)) visad.push(x)
      await s.kollega('p2', 'rpc/avsluta_arende', { p_arende: visad.at(-1).id }); await s.taFram()
      ok(await ruta.inputValue() === 'Vi kommer på torsdag.', 'det man skriver ligger kvar när appen tas fram igen')
      await s.slut('Texten')
    },
    async uppdraget() {
      const s = await sida('moten'); await s.p.getByLabel('Du ser appen som').selectOption('p4').catch(() => {}); await s.p.waitForTimeout(900)
      const r = await s.kollega('p1', 'rpc/avsluta_uppdrag', { p_roll: 'r4' })
      await s.taFram(); const t = await s.text()
      ok(/Ditt uppdrag är avslutat/.test(t) && /ledamot i /.test(t) && !/någon förening ännu/.test(t), 'den som har slutat får veta vilket uppdrag det gäller', JSON.stringify(r) + t.slice(0, 200))
      await s.slut('Uppdraget')
    },
  }
  await Promise.all(Object.entries(fall).map(([namn, f]) => f().catch((e) => ok(false, namn + ': ' + String(e.message).split('\n')[0]))))
  await b.close(); console.log(`${n} kontroller, ${fail} fel`); process.exit(fail ? 1 : 0)
})()
