// Spelar in hemsidans fem filmer ur appens visningsläge. Varje film är ett riktigt flöde i appen, med en påhittad förening.
// Bildrutorna tas med Chromes skärminspelning och sätts ihop med ffmpeg, som måste finnas installerat.
//   1. Bygg appen och starta den, till exempel: npx vite preview --outDir dist-live --port 4180
//   2. node scripts/hemsida-filmer.mjs http://localhost:4180 [attest|bluff|mote|protokoll|budget]
// Utan namn spelas alla fem in. Filmerna, deras stillbilder och tider.json (när varje moment börjar) läggs i hemsida/filmer/.
// Spela in dem igen när appens utseende ändras. Rutorna sparas som png och skalas inte, så att texten i appen blir skarp.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)('playwright')
const ADRESS = (process.argv[2] ?? 'http://localhost:4180').replace(/\/$/, '')
const UT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'hemsida', 'filmer')
const ARBETE = fs.mkdtempSync(path.join(os.tmpdir(), 'styrsam-film-'))
const B = 390, H = 780

const FILMER = {
  // Johan attesterar en faktura, och ser varför en annan är spärrad. Varje markera() börjar ett nytt moment i texten bredvid filmen.
  attest: async ({ p, som, tryck, rulla, vila, gomAngra, markera }) => {
    await som('Johan Nilsson, ledamot', 'ekonomi'); markera()
    await vila(1700)
    const rad = p.locator('li', { hasText: 'Norrström Energi' }).filter({ has: p.getByRole('button', { name: /^Attestera/ }) }).first()
    await rulla(rad, 150); await vila(900)
    markera()
    await tryck(rad.getByRole('button', { name: /^Attestera/ }))
    await vila(2600); await gomAngra(); await vila(500)
    markera()
    const sparr = p.locator('li', { hasText: 'Lyftkraft Hiss AB' }).first()
    await rulla(sparr, 110, 1300); await vila(3600)
  },
  // Birgitta avvisar en faktura som ingen har beställt, och leverantören spärras.
  bluff: async ({ p, som, tryck, rulla, vila, gomAngra, markera }) => {
    // Den förra filmen börjar överst på samma sida, så den här börjar vid den spärrade fakturan.
    const rad = p.locator('li', { hasText: 'Exempelregistret AB' }).first()
    await som('Birgitta Holm, ordförande', 'ekonomi', rad); markera()
    await vila(3400)
    markera()
    const k = rad.getByRole('button', { name: /Något stämmer inte/ })
    await rulla(k, 430, 900); await vila(400)
    await tryck(k); await vila(900)
    await tryck(rad.getByRole('button', { name: /Jag tror att fakturan är falsk/ })); await vila(800)
    const falt = rad.locator('textarea, input').first()
    await rulla(falt, 330, 800); await vila(300)
    await falt.click(); await falt.pressSequentially('Ingen i styrelsen har beställt det.', { delay: 45 }); await vila(500)
    await tryck(rad.getByRole('button', { name: 'Avvisa som misstänkt bedrägeri' }))
    await vila(1800); await gomAngra(); await vila(400)
    markera()
    const nu = p.getByText('Så gör ni nu').first()
    if (await nu.count()) { await rulla(nu, 150, 1000) }
    await vila(3600)
  },
  // Birgitta svarar på kallelsen och ser om mötet blir beslutsfört.
  mote: async ({ p, som, tryck, rulla, vila, markera }) => {
    await som('Birgitta Holm, ordförande', 'moten'); markera()
    await vila(1700)
    const fraga = p.getByText('Kommer du på mötet?')
    await rulla(fraga, 150, 1000); await vila(700)
    markera()
    await tryck(p.getByRole('button', { name: 'Jag kommer', exact: true })); await vila(2600)
    markera()
    await rulla(p.getByRole('heading', { name: 'Dagordning' }), 90, 1400); await vila(3400)
  },
  // Erik spelade in mötet. Efteråt öppnar han protokollet och för in Styrsams förslag efter dagordningen.
  protokoll: async ({ p, som, tryck, rulla, vila, gomAngra, markera }) => {
    // Själva inspelningen görs innan filmen börjar, så att ingen behöver se väntan.
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Erik Sandberg, sekreterare' }); await vila(900)
    await p.evaluate(() => { location.hash = '#protokoll' }); await vila(1200)
    await p.getByRole('button', { name: /Fortsätt skriva/ }).first().click(); await vila(1200)
    await p.getByLabel('Alla som är med på mötet vet att det spelas in').check()
    await p.getByRole('button', { name: 'Spela in mötet' }).click(); await vila(4000)
    await p.getByRole('button', { name: 'Avsluta inspelningen' }).click()
    await p.locator('[data-test=inspelning-klar]').waitFor({ timeout: 60000 })
    await p.evaluate(() => { location.hash = '#idag'; window.scrollTo(0, 0) }); await vila(1500)
    // Raden om att mötet är utskrivet syns när man har lämnat mötet. Den stängs innan filmen börjar.
    const rad0 = p.locator('[data-test=inspelning-rad]')
    if (await rad0.count()) { await rad0.getByRole('button', { name: 'Stäng' }).click(); await vila(500) }
    await som('Erik Sandberg, sekreterare', 'protokoll'); markera()
    await vila(1500)
    await tryck(p.getByRole('button', { name: /Fortsätt skriva/ }).first()); await vila(1300)
    markera()
    const klar = p.locator('[data-test=inspelning-klar]')
    await rulla(klar, 120, 1100); await vila(2000)
    const anvand = klar.getByRole('button', { name: 'Använd förslaget i protokollet' })
    await rulla(anvand, 420, 900); await vila(600)
    await tryck(anvand); await vila(1800); await gomAngra()
    markera()
    // Filmen slutar på det första beslutet i förslaget.
    const beslut = p.getByLabel(/^Beslut under §/).first()
    if (await beslut.count()) await rulla(beslut, 300, 1800)
    await vila(3600)
  },
  // Kassören Anna räknar på nästa års avgift. Budgeten påbörjas innan filmen börjar.
  budget: async ({ p, som, tryck, rulla, vila, markera }) => {
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Anna Ek, kassör' }); await vila(900)
    await p.evaluate(() => { location.hash = '#budget' }); await vila(1200)
    await p.getByRole('button', { name: /^Börja på budgeten för/ }).click(); await p.locator('[data-test=racker]').waitFor(); await vila(6500)
    await som('Anna Ek, kassör', 'budget', p.locator('[data-test=gar-ihop]')); markera()
    await vila(2600)
    markera()
    // Avgiften höjs ett halvt procent i taget tills pengarna räcker. Svaret följer med överst.
    const mer = p.getByRole('button', { name: 'Årsavgiften, högre' })
    await rulla(mer, 470, 1100); await vila(500)
    for (let i = 0; i < 5; i++) { await tryck(mer); await vila(i < 4 ? 260 : 2200) }
    markera()
    await rulla(p.locator('[data-test=kvitto]'), 120, 1700); await vila(3800)
  },
}

