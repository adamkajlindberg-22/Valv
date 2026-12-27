// Sidorna i menyn hämtas för sig, så att Idag syns snabbt också på ett långsamt nät. När Idag är på plats hämtas
// resten i lugn och ro. Efter det byter man sida utan att vänta, även om nätet försvinner.
import { lazy, useState, type ComponentType } from 'react'

const kvar: (() => Promise<unknown>)[] = []
let vantar = 0   // sidor som någon har öppnat och väntar på just nu

export function lat<P extends object>(hamta: () => Promise<ComponentType<P>>): ComponentType<P> {
  let klar: ComponentType<P> | null = null
  let pagar: Promise<ComponentType<P>> | null = null
  const ta = () => (pagar ??= hamta().then((C) => (klar = C), (e) => { pagar = null; throw e }))
  kvar.push(ta)
  const Senare = lazy(() => { vantar++; return ta().then((C) => ({ default: C })).finally(() => { vantar-- }) })
  return function Lat(p: P) {
    const [Sida] = useState(() => klar ?? Senare)   // väljs en gång, så att sidan inte börjar om när hämtningen blir klar
    return <Sida {...p} />
  }
}

let startad = false
/** Hämtar alla sidor en i taget, och säger sedan till. Går någon inte att hämta försöker den igen när man öppnar sidan. */
export function hamtaResten(sedan?: () => void) {
  if (startad) return
  startad = true
  window.setTimeout(async () => { for (const f of kvar) await f().catch(() => {}); sedan?.() }, 1200)
}

// Har Styrsam publicerats på nytt medan sidan stod öppen finns inte de gamla filerna kvar. Då läses sidan om, högst en
// gång i minuten, och bara när någon väntar på en sida. Det som hämtas i bakgrunden får aldrig avbryta den som skriver.
if (typeof window !== 'undefined') addEventListener('vite:preloadError', () => {
  try {
    if (!vantar || !navigator.onLine || Date.now() - Number(sessionStorage.getItem('valv-omladdad') ?? 0) < 60000) return
    sessionStorage.setItem('valv-omladdad', String(Date.now())); location.reload()
  } catch { /* utan lagring visas felsidan, som har en knapp för att ladda om */ }
})
