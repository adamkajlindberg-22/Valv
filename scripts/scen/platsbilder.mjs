// Gör hemsida/hus/plats.webp och plats-liten.webp: varje rum i husets egen 3D-scen, sett från platsen där besökaren står på
// dator och på telefon, beskuret till rummets öppning. Hemsidan visar bilden i öppningen medan rummet hämtas, och tonar sedan
// över till det riktiga rummet. Kör om när ett rum har bakats om:
//   node scripts/scen/platsbilder.mjs <mapp>   ger plats.png och plats-liten.png, som sparas som webp i hemsida/hus
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')
const ut = process.argv[2]; if (!ut) { console.error('Ange mappen där bilderna ska sparas'); process.exit(1) }
const v = await createServer({ configFile: 'vite.hemsida.config.ts', mode: 'live', server: { port: 4198, host: '127.0.0.1' }, logLevel: 'error' }); await v.listen()
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 600 }, bypassCSP: true }); p.on('pageerror', (e) => console.log('SIDFEL', e.message))
await p.route('**/platsbilder', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>plats</title>' })); await p.goto('http://127.0.0.1:4198/platsbilder')
const data = await p.evaluate(async () => {
  const { Hus3D, RUM } = await import('/hus3d.ts'), ut = [], hus = [], X = 2   // X: ritas dubbelt så stort och skalas ner, så att kanterna blir mjuka
  for (const [w, h] of [[1600, 900], [390, 844]]) { const duk = document.createElement('canvas'); document.body.append(duk); const o = new Hus3D(duk, w < 700, true); o.mata(w, h, h); hus.push(o) }
  await hus[0].ladda(() => {}); for (const n of ['kvall', 'morgon']) hus[1].himmel.uniforms[n].value = hus[0].himmel.uniforms[n].value
  const o = hus[0], Mal = o.film.mal.constructor, kam = o.kam.clone()
  for (const [namn, h1, W, H] of [['plats', hus[0], 768, 441], ['plats-liten', hus[1], 576, 331]]) {
    const blad = document.createElement('canvas'); blad.width = W * 2; blad.height = H * 4; const g = blad.getContext('2d'); g.imageSmoothingQuality = 'high'
    const mal = new Mal(W * X, H * X, { type: 1015 }), tal = new Float32Array(W * H * X * X * 4), rad = new ImageData(W * X, H * X), mellan = document.createElement('canvas'); mellan.width = W * X; mellan.height = H * X
    for (let nr = 0; nr < 7; nr++) {
      const l = { kapitel: nr + 2, k: 0.1, till: nr + 2, s: 0, pekare: [0, 0] }
      for (const h of new Set([h1, o])) for (let n = 0; n < 2; n++) { h.forsta = true; h.rita(l, 6, 0.1) }   // forsta: kameran och ljuset hoppar direkt på plats
      const q = h1.kam.position, [b, h] = nr === 6 ? [5.8, 3.3] : [5.4, 3.1], c = nr === 6 ? [0, 10.2] : [(nr % 2 ? 1 : -1) * 2.83, Math.floor(nr / 2) * 3.4]
      kam.clearViewOffset(); kam.position.copy(q); kam.rotation.set(0, 0, 0); kam.updateMatrixWorld()
      const nara = q.z + 0.02, m = nara / q.z; kam.projectionMatrix.makePerspective((c[0] - b / 2 - q.x) * m, (c[0] + b / 2 - q.x) * m, (c[1] + h - q.y) * m, (c[1] - q.y) * m, nara, 60, kam.coordinateSystem); kam.projectionMatrixInverse.copy(kam.projectionMatrix).invert(); kam.near = nara; kam.far = 60
      o.spegel.av(); o.damm.visible = false; o.r.setRenderTarget(mal); o.r.clear(); o.r.render(o.scen, kam); o.r.readRenderTargetPixels(mal, 0, 0, W * X, H * X, tal); o.r.setRenderTarget(null)
      for (let y = 0; y < H * X; y++) for (let x = 0; x < W * X; x++) { const i = ((H * X - 1 - y) * W * X + x) * 4, j = (y * W * X + x) * 4; for (let k = 0; k < 3; k++) { const f = Math.min(1, Math.max(0, tal[i + k])); rad.data[j + k] = 255 * (f <= 0.0031308 ? f * 12.92 : 1.055 * f ** (1 / 2.4) - 0.055) + 0.5 } rad.data[j + 3] = 255 }
      mellan.getContext('2d').putImageData(rad, 0, 0); g.drawImage(mellan, (nr % 2) * W, Math.floor(nr / 2) * H, W, H); console.log(RUM[nr]); if (nr === 0) ut.push({ namn, q: q.toArray().map((x) => +x.toFixed(2)) })
    }
    ut.at(-1).bild = blad.toDataURL('image/png')
  }
  return ut
})
for (const d of data) { writeFileSync(`${ut}/${d.namn}.png`, Buffer.from(d.bild.split(',')[1], 'base64')); console.log(d.namn, d.q.join(' ')) }
await b.close(); await v.close()
