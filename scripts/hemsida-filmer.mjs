// Spelar in hemsidans fem filmer ur appens visningsläge. Varje film är ett riktigt flöde i appen, med en påhittad förening.
// Bildrutorna tas med Chromes skärminspelning och sätts ihop med ffmpeg, som måste finnas installerat.
//   1. Bygg appen och starta den, till exempel: npx vite preview --outDir dist-live --port 4180
//   2. node scripts/hemsida-filmer.mjs http://localhost:4180 [attest|bluff|mote|protokoll|revisor]
// Utan namn spelas alla fem in. Filmerna och deras stillbilder läggs i hemsida/filmer/. Spela in dem igen när appens utseende ändras.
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

const meny = (p, namn) => p.getByRole('navigation', { name: 'Huvudmeny' }).last().getByRole('button', { name: namn })
const FILMER = {
  // Johan attesterar en faktura, och ser varför en annan är spärrad.
  attest: async ({ p, som, tryck, rulla, vila, gomAngra }) => {
    await som('Johan Nilsson, ledamot')
    await vila(1700)
    await tryck(meny(p, 'Fakturor'))
    await vila(1300)
    const rad = p.locator('li', { hasText: 'Norrström Energi' }).filter({ has: p.getByRole('button', { name: /^Attestera/ }) }).first()
    await rulla(rad, 150); await vila(1100)
    await tryck(rad.getByRole('button', { name: /^Attestera/ }))
    await vila(2600); await gomAngra(); await vila(700)
    const sparr = p.locator('li', { hasText: 'Lyftkraft Hiss AB' }).first()
    await rulla(sparr, 110, 1300); await vila(3000)
  },
  // Birgitta avvisar en faktura som ingen har beställt, och leverantören spärras.
  bluff: async ({ p, som, tryck, rulla, vila, gomAngra }) => {
    await som('Birgitta Holm, ordförande')
    await vila(1500)
    await tryck(p.getByRole('button', { name: 'Se varför de är spärrade' }))
    await vila(1200)
    const rad = p.locator('li', { hasText: 'Fastighetsregistret Exempel AB' }).first()
    await rulla(rad, 100, 1100); await vila(2200)
    const k = rad.getByRole('button', { name: /Något stämmer inte/ })
    await rulla(k, 430, 900); await vila(500)
    await tryck(k); await vila(1000)
    await tryck(rad.getByRole('button', { name: /Jag tror att fakturan är falsk/ })); await vila(900)
    const falt = rad.locator('textarea, input').first()
    await rulla(falt, 330, 800); await vila(300)
    await falt.click(); await falt.pressSequentially('Ingen i styrelsen har beställt det.', { delay: 45 }); await vila(600)
    await tryck(rad.getByRole('button', { name: 'Avvisa som misstänkt bedrägeri' }))
    await vila(2400); await gomAngra(); await vila(500)
    const nu = p.getByText('Så gör ni nu').first()
    if (await nu.count()) { await rulla(nu, 150, 1000) }
    await vila(3000)
  },
  // Birgitta svarar på kallelsen och ser om mötet blir beslutsfört.
  mote: async ({ p, som, tryck, rulla, vila }) => {
    await som('Birgitta Holm, ordförande')
    await vila(1400)
    await tryck(meny(p, 'Meny')); await vila(1100)
    await tryck(p.getByRole('button', { name: /Styrelsemöten/ }).first()); await vila(1500)
    const fraga = p.getByText('Kommer du på mötet?')
    await rulla(fraga, 150, 1000); await vila(900)
    await tryck(p.getByRole('button', { name: 'Jag kommer', exact: true })); await vila(2400)
    await rulla(p.getByRole('heading', { name: 'Dagordning' }), 90, 1400); await vila(2800)
  },
  // Erik spelade in mötet. Efteråt öppnar han protokollet och för in Styrsams förslag efter dagordningen.
  protokoll: async ({ p, som, tryck, rulla, vila, gomAngra }) => {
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
    await som('Erik Sandberg, sekreterare')
    await vila(1300)
    await tryck(meny(p, 'Meny')); await vila(1000)
    const rad = p.getByRole('button', { name: /^Protokoll/ }).first()
    await rulla(rad, 380, 1000); await vila(400)
    await tryck(rad); await vila(1400)
    await tryck(p.getByRole('button', { name: /Fortsätt skriva/ }).first()); await vila(1500)
    const klar = p.locator('[data-test=inspelning-klar]')
    await rulla(klar, 120, 1100); await vila(1800)
    const anvand = klar.getByRole('button', { name: 'Använd förslaget i protokollet' })
    await rulla(anvand, 420, 900); await vila(700)
    await tryck(anvand); await vila(2000); await gomAngra()
    // Filmen slutar på det första beslutet i förslaget.
    const beslut = p.getByLabel(/^Beslut under §/).first()
    if (await beslut.count()) await rulla(beslut, 300, 1800)
    await vila(3400)
  },
  // Revisorn Gunnar läser årets kontrollrapport.
  revisor: async ({ p, som, tryck, rulla, vila }) => {
    await som('Gunnar Berglund, revisor')
    await vila(1500)
    await tryck(meny(p, 'Meny')); await vila(1000)
    const rad = p.getByRole('button', { name: /Kontrollrapport/ }).first()
    await rulla(rad, 380, 1100); await vila(500)
    await tryck(rad); await vila(1800)
    await rulla(p.getByText('Inga avvikelser mot attestreglerna'), 110, 1200); await vila(2400)
    await rulla(p.getByRole('heading', { name: 'Attestreglerna', exact: true }), 130, 1700); await vila(2800)
  },
}

