// En lång länk i varje textfält. Den får brytas, men aldrig göra sidan bredare än telefonen, varken i formuläret eller sparad.
const { chromium } = require('playwright')
const SIDOR = ['stamma', 'forslag', 'ansokningar', 'abonnemang', 'foreningen', 'moten']
const LANK = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_' + 'NjM0ZTk2Y2ItOGQ4Zi00'.repeat(5) + '%40thread.v2/0', EPOST = 'styrelsen.' + 'langtnamn'.repeat(6) + '@exempel.se'
const HOPPA = /Logga ut|Ta bort|Tillbaka|Skriv ut|Hämta|Öppna|Kopiera|Dela|Avbryt|Stäng|Rundtur/
let n = 0, fel = 0
const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK   ' : 'FEL  ') + t) }
;(async () => {
  const b = await chromium.launch()
  let i = 0
  await Promise.all([0, 1, 2].map(async () => {
    while (i < SIDOR.length) {
      const sida = SIDOR[i++], c = await b.newContext({ viewport: { width: 360, height: 800 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce' }), p = await c.newPage(), breda = []
      p.on('dialog', (d) => d.accept())
      const hem = async () => { await p.goto('about:blank'); await p.goto(`http://localhost:4180/?visning#${sida}`); await p.locator('main h1').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(700) }
      const matt = async (nar) => { const x = await p.evaluate(() => { if (document.documentElement.scrollWidth <= innerWidth + 1) return ''; const e = [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).pop(); return `${document.documentElement.scrollWidth} px, ${(e?.innerText ?? '').slice(0, 40)}` }); if (x) breda.push(`${nar}: ${x}`) }
      await hem()
      const knappar = await p.locator('main button:visible').evaluateAll((l) => [...new Set(l.filter((e) => !e.disabled).map((e) => e.innerText.replace(/\s+/g, ' ').trim()))])
      let falt = 0
      for (const t of knappar.filter((t) => t && !HOPPA.test(t)).slice(0, 8)) {
        await hem(); await p.locator('main button:visible').filter({ hasText: t }).first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(450)
        for (const f of await p.locator('main input:visible, main textarea:visible').all()) {
          const typ = await f.evaluate((e) => (e.disabled || e.readOnly ? 'nej' : e.tagName === 'TEXTAREA' ? 'text' : e.inputMode === 'decimal' || e.inputMode === 'numeric' ? 'tal' : e.type)).catch(() => 'nej')
          if (typ === 'text') { const m = Number(await f.getAttribute('maxlength').catch(() => 0)) || 2000; await f.fill(LANK.slice(0, m), { timeout: 600 }).catch(() => {}); falt++ } else if (typ === 'email') { await f.fill(EPOST, { timeout: 600 }).catch(() => {}); falt++ }
        }
        await matt(t); const spara = p.locator('main form button[type=submit]:visible').last()
        if (await spara.count()) { await spara.click({ timeout: 1200 }).catch(() => {}); await p.waitForTimeout(800); await matt(t + ', sparat') }
      }
      ok(breda.length === 0, `${sida}: en lång länk gör aldrig sidan bredare, ${falt} fält ${breda.slice(0, 2).join(' | ')}`)
      await c.close()
    }
  }))
  await b.close(); console.log(fel ? `${fel} FEL av ${n}` : `${n} ok`); process.exit(fel ? 1 : 0)
})()
