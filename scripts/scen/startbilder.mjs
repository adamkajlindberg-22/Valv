// Gör hemsida/hus/hem-bred.webp och hem-hog.webp: huset i husets egen 3D-scen, som det står överst på hemsidan. Bilden syns
// medan 3D-huset hämtas. Den är större än skärmen åt alla håll, och reglerna för .resa-bild i hemsida.css lägger den så att
// huset står på samma plats och är lika stort som i 3D i varje fönster. Ändras plats(0) eller VYER[0] i hus3d.ts måste båda göras om.
//   node scripts/scen/startbilder.mjs <mapp>   ger hem-bred.png och hem-hog.png, som sparas som webp i hemsida/hus
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')
const ut = process.argv[2]; if (!ut) { console.error('Ange mappen där bilderna ska sparas'); process.exit(1) }
const v = await createServer({ configFile: 'vite.hemsida.config.ts', mode: 'live', server: { port: 4198, host: '127.0.0.1' }, logLevel: 'error' }); await v.listen()
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 600 }, bypassCSP: true }); p.on('pageerror', (e) => console.log('SIDFEL', e.message))
await p.addInitScript(() => { const D = Date, nu = new D(2026, 9, 15, 20).getTime(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [nu])) } } })   // ljusstakarna i fönstren tänds bara i advent
await p.route('**/platsbilder', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>plats</title>' })); await p.goto('http://127.0.0.1:4198/platsbilder')
const data = await p.evaluate(async () => {
  const { Hus3D } = await import('/hus3d.ts'), ut = []
  // b och h: fönstret bilden räknas för. over och under: hur mycket mer som ritas, i andelar av h. x: husets plats i sidled. a: fönstret som kanternas mörkning räknas för.
  for (const m of [{ namn: 'hem-bred', b: 3360, h: 1200, over: 0.15, under: 0.2, x: 0.71, a: 1.8 }, { namn: 'hem-hog', b: 1500, h: 1500, over: 0, under: 0.2, x: 0.5, a: 0.5 }]) {
    const duk = document.createElement('canvas'); document.body.append(duk); const o = new Hus3D(duk, false, true), hel = Math.round(m.h * (1 + m.over + m.under))
    o.mata(m.b, m.h, m.h); if (m.namn === 'hem-hog') o.smal = true
    o.hojd = hel; o.storlek(); o.hojd = m.h; o.kam.aspect = m.b / m.h; o.manen()
    const satt = o.kam.setViewOffset.bind(o.kam); o.kam.setViewOffset = (b, h, x, y) => satt(b, h, x, y - m.over * m.h, m.b, hel)
    const s = o.film.slut, k = 1 + m.over + m.under, bred = m.b / m.h
    s.fragmentShader = s.fragmentShader.replace('(u-.5)*vec2(min(1.,yta.x/yta.y*.62),1.)', `vec2(${m.x}+(u.x-${m.x})*${(bred / m.a).toFixed(4)}-.5,(u.y*${k.toFixed(4)}-${m.under.toFixed(4)})-.5)*vec2(${Math.min(1, m.a * 0.62).toFixed(4)},1.)`); s.needsUpdate = true
    await o.ladda(() => {})
    const l = { kapitel: 0, k: 0, till: 0, s: 0, pekare: [0, 0] }
    for (let n = 0; n < 6; n++) { o.forsta = true; o.rita(l, 12 + n * 1.5, 0.1) }
    ut.push({ namn: m.namn, bild: duk.toDataURL('image/png') }); console.log(m.namn, duk.width, duk.height); o.stang(); duk.remove()
  }
  return ut
})
for (const d of data) writeFileSync(`${ut}/${d.namn}.png`, Buffer.from(d.bild.split(',')[1], 'base64'))
await b.close(); await v.close()