async function spela(VILKEN) {
  const b = await chromium.launch({ args: ['--lang=sv-SE'], env: { ...process.env, LANG: 'sv_SE.UTF-8', LANGUAGE: 'sv' } })
  const c = await b.newContext({ viewport: { width: B, height: H }, deviceScaleFactor: 2, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', hasTouch: false, reducedMotion: 'no-preference' })
  const p = await c.newPage()
  await p.goto(ADRESS + '/?visning'); await p.waitForTimeout(1500)
  const som = async (n) => { await p.getByLabel('Du ser appen som').selectOption({ label: n }); await p.waitForTimeout(700) }
  // Pekaren: en mjuk prick som rör sig dit nästa tryck sker.
  const forbered = async () => {
    await p.addStyleTag({ content: `section[aria-label="Visningsläge"]{display:none!important}
      #pek{position:fixed;z-index:9999;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgb(22 27 36 / .16);border:1.5px solid rgb(255 255 255 / .9);box-shadow:0 2px 10px rgb(0 0 0 / .22);pointer-events:none;transition:transform .7s cubic-bezier(.22,.61,.36,1),opacity .3s;opacity:0}
      #pek.ner{background:rgb(168 133 63 / .45);width:28px;height:28px;margin:-14px 0 0 -14px}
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
    await p.evaluate(() => document.getElementById('pek').classList.add('ner')); await vila(160)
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
  const hjalp = { p, som, pek, tryck, rulla, vila, gomAngra }
  // Rollen väljs innan inspelningen börjar, så att filmen öppnar på sidan Idag.
  const kat = path.join(ARBETE, VILKEN); fs.mkdirSync(kat, { recursive: true })
  let spelar = false
  const cdp = await c.newCDPSession(p)
  const rutor = []
  cdp.on('Page.screencastFrame', async (f) => {
    if (spelar) { const fil = path.join(kat, String(rutor.length).padStart(5, '0') + '.jpg'); fs.writeFileSync(fil, Buffer.from(f.data, 'base64')); rutor.push({ fil, t: f.metadata.timestamp }) }
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
  })
  // Första varvet: rollen väljs utanför filmen genom att FILMER anropar som() först. Därför börjar inspelningen efter det.
  const riktigSom = som
  hjalp.som = async (n) => { await riktigSom(n); await forbered(); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 }); spelar = true }
  await film(hjalp)
  spelar = false
  await cdp.send('Page.stopScreencast')
  const slut = rutor[rutor.length - 1].t + 0.4
  // ffmpeg får veta hur länge varje bildruta stod kvar.
  const lista = rutor.map((r, i) => `file '${r.fil}'\nduration ${Math.max(0.001, ((rutor[i + 1]?.t ?? slut) - r.t)).toFixed(4)}`).join('\n') + `\nfile '${rutor[rutor.length - 1].fil}'\n`
  fs.writeFileSync(path.join(kat, 'rutor.txt'), lista)
  const ut = path.join(UT, VILKEN + '.mp4')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(kat, 'rutor.txt'), '-vf', 'fps=30,scale=720:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', ut])
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ut, '-vframes', '1', '-q:v', '70', path.join(UT, VILKEN + '.webp')])
  console.log(VILKEN, rutor.length, 'rutor', (slut - rutor[0].t).toFixed(1), 's', Math.round(fs.statSync(ut).size / 1024), 'kB')
  await b.close()
}

fs.mkdirSync(UT, { recursive: true })
for (const namn of process.argv[3] ? [process.argv[3]] : Object.keys(FILMER)) await spela(namn)
fs.rmSync(ARBETE, { recursive: true, force: true })
