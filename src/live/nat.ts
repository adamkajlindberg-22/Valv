// Håller reda på om Styrsam får svar. Allt appen hämtar och sparar går genom den här filen, så att ett enda besked
// kan säga att kontakten är borta, på alla sidor. Utan det ser en tom lista ut som att inget väntar.
import { useEffect, useState, useSyncExternalStore } from 'react'

const missade = new Map<string, boolean>()   // adressen, och om det var en hämtning
let omgang = 0
let bild = { borta: false, omgang: 0 }
const lyssnare = new Set<() => void>()
const andra = () => {
  const borta = missade.size > 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)
  if (borta === bild.borta && omgang === bild.omgang) return
  bild = { borta, omgang }
  lyssnare.forEach((f) => f())
}
const prenumerera = (f: () => void) => { lyssnare.add(f); return () => { lyssnare.delete(f) } }
if (typeof window !== 'undefined') { addEventListener('online', andra); addEventListener('offline', andra) }

export function vaktad(hamta: typeof fetch): typeof fetch {
  return async (input, init) => {
    const adress = input instanceof Request ? input.url : String(input)
    const metod = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    // Filer och utskrifter har egna besked och kan ta lång tid.
    const foljs = /\/(rest|auth)\/v1\//.test(adress)
    try {
      const svar = await hamta(input, init)
      if (foljs) {
        // Ett fel på något man skickar har en egen förklaring på sidan. Här räknas bara det som inte gick att hämta.
        if (svar.status >= 500 && metod === 'GET') missade.set(adress, true)
        else { missade.delete(adress); missade.forEach((get, a) => { if (!get) missade.delete(a) }) }
        andra()
      }
      return svar
    } catch (e) {
      if (foljs && (e as Error)?.name !== 'AbortError') { missade.set(adress, metod === 'GET'); andra() }
      throw e
    }
  }
}

export function glomMissade() { missade.clear(); andra() }
// Hela appen läses in på nytt utan att sidan laddas om, så att man blir kvar där man är.
export function hamtaIgen() { omgang++; missade.clear(); bild = { borta: false, omgang }; lyssnare.forEach((f) => f()) }
export const useOmgang = () => useSyncExternalStore(prenumerera, () => bild.omgang, () => 0)

// Sant först när kontakten har varit borta en stund. Ett enstaka avbrott rättar sig oftast själv.
export function useBorta() {
  const borta = useSyncExternalStore(prenumerera, () => bild.borta, () => false)
  const [visas, setVisas] = useState(false)
  useEffect(() => {
    if (!borta) { setVisas(false); return }
    const id = window.setTimeout(() => setVisas(true), 1200)
    return () => clearTimeout(id)
  }, [borta])
  return visas
}
