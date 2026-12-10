// Språkvakten: kontrollerar att det användaren ser följer Styrsams regler.
// Körs med `npm run test:text` efter `npm run build`. Kräver Playwright med Chromium.
//
// Reglerna, ur huvuddokumentet:
//  - inga utropstecken
//  - aldrig orden dashboard, workflow, synka eller notifikation
//  - mässing används aldrig för text (för låg kontrast)
//  - knappar är minst 48 pixlar höga
//  - brödtext är minst 18 pixlar, hjälptext minst 16
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { preview } from 'vite'

const ROT = new URL('..', import.meta.url).pathname
const FORBJUDNA = /\b(dashboard|workflow|synk\w*|notifikation\w*)\b/i
const fel = []

// 1. Texterna i exempeldatan, även de som bara syns efter ett klick.
const data = readFileSync(join(ROT, 'src/data.ts'), 'utf8').replace(/\/\/.*$/gm, '')
for (const m of data.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
  const s = m[1] ?? m[2]
  if (s.includes('!')) fel.push(`data.ts: utropstecken i "${s.slice(0, 60)}"`)
  if (FORBJUDNA.test(s)) fel.push(`data.ts: förbjudet ord i "${s.slice(0, 60)}"`)
}

// 2. Förbjudna ord någonstans i källkoden för skärmarna.
const filer = ['src/ui.tsx', 'src/Shell.tsx', 'src/App.tsx', ...readdirSync(join(ROT, 'src/screens')).map((f) => 'src/screens/' + f), ...readdirSync(join(ROT, 'src/live'), { recursive: true }).map((f) => 'src/live/' + f).filter((f) => /\.tsx?$/.test(f))]
for (const f of filer) {
  readFileSync(join(ROT, f), 'utf8').split('\n').forEach((rad, i) => {
    if (FORBJUDNA.test(rad)) fel.push(`${f}:${i + 1}: förbjudet ord`)
  })
}

// 2b. Hemsidan: samma regler för texten som i appen.
{
  const hemsida = readFileSync(join(ROT, 'hemsida/index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ')
  if (hemsida.includes('!')) fel.push('hemsida/index.html: utropstecken')
  if (FORBJUDNA.test(hemsida)) fel.push('hemsida/index.html: förbjudet ord')
  if (/\bbank(en)?\b/i.test(hemsida.replace(/i banken|till banken|bankgiro\w*/gi, ''))) fel.push('hemsida/index.html: Styrsam får inte kallas bank')
}

// 3. Det som faktiskt visas, sida för sida, på dator och mobil.
let chromium
try {
  ;({ chromium } = createRequire(import.meta.url)('playwright'))
} catch {
  console.error('Playwright saknas. Installera med: npm i -D playwright && npx playwright install chromium')
  process.exit(2)
}
const server = await preview({ root: ROT, preview: { port: 0, open: false }, logLevel: 'silent' })
const bas = server.resolvedUrls.local[0]
const sidor = readFileSync(join(ROT, 'src/ui.tsx'), 'utf8').match(/const SIDOR = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1))

const webblasare = await chromium.launch()
for (const vy of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
  const sida = await webblasare.newPage({ viewport: vy })
  sida.on('pageerror', (e) => fel.push(`sidfel: ${e.message}`))
  for (const s of sidor) {
    await sida.goto(bas + '#' + s)
    await sida.waitForTimeout(700)
    const brott = await sida.evaluate(() => {
      const ut = []
      const prov = document.createElement('span')
      prov.style.color = 'var(--c-brass)'
      document.body.append(prov)
      const massingRgb = getComputedStyle(prov).color
      prov.remove()
      const synlig = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
      for (const e of document.querySelectorAll('body *')) {
        if (!synlig(e) || e.closest('svg, [aria-hidden="true"], .sr-only')) continue
        const egen = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()
        const etiketter = ['aria-label', 'title', 'placeholder', 'alt'].map((a) => e.getAttribute(a) || '').join(' ')
        const text = (egen + ' ' + etiketter).trim()
        if (!text) continue
        if (text.includes('!')) ut.push(`utropstecken: "${text.slice(0, 60)}"`)
        if (/\b(dashboard|workflow|synk\w*|notifikation\w*)\b/i.test(text)) ut.push(`förbjudet ord: "${text.slice(0, 60)}"`)
        const stil = getComputedStyle(e)
        if (egen && stil.color === massingRgb) ut.push(`mässing som textfärg: "${egen.slice(0, 40)}"`)
        if (egen && parseFloat(stil.fontSize) < 15.5) ut.push(`för liten text (${stil.fontSize}): "${egen.slice(0, 40)}"`)
        if ((e.tagName === 'BUTTON' || e.getAttribute('role') === 'button') && e.getBoundingClientRect().height < 47.5)
          ut.push(`knapp lägre än 48 px (${Math.round(e.getBoundingClientRect().height)}): "${text.slice(0, 40)}"`)
      }
      return [...new Set(ut)]
    })
    for (const b of brott) fel.push(`${vy.width} px, #${s}: ${b}`)
  }
  await sida.close()
}
await webblasare.close()
await new Promise((r) => server.httpServer.close(r))

const unika = [...new Set(fel)]
if (unika.length) {
  console.error(unika.join('\n'))
  console.error(`\n${unika.length} brott mot språk- och formreglerna.`)
  process.exit(1)
}
console.log(`Språkvakten: ${sidor.length} sidor på dator och mobil följer reglerna.`)
