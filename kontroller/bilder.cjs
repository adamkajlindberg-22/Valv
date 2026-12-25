// Bilderna som bär information: årets klocka, styrelsebordet, tio år framåt och vägen till stämman.
// Bilden ska säga samma sak som texten, klockan ska gå att använda med tangenterna, och rubriken får inte hoppa mellan sidorna.
const UT = require('./ut.cjs')
const { chromium } = require('playwright')
let n = 0, fel = 0
const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
;(async () => {
  const b = await chromium.launch()
  await Promise.all([[390, 844, false], [390, 844, true], [820, 1100, false], [1280, 900, false], [1920, 1000, false]].map(async ([w, h, kvall]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' })
    if (kvall) await c.addInitScript(() => localStorage.setItem('valv-kvall', '1'))
    const p = await c.newPage(), konsol = [], t = (s) => `${w}${kvall ? ' kväll' : ''}: ${s}`
    p.on('pageerror', (e) => konsol.push(String(e))); p.on('console', (m) => m.type() === 'error' && konsol.push(m.text()))
    await p.goto('http://127.0.0.1:4180/?visning#idag'); await p.locator('main h1').waitFor(); await p.waitForTimeout(900)
    const vanster = () => p.evaluate(() => Math.round(document.querySelector('main h1').getBoundingClientRect().left)), start = await vanster()
    const sida = async (s, sel) => { await p.evaluate((x) => { location.hash = x }, s); await p.locator(sel).first().waitFor(); await p.waitForTimeout(500)
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t(`${s}: inget sticker ut`))
      if (w >= 1024) { ok(Math.abs(await vanster() - start) <= 1, t(`${s}: rubriken står på samma plats som på Idag`))
        ok(await p.evaluate(() => { const r = document.querySelector('.kvallsband').getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect(); return r.right >= innerWidth - 20 && r.left <= m.left + 1 || r.width >= innerWidth - 300 }), t(`${s}: bandet går över hela spalten`)) } }

    // Klockan: en prick per uppgift, varje månad med något går att välja, och listan följer med.
    await sida('aret', '.arsklocka')
    const rader = () => p.locator('main ul.ark > li').count(), alla = await rader()
    ok(await p.locator('.arsklocka .prick').count() === alla, t(`klockan har en prick för var och en av de ${alla} uppgifterna`))
    const knappar = p.locator('.arsklocka button'); let summa = 0
    for (let i = 0; i < await knappar.count(); i++) { await knappar.nth(i).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(120); const antal = await rader(); summa += antal
      if (!i) { ok(new RegExp(`${antal === 1 ? 'en uppgift' : `${antal} uppgifter`}`).test(await p.locator('.klocktext').innerText()), t('mitten säger lika många som listan visar'))
        ok(await p.evaluate(() => { const r = [...document.querySelectorAll('main h2')].at(0).getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight }), t('den valda månaden rullas fram'))
        await p.screenshot({ path: UT + `klocka-${w}${kvall ? '-kvall' : ''}.png` }) } }
    ok(summa === alla, t(`månaderna har tillsammans alla uppgifter (${summa} av ${alla})`))
    ok(await p.evaluate(() => [...document.querySelectorAll('.arsklocka button')].every((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === e || r.top < 0 || r.bottom > innerHeight - 90 })), t('månaderna är stora nog att trycka på och ligger inte under något'))
    await p.getByRole('button', { name: 'Visa hela året' }).click(); await p.waitForTimeout(200); ok(await rader() === alla, t('Visa hela året tar tillbaka allt'))

    // Bordet: lika många stolar som namn, och svaret syns när man har svarat.
    await sida('moten', '.bordet')
    const text = async () => (await p.locator('[data-test=mote-svarslista]').first().innerText()), stolar = p.locator('[data-test=mote-svar]').first().locator('.stol')
    ok((await text()).split(/, (?!suppleant)| och |\n/).filter((x) => x.trim()).length === await stolar.count(), t(`en stol för varje namn (${await stolar.count()})`))
    const ja = await p.locator('[data-test=mote-svar]').first().locator('.stol.ja').count()
    await p.getByRole('button', { name: 'Jag kommer', exact: true }).first().click(); await p.waitForTimeout(1200)
    ok(await p.locator('[data-test=mote-svar]').first().locator('.stol.ja').count() === ja + 1 && (await p.locator('.skiva').first().innerText()).includes(`${ja + 1} kommer`), t('stolen fylls när man svarar'))
    ok(await p.evaluate(() => { const s = [...document.querySelector('.bordet').querySelectorAll('.stol')].map((e) => e.getBoundingClientRect()); return s.every((a, i) => s.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) >= a.width)) }), t('stolarna står inte på varandra'))
    await p.locator('.bordet').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: UT + `bordet-${w}${kvall ? '-kvall' : ''}.png` })
    await sida('forslag', '.bordet'); ok(await p.locator('[data-test=forslag-kort]').first().locator('.stol').count() === await p.locator('[data-test=forslag-kort]').first().locator('[data-test=forslag-svar]').count(), t('frågan mellan möten har en stol per ledamot'))

    // Tio år: staplarna har samma år som rubrikerna.
    await sida('underhall', '.staplar')
    const ar = (await p.locator('[data-test=underhall-ar] h2 > span:first-child').allInnerTexts()).map((x) => x.slice(0, 4)), har = (await p.locator('.staplar .har > span').allTextContents())
    ok(ar.join() === har.join(), t(`staplarna och rubrikerna har samma år (${har.join(', ')})`))
    ok(await p.evaluate(() => { const l = [...document.querySelectorAll('.stapelyta b')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()); return l.length > 0 && l.every((a, i) => a.left >= 0 && a.right <= innerWidth && l.every((b, j) => i === j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) }), t('beloppen krockar inte'))

    await sida('stamma', '.vagen'); await p.locator('[data-test=alla-frister] > summary').click(); await p.waitForTimeout(200)
    ok(await p.locator('.vagen .nasta').count() === 1 && await p.locator('.vagen .malet').count() === 1, t('vägen visar den närmaste fristen och stämman'))
    ok(konsol.length === 0, t('inga fel ' + konsol.join(' | '))); await c.close()
  }))
  console.log(`\n${n - fel} av ${n}`); await b.close(); process.exit(fel ? 1 : 0)
})()
