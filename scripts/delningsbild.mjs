// Gör förhandsbilden som visas när någon delar länken till hemsidan, 1200 × 630. Den sparas som public/delning.png
// och görs sedan om till public/delning.jpg, som är det hemsidan pekar på.
// Bygger på hemsidans egna delar: loggan, rubriken och huset med tända fönster.
// Kör: npm run build:hemsida && node scripts/delningsbild.mjs <adress till dist-hemsida>
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const adress = process.argv[2] ?? 'http://127.0.0.1:4195/index.html'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
await p.goto(adress)
await p.waitForTimeout(600)
await p.evaluate(() => {
  const logga = document.querySelector('.hs-huvud a svg').outerHTML
  const hus = document.querySelector('.hs-slut svg, .hs-hus-topp svg').outerHTML
  const stjarnor = document.querySelector('.hs-stjarnor')?.outerHTML ?? ''
  document.body.innerHTML = `
    <div class="hs-hero" style="position:relative;width:1200px;height:630px;overflow:hidden">
      ${stjarnor}
      <div style="position:absolute;inset:0;display:grid;grid-template-columns:600px 1fr;align-items:center;padding:0 0 0 72px">
        <div>
          <p style="display:flex;align-items:center;gap:12px;margin:0 0 40px">${logga.replace('class="size-9"', 'style="width:52px;height:52px"')}
            <span style="font-family:var(--font-serif);font-size:40px;font-weight:400;letter-spacing:.02em;color:#F4F3EF">Styrsam</span></p>
          <p style="font-family:var(--font-serif);font-size:60px;line-height:1.06;font-weight:300;letter-spacing:-.018em;color:#F4F3EF;margin:0">Enklare och tryggare styrelsearbete</p>
          <p style="font-size:24px;line-height:1.45;color:#BCC2D2;margin:28px 0 0">För bostadsrättsföreningens styrelse: fakturor, möten, protokoll och dokument på ett ställe. Bluffakturor stoppas innan någon betalar.</p>
        </div>
        <div style="align-self:end;justify-self:center;width:520px;margin-bottom:-6px">${hus}</div>
      </div>
    </div>`
  const svg = document.querySelector('.hs-hero > div > div:last-child svg')
  svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = '100%'; svg.style.height = 'auto'
  svg.querySelectorAll('.hus-f').forEach((f) => f.classList.add('tand'))
})
await p.waitForTimeout(300)
await p.screenshot({ path: 'public/delning.png' })
await b.close()
