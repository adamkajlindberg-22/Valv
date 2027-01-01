// Webbläsarens översättning byter ut varje textbit bakom appens rygg. Det som ändras efteråt ska ändå synas, och inget får stanna.
const { chromium } = require('playwright')
const B = 'http://localhost:4180/'
let n = 0, fel = 0
const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
// Som Google Översätt: text blir <font><font>text</font></font>, också det som kommer till senare. ¤ visar vad som är översatt.
const OVERSATT = (stegvis) => {
  const gor = (rot) => {
    const g = document.createTreeWalker(rot, NodeFilter.SHOW_TEXT), l = []
    while (g.nextNode()) l.push(g.currentNode)
    for (const t of l) {
      const f = t.parentElement
      if (!f || !t.data.trim() || f.closest('font,script,style,textarea,option')) continue
      const a = document.createElement('font'), c = document.createElement('font'); c.textContent = '¤' + t.data; a.append(c)
      if (stegvis) { f.insertBefore(a, t); t.remove() } else t.replaceWith(a)
    }
  }
  addEventListener('load', () => setTimeout(() => {
    gor(document.body)
    new MutationObserver((m) => { for (const x of m) for (const y of x.addedNodes) if (y.nodeType === 1 && y.tagName !== 'FONT') gor(y); else if (y.nodeType === 3 && y.parentElement) gor(y.parentElement) }).observe(document.body, { childList: true, subtree: true })
  }, 1000))
}
;(async () => {
  const b = await chromium.launch()
  await Promise.all([false, true].map(async (stegvis) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE', reducedMotion: 'reduce' }), p = await c.newPage(), konsol = []
    p.on('pageerror', (e) => konsol.push(String(e))); p.on('console', (m) => m.type() === 'error' && konsol.push(m.text()))
    await p.addInitScript(OVERSATT, stegvis)
    const till = async (adress) => { await p.goto('about:blank'); await p.goto(B + adress); await p.waitForTimeout(2200) }
    const text = async (v = 'main') => (await p.locator(v).first().innerText()).replace(/¤/g, '').replace(/\s+/g, ' ')
    const t = (s) => `${s} (${stegvis ? 'i två steg' : 'i ett steg'})`

    await till('?visning#moten')
    ok(await p.locator('main font').count() > 50, t('sidan är översatt'))
    await p.getByRole('button', { name: 'Jag kommer' }).first().click(); await p.waitForTimeout(700)
    ok(/Kommer: Birgitta Holm/.test(await text()), t('svaret på kallelsen syns direkt'))
    ok(await p.locator('main font', { hasText: 'Birgitta Holm' }).count() > 0, t('och det nya blir också översatt'))

    await till('?visning#nyheter')
    await p.getByRole('button', { name: 'Skriv en nyhet' }).click(); await p.waitForTimeout(500)
    await p.locator('main').getByRole('checkbox').first().check(); await p.waitForTimeout(400)
    ok(/Publicera och mejla/.test(await text()), t('knappen säger att nyheten också mejlas'))

    await till('?visning#arenden')
    ok(/Har väntat i \d+ dagar/.test(await text()), t('ärendet säger hur länge det har väntat'))
    for (const s of ['idag', 'ekonomi', 'dokument', 'styrelsen', 'platser', 'stamma', 'arenden', 'idag']) { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(600) }
    ok((await text()).length > 200 && !/Något gick fel/.test(await text('body')), t('det går att gå mellan sidorna'))
    ok(konsol.length === 0, t('inga fel i konsolen ' + konsol.slice(0, 2).join(' | ')))
    await c.close()
  }))
  await b.close()
  console.log(fel ? `${fel} FEL av ${n}` : `${n} ok`); process.exit(fel ? 1 : 0)
})()
