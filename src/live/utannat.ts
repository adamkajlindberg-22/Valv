/* Det som behövs när något händer och täckningen är borta. Appen sparas på enheten av public/sw.js, och här sparas
   uppgifterna på sidan Om något händer: jouren, vem man ringer och var saker sitter. Var nycklarna finns sparas aldrig.
   Kopian skrivs om varje gång appen öppnas med nätet uppe, och tas bort när man loggar ut. */
import { arVisning } from './klient'
import type { Handelseuppgift } from './data'

const NYCKEL = 'valv-om-nagot-hander', SPARAD = 'valv-appen-sparad'
export type Kopia = { foreningId: string; foreningNamn: string; jour: string; lista: Handelseuppgift[]; nar: string }

// Efter en utloggning sparas inget förrän någon har loggat in. En hämtning som redan var på väg kan annars lägga
// tillbaka uppgifterna på enheten strax efter att de togs bort.
let stangd = false
export const oppnaKopia = () => { stangd = false }
export function sparaKopia(k: Omit<Kopia, 'nar'>) {
  if (arVisning || stangd) return
  try { localStorage.setItem(NYCKEL, JSON.stringify({ ...k, lista: k.lista.filter((h) => h.typ !== 'nycklar'), nar: new Date().toISOString() })) } catch { /* utan lagring behövs nätet */ }
}
export function hamtaKopia(): Kopia | null {
  if (arVisning) return null
  try {
    const k = JSON.parse(localStorage.getItem(NYCKEL) ?? 'null') as Kopia | null
    return k && Array.isArray(k.lista) && typeof k.nar === 'string' ? k : null
  } catch { return null }
}
export const slangKopia = () => { stangd = true; try { localStorage.removeItem(NYCKEL) } catch { /* inget att städa */ } }

// Webbläsaren minns annars bara de första 250 hämtningarna, och då kan någon av appens filer missas när den sparas.
try { performance.setResourceTimingBufferSize(2000) } catch { /* då räcker det förvalda */ }

/* Sant först när både appen och uppgifterna finns på enheten, så att appen aldrig lovar mer än den kan hålla. */
export const lasbarUtanNat = () => {
  try { return !!localStorage.getItem(SPARAD) && !!navigator.serviceWorker?.controller && !!hamtaKopia() } catch { return false }
}

/* Anropas när alla sidor är hämtade. Automatiska tester sparar inget, utom kontrollen utannat.cjs som ber om det. */
export async function sparaAppen(fler: string[] = []) {
  if (arVisning || !('serviceWorker' in navigator)) return
  if (navigator.webdriver && !(window as { styrsamSparaAppen?: boolean }).styrsamSparaAppen) return
  try {
    const omrade = new URL('./', location.href).href
    const start = document.querySelector<HTMLScriptElement>('script[type=module][src*="assets/"]')?.src
    if (!start) return
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
      if ((e.data as { typ?: string })?.typ !== 'sparad') return
      try { if ((e.data as { klar?: boolean }).klar) localStorage.setItem(SPARAD, '1') } catch { /* då står det inget om det */ }
    })
    await navigator.serviceWorker.register('./sw.js', { scope: './' })
    const reg = await navigator.serviceWorker.ready
    const hamtade = performance.getEntriesByType('resource').map((r) => r.name.split('#')[0])
    const filer = [...new Set([start, ...hamtade, ...fler.map((f) => new URL(f, location.href).href)])]
      .filter((u) => u.startsWith(omrade) && (u.includes('/assets/') || /\/(tema|start|oppning)\.js$/.test(u)))
    reg.active?.postMessage({ typ: 'spara', filer, start: start.split('/').pop() })
  } catch { /* utan det här behövs nätet, som förut */ }
}
