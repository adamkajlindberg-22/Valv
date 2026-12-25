const UT = require('./ut.cjs');
const { chromium } = require('playwright')
const B = 'http://127.0.0.1:4190/'
let ok = 0, fel = 0
const kolla = (v, t) => { if (v) { ok++; console.log('OK  ' + t) } else { fel++; console.log('FEL ' + t) } }
;(async () => {
  const b = await chromium.launch()
  // 1. Hemsidan i telefon- och datorbredd
  for (const [namn, w, h, dsf] of [['mobil', 390, 844, 2], ['dator', 1280, 900, 1], ['smal', 320, 640, 1]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })
    const p = await c.newPage()
    const konsol = []
    p.on('console', (m) => { if (m.type() === 'error') konsol.push(m.text()) })
    p.on('pageerror', (e) => konsol.push(String(e)))
    await p.goto(B)
    await p.waitForLoadState('networkidle')
    kolla(await p.getByRole('heading', { level: 1 }).isVisible(), `${namn}: rubriken syns`)
    kolla(/127\.0\.0\.1:4190\/$/.test(p.url()), `${namn}: ny besökare stannar på hemsidan`)
    const bredd = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    kolla(bredd <= 0, `${namn}: inget sticker ut i sidled (${bredd})`)
    const sma = await p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => { const r = a.getBoundingClientRect(); return r.width > 0 && r.height < 44 }).map((a) => a.textContent.trim() + ' ' + Math.round(a.getBoundingClientRect().height)))
    kolla(sma.length === 0, `${namn}: alla länkar är minst 44 punkter höga ${sma.join(' | ')}`)
    const liten = await p.evaluate(() => [...document.querySelectorAll('main *, header *, footer *')].filter((e) => e.children.length === 0 && !e.closest('[aria-hidden="true"]') && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.textContent.trim().slice(0, 30)))
    kolla(liten.length === 0, `${namn}: ingen text under 16 punkter ${liten.join(' | ')}`)
    kolla(await p.locator('main .hs-primar, main .hs-ljus').count() === 1, `${namn}: en huvudknapp`)
    kolla((await p.locator('#pris dl > div').count()) === 6, `${namn}: sex prisrader`)
    kolla(await p.locator('.hs-fragor summary').first().evaluate((e) => { const g = getComputedStyle(e, '::after'); return g.borderBottomWidth === '0px' && parseFloat(g.width) > 16 }), `${namn}: frågorna har ett plustecken, inget annat`)
    kolla(konsol.length === 0, `${namn}: inga fel i konsolen ${konsol.join(' | ').slice(0, 200)}`)
    const text = await p.locator('body').innerText()
    kolla(!/!/.test(text), `${namn}: inga utropstecken`)
    kolla(!/dashboard|workflow|synka|notifikation/i.test(text), `${namn}: inga förbjudna ord`)
    await p.screenshot({ path: `${UT}hs/${namn}.png`, fullPage: true })
    if (namn === 'mobil') await p.screenshot({ path: `${UT}hs/mobil-topp.png` })
    await c.close()
  }
  // Prisväljaren: ett fönster per hushåll, samma pris som i appen, och antalet följer med till registreringen
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); const p = await c.newPage(); await p.goto(B); await p.waitForLoadState('networkidle')
    const val = p.getByRole('slider', { name: 'Antal hushåll' }), ruta = p.locator('.prisval'), text = async () => (await ruta.innerText()).replace(/\s+/g, ' ')
    const satt = (n) => val.evaluate((e, n) => { e.value = String(n); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }, n)
    for (const [n, med, utan] of [[15, '2 000 kr', '1 600 kr'], [16, '3 500 kr', '2 800 kr'], [50, '5 000 kr', '4 000 kr'], [51, '7 000 kr', '5 600 kr'], [120, '9 000 kr', '7 200 kr'], [150, '12 000 kr', '9 600 kr']]) {
      await satt(n); const t = await text()
      kolla(t.includes(med + ' om året, med moms') && t.includes(utan + ' utan moms') && await ruta.locator('rect.tand').count() === n, `prisväljaren: ${n} hushåll kostar ${med} och tänder ${n} fönster`)
    }
    await ruta.scrollIntoViewIfNeeded(); await p.waitForTimeout(800)
    const bilder = await ruta.locator('image').evaluateAll((l) => Promise.all(l.map(async (e) => { const i = new Image(); i.src = e.getAttribute('href') || ''; await i.decode().catch(() => {}); return i.naturalWidth })))
    kolla(bilder.length === 2 && bilder.every((n) => n >= 1600), `prisväljaren: kvarterets två bilder hämtas när man kommer dit (${bilder.join(', ')})`)
    kolla((await text()).includes('150 eller fler') && !(await text()).includes('per hushåll'), 'prisväljaren: sista läget säger 150 eller fler')
    await satt(40); kolla((await text()).includes('125 kr per hushåll'), 'prisväljaren: priset per hushåll räknas'); kolla(await p.locator('#anmalan [name=hushall]').inputValue() === '40', 'prisväljaren: antalet följer med till registreringen')
    await val.focus(); await p.keyboard.press('ArrowRight'); kolla((await val.getAttribute('aria-valuetext')) === '41 hushåll, 5\u00a0000\u00a0kr om året med moms', 'prisväljaren: går att ställa med tangentbordet och läses upp')
    kolla(!(await p.locator('.prisalla dl').isVisible()), 'prislistan är hopfälld'); await p.getByText('Hela prislistan').click(); kolla(await p.getByText('Fler än 120 hushåll').isVisible(), 'prislistan går att öppna')
    await c.close()
    const u = await b.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false }); const q = await u.newPage(); await q.goto(B); kolla(await q.getByText('Fler än 120 hushåll').isVisible() && !(await q.locator('.prisval').isVisible()), 'utan skript visas hela prislistan'); await u.close()
  }
  // 2. Kvällsläge
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    await c.addInitScript(() => { try { localStorage.setItem('valv-kvall', '1') } catch {} })
    const p = await c.newPage(); await p.goto(B); await p.waitForLoadState('networkidle')
    kolla(await p.evaluate(() => document.documentElement.dataset.theme === 'kvall'), 'kvällsläget följer med till hemsidan')
    await p.screenshot({ path: `${UT}hs/kvall.png` })
    await c.close()
  }
  // 3. Gamla länkar skickas vidare till appen
  const vidare = async (till, vantat, t, init) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    if (init) await c.addInitScript(init)
    const p = await c.newPage(); await p.goto(B + till); await p.waitForTimeout(900)
    const u = p.url().replace(B, '/')
    kolla(u === vantat, `${t}: ${u}`)
    await c.close(); return p
  }
  await vidare('?visning', '/app/?visning', 'visningsläget skickas vidare')
  await vidare('?formular=abc123', '/app/?formular=abc123', 'formulärlänken skickas vidare')
  await vidare('?inbjudan=xyz', '/app/?inbjudan=xyz', 'inbjudan skickas vidare')
  await vidare('?arende=k1', '/app/?arende=k1', 'medlemmens ärendelänk skickas vidare')
  await vidare('?boende=k2', '/app/?boende=k2', 'sidan för de boende skickas vidare')
  await vidare('?nyheter=k3', '/app/?nyheter=k3', 'länken i nyhetsmejlet skickas vidare')
  await vidare('#idag', '/app/#idag', 'ikonen på hemskärmen (#idag) skickas vidare')
  await vidare('#access_token=a&refresh_token=b', '/app/', 'inloggningslänk skickas vidare, och appen tar hand om den')
  await vidare('#pris', '/#pris', 'ankaret Pris stannar på hemsidan')
  await vidare('#bedragerier', '/#bedragerier', 'ankaret Bluffakturor stannar på hemsidan')
  await vidare('#fore-efter', '/#fore-efter', 'ankaret till före och efter stannar på hemsidan')
  await vidare('?utm_source=facebook&fbclid=abc#_=_', '/?utm_source=facebook&fbclid=abc#_=_', 'den som kommer från en annons eller en delad länk ser hemsidan')
  await vidare('#error=access_denied&error_code=otp_expired', '/app/', 'en gammal inloggningslänk skickas vidare, så att appen kan säga att den gått ut')
  {
    const p = await vidare('', '/', 'hemsidan visas först också för den som är inloggad', () => { try { localStorage.setItem('sb-test-auth-token', '{}') } catch {} })
  }
  {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 } })
    await c.addInitScript(() => { try { localStorage.setItem('sb-test-auth-token', '{}') } catch {} })
    const p = await c.newPage(); await p.goto(B); await p.waitForTimeout(900)
    const knapp = p.getByRole('banner').getByRole('link', { name: 'Öppna Styrsam' })
    kolla(await knapp.isVisible() && (await knapp.getAttribute('href')) === './app/', 'för den som är inloggad heter knappen överst Öppna Styrsam och leder till appen')
    kolla((await p.getByRole('link', { name: 'Logga in' }).count()) === 0, 'ingen knapp heter Logga in för den som är inloggad')
    await c.close()
  }
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    const p = await c.newPage(); await p.goto(B); await p.waitForTimeout(700)
    kolla(await p.getByRole('banner').getByRole('link', { name: 'Logga in' }).isVisible(), 'på telefonen syns Logga in överst på hemsidan')
    await c.close()
  }
  await vidare('?hem', '/?hem', 'med ?hem visas hemsidan också för den som är inloggad', () => { try { localStorage.setItem('sb-test-auth-token', '{}') } catch {} })
  // 4. Knapparna leder rätt
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    const p = await c.newPage(); await p.goto(B)
    await p.getByRole('link', { name: 'Prova utan konto' }).first().click()
    await p.waitForURL(/app\/\?visning/)
    await p.waitForTimeout(1500)
    kolla(await p.getByText(/Du ser appen som|Välj vem du vill vara|visningsläge/i).first().isVisible().catch(() => false), 'Prova utan konto öppnar visningsläget')
    await p.screenshot({ path: `${UT}hs/visning.png` })
    await p.goto(B); await p.getByRole('link', { name: 'Logga in' }).first().click()
    await p.waitForURL(/app\/#logga-in$/); await p.waitForTimeout(1200)
    kolla(await p.getByRole('heading', { name: /Logga in/ }).isVisible().catch(() => false) && await p.getByLabel('E-postadress').isVisible(), 'Logga in öppnar appens inloggning direkt, utan välkomsten')
    for (const f of ['bedrageri/', 'delning.jpg', 'delning-bedrageri.jpg', 'app/manifest.webmanifest', 'manifest.webmanifest']) {
      const r = await p.request.get(B + f); kolla(r.ok(), `${f} finns`)
    }
    // Avtalstexterna är riktiga sidor: rubrik, inga tecken från källtexten, inget bredare än skärmen, och varje länk leder någonstans
    await p.goto(B + '?hem')
    const avtal = await p.evaluate(() => [...document.querySelectorAll('#sakerhet a[href]')].map((a) => a.href))
    kolla(avtal.length === 3, 'hemsidan länkar till villkoren, biträdesavtalet och integritetspolicyn')
    const kvar = [...avtal], sedda = new Set()
    while (kvar.length) {
      const u = kvar.shift(); if (sedda.has(u)) continue; sedda.add(u)
      const namn = new URL(u).pathname, svar = await p.goto(u)
      const s = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, bred: document.documentElement.scrollWidth - innerWidth,
        ratt: !/\*\*|\]\(|\| ---|^#+ |%[A-Z]+%/m.test(document.body.innerText + document.title), ord: document.querySelector('main')?.innerText.split(/\s+/).length ?? 0,
        liten: [...document.querySelectorAll('main *')].some((e) => parseFloat(getComputedStyle(e).fontSize) < 16),
        utkast: !/Utkast/.test(document.body.innerText) || !!document.querySelector('meta[name=robots][content=noindex]'),
        vidare: [...document.querySelectorAll('main a, footer a')].map((a) => a.href) }))
      kolla(svar.ok() && s.h1 === 1 && s.ord > 100 && s.ratt && s.bred <= 0 && !s.liten && s.utkast, `${namn} går att läsa (${s.ord} ord)`)
      for (const v of s.vidare) if (v.startsWith(B)) kvar.push(v)
    }
    kolla(sedda.size === 7, `alla sju avtalstexter nås från varandra (${sedda.size})`)
    await p.goto(B + '?hem')
    const fakta = JSON.parse(await p.locator('script[type="application/ld+json"]').textContent())
    kolla(fakta.name === 'Styrsam' && fakta.offers.lowPrice > 0 && (await p.locator('#pris dl').textContent()).replace(/\s/g, '').includes(String(fakta.offers.lowPrice)), `sökmotorerna får samma pris som sidan visar (${fakta.offers.lowPrice} kr)`)
    await c.close()
  }
  // 5. Före och efter: bilderna finns, handtaget går att dra och att flytta med tangenterna, och utan skript syns båda
  for (const [namn, bredd, hojd] of [['telefon', 390, 844], ['dator', 1440, 900]]) {
    const c = await b.newContext({ viewport: { width: bredd, height: hojd } })
    const p = await c.newPage(); await p.goto(B + '?hem')
    const ruta = p.locator('.jamfor'), reglage = ruta.locator('input'); await ruta.scrollIntoViewIfNeeded()
    await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; const r = document.querySelector('.jamfor').getBoundingClientRect(); scrollTo(0, scrollY + r.top - (innerHeight - r.height) / 2) })
    await p.waitForFunction(() => [...document.querySelectorAll('.jamfor img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {})
    kolla(await p.evaluate(() => [...document.querySelectorAll('.jamfor img')].every((i) => i.naturalWidth > 0)), `före och efter, ${namn}: båda bilderna visas`)
    await p.waitForTimeout(3200)
    const v = Number(await reglage.inputValue()); kolla(v > 35 && v < 60, `före och efter, ${namn}: gränsen drar sig till mitten när bilden syns (${v})`)
    await p.screenshot({ path: `${UT}hs/fore-efter-${namn}.png` })
    const r = await ruta.boundingBox(), y = r.y + r.height * .5
    await p.mouse.move(r.x + r.width * v / 100, y); await p.mouse.down(); await p.mouse.move(r.x + r.width * .15, y, { steps: 8 }); await p.mouse.up()
    kolla(Number(await reglage.inputValue()) < 25, `före och efter, ${namn}: handtaget går att dra`)
    await reglage.focus(); await p.keyboard.press('End')
    kolla((await reglage.getAttribute('aria-valuetext')) === 'Bara före', `före och efter, ${namn}: tangenterna flyttar gränsen och läget läses upp`)
    kolla(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `före och efter, ${namn}: inget sticker ut åt sidan`)
    await c.close()
  }
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false })
    const p = await c.newPage(); await p.goto(B + '?hem')
    const f = await p.locator('.jamfor figure').all(); const [e, i] = await Promise.all(f.map((x) => x.boundingBox()))
    kolla(e && i && Math.abs(e.y - i.y) > 100 && await p.locator('.jamfor figcaption').first().isVisible(), 'före och efter, utan skript: bilderna står var för sig med namn')
    await c.close()
  }
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const p = await c.newPage(); await p.goto(B + '?hem'); await p.waitForTimeout(800)
    kolla(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'med Minska rörelse sticker inget ut åt sidan')
    const morka = await p.evaluate(async () => {
      const ut = []
      for (const v of document.querySelectorAll('video[poster]')) {
        const i = new Image(); i.src = v.poster; await i.decode(); const d = document.createElement('canvas'); d.width = i.naturalWidth; d.height = i.naturalHeight; const g = d.getContext('2d'); g.drawImage(i, 0, 0)
        const [r, gr, bl] = g.getImageData(6, 6, 1, 1).data; if (r + gr + bl < 600) ut.push(v.poster.split('/').pop())
      }
      return ut
    })
    kolla(morka.length === 0, `filmernas stillbilder börjar med appen, inte med visningslägets list ${morka.join(' ')}`)
    kolla((await p.locator('.jamfor input').inputValue()) === '50', 'med Minska rörelse står gränsen stilla i mitten')
    await c.close()
  }
  await b.close()
  console.log(`\n${ok} ok, ${fel} fel`)
  process.exit(fel ? 1 : 0)
})()
