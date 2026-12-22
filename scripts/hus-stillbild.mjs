// Fotograferar huset som det ser ut överst på hemsidan, utan text, till bilderna som visas innan huset i tre
// dimensioner är hämtat, och till huset i appen. Körs mot en byggd hemsida (npm run build:hemsida, sedan en lokal server).
//   node scripts/hus-stillbild.mjs <adress> <ut.png> <bredd> <höjd> <täthet>
// Ljusstakarna i fönstren tänds bara i advent, så datumet sätts till oktober.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const [adress, ut, bredd, hojd, tathet = '1'] = process.argv.slice(2)
if (!hojd) { console.error('Ange adress, fil, bredd och höjd'); process.exit(1) }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await (await b.newContext({ viewport: { width: +bredd, height: +hojd }, deviceScaleFactor: +tathet })).newPage()
await p.addInitScript(() => { const D = Date; const nu = new D(2026, 9, 15, 20).getTime(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [nu])) } } })
await p.goto(`${adress}?hem&resa=3d`)
await p.waitForFunction(() => document.documentElement.dataset.hus === 'klart', null, { timeout: 90000 })
await p.addStyleTag({ content: 'body *{visibility:hidden!important} body canvas{visibility:visible!important}' })
await p.waitForTimeout(12000)
await p.screenshot({ path: ut })
await b.close()
