// Gör förhandsbilden som visas när någon delar länken till hemsidan, 1200 × 630.
// Huset i genomskärning är en stillbild ur scripts/scen (stillbilder.py … delning). Här läggs loggan och rubriken på.
// Kör: npm run build:hemsida && (cd dist-hemsida && python3 -m http.server 4195) och sedan
//      node scripts/delningsbild.mjs <stillbilden delning.png> <adress till dist-hemsida>
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')

const [bild, adress = 'http://127.0.0.1:4195/index.html'] = process.argv.slice(2)
if (!bild) { console.error('Ange stillbilden: node scripts/delningsbild.mjs delning.png'); process.exit(1) }
const data = `data:image/png;base64,${readFileSync(bild).toString('base64')}`
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce', bypassCSP: true })
await p.goto(adress)
await p.waitForTimeout(600)
await p.evaluate((data) => {
  const logga = document.querySelector('.hs-huvud a svg').outerHTML
  document.body.innerHTML = `
    <div style="position:relative;width:1200px;height:630px;overflow:hidden;background:#0B1020">
      <img src="${data}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
      <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgb(11 16 32 / .88) 24%,rgb(11 16 32 / .5) 46%,transparent 62%)"></div>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding-left:68px;width:560px;box-sizing:border-box">
        <p style="display:flex;align-items:center;gap:12px;margin:0 0 40px">${logga.replace('class="size-9"', 'style="width:52px;height:52px"')}
          <span style="font-family:var(--font-serif);font-size:40px;font-weight:400;letter-spacing:.02em;color:#F4F3EF">Styrsam</span></p>
        <p style="font-family:var(--font-serif);font-size:58px;line-height:1.06;font-weight:300;letter-spacing:-.018em;color:#F4F3EF;margin:0">Enklare och tryggare styrelsearbete</p>
        <p style="font-size:23px;line-height:1.45;color:#D5D9E4;margin:26px 0 0">Fakturor, möten, protokoll och dokument på ett ställe, för föreningens styrelse.</p>
      </div>
    </div>`
}, data)
await p.waitForTimeout(400)
await p.screenshot({ path: 'public/delning.jpg', type: 'jpeg', quality: 86 })
await b.close()