async function spela(VILKEN) {
  const b = await chromium.launch({ args: ['--lang=sv-SE'], env: { ...process.env, LANG: 'sv_SE.UTF-8', LANGUAGE: 'sv' } })
  const c = await b.newContext({ viewport: { width: B, height: H }, deviceScaleFactor: 2, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', hasTouch: false, reducedMotion: 'no-preference' })
  // En vanlig dag i oktober, så att filmerna inte visar jul mitt i sommaren.
  await c.addInitScript(() => { const D = Date, skift = new D(2026, 9, 13, 10, 0).getTime() - D.now(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + skift])) } static now() { return D.now() + skift } } })
  const p = await c.newPage()
  await p.goto(ADRESS + '/?visning'); await p.waitForTimeout(1500)
  const som = async (n) => { await p.getByLabel('Du ser appen som').selectOption({ label: n }); await p.waitForTimeout(700) }
  // Pekaren: en mjuk prick som rör sig dit nästa tryck sker.
  const forbered = async () => {
    await p.addStyleTag({ content: `section[aria-label="Visningsläge"]{display:none!important}
      #pek{position:fixed;z-index:9999;left:0;top:0;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgb(255 255 255 / .55);border:2px solid rgb(22 27 36 / .55);box-shadow:0 3px 12px rgb(0 0 0 / .28);pointer-events:none;transition:transform .7s cubic-bezier(.22,.61,.36,1),opacity .3s,scale .16s;opacity:0}
      #pek.ner{scale:.78;background:rgb(184 146 74 / .75);border-color:rgb(184 146 74)}
      .pek-ring{position:fixed;z-index:9998;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:2.5px solid rgb(184 146 74);pointer-events:none;animation:pekRing .7s cubic-bezier(.22,.61,.36,1) forwards}
      @keyframes pekRing{from{opacity:.9;transform:scale(.6)}to{opacity:0;transform:scale(2.6)}}
      html{scroll-behavior:auto}` })
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'pek'; d.style.transform = 'translate(300px, 640px)'; document.body.appendChild(d); window.scrollTo(0, 0) })
  }
  const vila = (ms) => p.waitForTimeout(ms)
  const pek = async (lok) => {
    const r = await lok.boundingBox()
    await p.evaluate(([x, y]) => { const d = document.getElementById('pek'); d.style.opacity = '1'; d.style.transform = `translate(${x}px, ${y}px)` }, [r.x + r.width / 2, r.y + r.height / 2])
    await vila(860)
  }
  const tryck = async (lok) => {
    await pek(lok)
    await p.evaluate(() => {
      const d = document.getElementById('pek'); d.classList.add('ner')
      const m = new DOMMatrix(getComputedStyle(d).transform), r = document.createElement('div')
      r.className = 'pek-ring'; r.style.left = m.e + 'px'; r.style.top = m.f + 'px'; document.body.appendChild(r)
      setTimeout(() => r.remove(), 800)
    }); await vila(160)
    await lok.click(); await vila(140)
    await p.evaluate(() => document.getElementById('pek').classList.remove('ner'))
  }
  // Mjuk rullning: elementet hamnar "uppe" bildpunkter från skärmens överkant.
  const rulla = async (lok, uppe = 120, ms = 900) => {
    await p.evaluate(() => { document.getElementById('pek').style.opacity = '0' })
    const r = await lok.boundingBox()
    await p.evaluate(([dy, ms]) => new Promise((klar) => {
      const fran = window.scrollY, till = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, fran + dy)), t0 = performance.now()
      const steg = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; window.scrollTo(0, fran + (till - fran) * e); k < 1 ? requestAnimationFrame(steg) : klar() }
      requestAnimationFrame(steg)
    }), [r.y - uppe, ms])
  }

  const film = FILMER[VILKEN]
  const gomAngra = () => p.evaluate(() => { const r = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Ångra')?.closest('.pointer-events-auto') || document.querySelector('.pointer-events-auto.bg-primary'); if (r) { r.style.transition = 'opacity .45s, transform .45s'; r.style.opacity = '0'; r.style.transform = 'translateY(12px)' } })
  const moment = []
  const markera = () => { moment.push(Date.now() / 1000) }
  const hjalp = { p, som, pek, tryck, rulla, vila, gomAngra, markera }
  // Rollen väljs innan inspelningen börjar, så att varje film börjar i sitt eget rum i appen.
  const kat = path.join(ARBETE, VILKEN); fs.mkdirSync(kat, { recursive: true })
  let spelar = false
  const cdp = await c.newCDPSession(p)
  const rutor = []
  cdp.on('Page.screencastFrame', async (f) => {
    if (spelar) { const fil = path.join(kat, String(rutor.length).padStart(5, '0') + '.png'); fs.writeFileSync(fil, Buffer.from(f.data, 'base64')); rutor.push({ fil, t: f.metadata.timestamp }) }
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
  })
  // Första varvet: rollen väljs utanför filmen genom att FILMER anropar som() först. Därför börjar inspelningen efter det.
  const riktigSom = som
  hjalp.som = async (n, sida, vid) => { await riktigSom(n); if (sida) { await p.evaluate((x) => { location.hash = x }, sida); await vila(1300) } await forbered(); if (vid) { const r = await vid.boundingBox(); await p.evaluate((y) => window.scrollBy(0, y), r.y - 18) } await vila(400) /* annars kan den första rutan visa visningslägets list */; await cdp.send('Page.startScreencast', { format: 'png', maxWidth: B * 2, maxHeight: H * 2, everyNthFrame: 1 }); spelar = true }
  await film(hjalp)
  // Skärmen skickar bara en ny bild när något ändras. Den sista bilden står kvar tills filmen slutar.
  const stopp = Date.now() / 1000
  spelar = false
  await cdp.send('Page.stopScreencast')
  const slut = Math.max(rutor[rutor.length - 1].t + 0.4, stopp)
  // ffmpeg får veta hur länge varje bildruta stod kvar.
  const lista = rutor.map((r, i) => `file '${r.fil}'\nduration ${Math.max(0.001, ((rutor[i + 1]?.t ?? slut) - r.t)).toFixed(4)}`).join('\n') + `\nfile '${rutor[rutor.length - 1].fil}'\n`
  fs.writeFileSync(path.join(kat, 'rutor.txt'), lista)
  const ut = path.join(UT, VILKEN + '.mp4')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(kat, 'rutor.txt'), '-vf', `fps=30,scale=${B * 2}:${H * 2}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-tune', 'stillimage', '-g', '60', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', ut])
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ut, '-vframes', '1', '-q:v', '70', path.join(UT, VILKEN + '.webp')])
  // Tiderna då varje moment börjar, i sekunder från filmens början. Hemsidan markerar momentet medan filmen spelas.
  const tiderFil = path.join(UT, 'tider.json')
  const tider = fs.existsSync(tiderFil) ? JSON.parse(fs.readFileSync(tiderFil, 'utf8')) : {}
  tider[VILKEN] = moment.map((t) => Math.max(0, Math.round((t - rutor[0].t) * 10) / 10))
  fs.writeFileSync(tiderFil, JSON.stringify(tider, null, 2) + '\n')
  console.log(VILKEN, 'moment', tider[VILKEN].join(' '), rutor.length, 'rutor', (slut - rutor[0].t).toFixed(1), 's', Math.round(fs.statSync(ut).size / 1024), 'kB')
  await b.close()
}

fs.mkdirSync(UT, { recursive: true })
for (const namn of process.argv[3] ? [process.argv[3]] : Object.keys(FILMER)) await spela(namn)
fs.rmSync(ARBETE, { recursive: true, force: true })
