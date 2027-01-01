import { useEffect, useRef } from 'react'

/* Text som någon håller på att skriva ligger kvar på enheten om något avbryter: telefonen ringer, sidan laddas om
   eller inloggningen hinner gå ut. Utkastet hör till den som är inloggad, försvinner när texten är sparad, när man
   loggar ut och senast efter en vecka. Det skickas aldrig någonstans.
   Sidorna utan inloggning använder flikens eget minne, som töms när fliken stängs. I visningsläget sparas inget. */
const FORLED = 'valv-utkast:'
const LIVSTID = 7 * 864e5
const visning = typeof location !== 'undefined' && new URLSearchParams(location.search).has('visning')
const minne = new Map<string, string>()
let agare = ''
let aktiva = 0
export const harUtkast = () => aktiva > 0   // något som skrivs just nu ligger kvar som utkast
let omgang = 0   // räknas upp vid utloggning, så att en sida som stängs efteråt inte sparar igen

const lager = () => (agare ? localStorage : sessionStorage)
const namn = (nyckel: string) => `${FORLED}${agare}:${nyckel}`
const las = (k: string) => { try { return visning ? minne.get(k) ?? null : lager().getItem(k) } catch { return null } }
const skriv = (k: string, v: string) => { try { if (visning) minne.set(k, v); else lager().setItem(k, v) } catch { /* utan lagring finns bara texten på sidan */ } }
const bort = (k: string) => { try { if (visning) minne.delete(k); else lager().removeItem(k) } catch { /* inget att ta bort */ } }

/* Vems utkast det gäller. Anropas när någon har loggat in, och städar samtidigt bort det som är för gammalt. */
export function sattUtkastagare(id: string) {
  if (agare === id) return
  agare = id
  if (visning) return
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(FORLED)) continue
      const nar = (JSON.parse(localStorage.getItem(k) ?? '{}') as { nar?: number }).nar ?? 0
      if (Date.now() - nar > LIVSTID) localStorage.removeItem(k)
    }
  } catch { /* utan lagring finns inget att städa */ }
}

/* När man själv loggar ut ska inget ligga kvar, till exempel på en lånad dator. */
export function rensaUtkast() {
  omgang++
  agare = ''
  minne.clear()
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(FORLED)) localStorage.removeItem(k) } catch { /* inget att städa */ }
}

export function hamtaUtkast<T>(nyckel: string): T | null {
  const rad = las(namn(nyckel))
  if (!rad) return null
  try {
    const { nar, varde } = JSON.parse(rad) as { nar: number; varde: T }
    if (Date.now() - nar <= LIVSTID) return varde
  } catch { /* oläsligt utkast tas bort */ }
  bort(namn(nyckel))
  return null
}

/* Ett färdigt utkast från en annan sida, till exempel frågan till styrelsen från jämförelsen av offerter. */
export function sparaUtkast(nyckel: string, varde: unknown) {
  skriv(namn(nyckel), JSON.stringify({ nar: Date.now(), varde }))
}

/* Sparar värdet medan man skriver. Svaret är en funktion som tar bort utkastet, när texten är sparad på riktigt
   eller när man väljer att inte behålla den. */
export function useUtkast<T>(nyckel: string, varde: T, skrivet: boolean): () => void {
  const k = namn(nyckel)
  const nu = useRef({ k, varde, skrivet })
  const stoppad = useRef(false)
  const min = useRef(omgang)
  const rad = JSON.stringify(varde)
  useEffect(() => { if (!skrivet) return; aktiva++; return () => { aktiva-- } }, [skrivet])
  useEffect(() => {
    nu.current = { k, varde, skrivet }
    if (!skrivet) { stoppad.current = false; bort(k); return }
    if (stoppad.current) return
    const t = setTimeout(() => { if (!stoppad.current && min.current === omgang) skriv(k, JSON.stringify({ nar: Date.now(), varde })) }, 400)
    return () => clearTimeout(t)
  }, [k, rad, skrivet])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Det sista hinner med även om sidan stängs mitt i ett ord.
    const nuGenast = () => {
      const n = nu.current
      if (n.skrivet && !stoppad.current && min.current === omgang) skriv(n.k, JSON.stringify({ nar: Date.now(), varde: n.varde }))
    }
    addEventListener('pagehide', nuGenast)
    document.addEventListener('visibilitychange', nuGenast)
    return () => { removeEventListener('pagehide', nuGenast); document.removeEventListener('visibilitychange', nuGenast); nuGenast() }
  }, [])
  return () => { stoppad.current = true; bort(nu.current.k) }
}
