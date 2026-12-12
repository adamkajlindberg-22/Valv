// Tar hemsidans fyra skärmbilder ur appens visningsläge, så att bilderna alltid visar appen som den är.
// Kör: bygg appen, starta den (npx vite preview --outDir dist-live --port 4180) och sedan
//   node scripts/hemsida-bilder.mjs http://localhost:4180
// Bilderna hamnar i hemsida/bilder som png. Gör dem mindre med valfritt bildprogram innan de checkas in.
// Playwright är inte ett beroende i projektet. Skriptet använder den som finns installerad på datorn.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const bas = process.argv[2] ?? 'http://localhost:4180'
const ut = new URL('../hemsida/bilder/', import.meta.url).pathname
const b = await chromium.launch()
const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, colorScheme: 'light' })
const p = await c.newPage()
const vanta = (ms = 900) => p.waitForTimeout(ms)
await p.goto(bas + '/?visning#idag'); await vanta(2200)
// Raden om visningsläget hör inte till appen och döljs i bilderna.
await p.addStyleTag({ content: 'section[aria-label="Visningsläge"]{display:none !important}' })

await vanta(300)
await p.screenshot({ path: ut + 'idag.png' })

await p.evaluate(() => { location.hash = 'ekonomi' }); await vanta()
const sparrad = p.locator('ul.ark > li', { hasText: 'Spärrad' }).first()
await sparrad.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 150)); await vanta(400)
await p.screenshot({ path: ut + 'sparrad.png' })

await p.getByRole('tab', { name: /Att betala/ }).click(); await vanta(600)
await p.evaluate(() => window.scrollTo(0, 0)); await vanta(300)
await p.screenshot({ path: ut + 'betala.png' })
// Kontrollrapporten: sigillet överst, med uppställningen av fakturorna under.
await p.evaluate(() => { location.hash = 'kontroll' }); await vanta(1500)
const utslag = p.locator('[data-test="utslag"]').first()
await utslag.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 50)); await vanta(400)
await p.screenshot({ path: ut + 'kontroll.png' })
await b.close()
console.log('Fyra bilder sparade i hemsida/bilder')
