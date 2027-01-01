// Håller reda på om Styrsam får svar. Allt appen hämtar och sparar går genom den här filen, så att ett enda besked
// kan säga att kontakten är borta, på alla sidor. Utan det ser en tom lista ut som att inget väntar.
import { useEffect, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react'
import { osparadeFormular } from '../formularvakt'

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

export function glomMissade() { senast = Date.now(); missade.clear(); andra() }
// Hela appen läses in på nytt utan att sidan laddas om, så att man blir kvar där man är.
export function hamtaIgen() { omgang++; missade.clear(); bild = { borta: false, omgang }; lyssnare.forEach((f) => f()) }
export const useOmgang = () => useSyncExternalStore(prenumerera, () => bild.omgang, () => 0)

// Flera i styrelsen arbetar samtidigt. Sidorna hämtas om i tysthet när något visar sig vara ändrat av en kollega, och när
// appen tas fram igen efter en stund. Det som visas står kvar under tiden. Har någon skrivit något som inte är sparat väntar
// omhämtningen tills det är sparat eller stängt, så att formuläret inte försvinner under händerna.
let ark = 0, senast = Date.now(), senastAndrat = 0, rort = 0, upptagen = false, vantar = false, inloggad = false
const arklyssnare = new Set<() => void>()
let visaBesked: ((text: string) => void) | null = null
export function hamtaOm(): boolean {
  if (upptagen) { vantar = true; return false }
  vantar = false; senast = Date.now(); ark++
  arklyssnare.forEach((f) => f())
  return true
}
export function sattUpptagen(b: boolean) {
  upptagen = b
  if (!b && vantar) setTimeout(() => { if (!upptagen && vantar) hamtaOm() })
}
export const sattBesked = (f: typeof visaBesked) => { visaBesked = f }
// Svaret säger om sidan hämtas om nu. Då syns beskedet också längst ned, för raden det gällde kan vara borta strax.
export function andratAvNagon(text?: string): boolean {
  if (!inloggad) return false
  // En gång för varje tryck, så att ett svar som upprepas aldrig kan få sidan att hämta om och om igen.
  if (rort <= senastAndrat) return !upptagen
  senastAndrat = Date.now()
  const nu = hamtaOm()
  if (nu && text) visaBesked?.(text)
  return nu
}
// Som useState(0), men räknar också upp när alla sidor ska hämtas om.
export function useVersion(): [number, Dispatch<SetStateAction<number>>] {
  const gemensam = useSyncExternalStore((f) => { arklyssnare.add(f); return () => { arklyssnare.delete(f) } }, () => ark, () => 0)
  const [egen, setEgen] = useState(0)
  return [egen + gemensam, setEgen]
}
export function startaOmhamtning() {
  const framme = () => { if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - senast > 60_000 && !osparadeFormular()) hamtaOm() }
  const rorde = () => { rort = Date.now() }
  inloggad = true
  addEventListener('click', rorde, true)
  addEventListener('keydown', rorde, true)
  document.addEventListener('visibilitychange', framme)
  addEventListener('focus', framme)
  return () => { inloggad = false; removeEventListener('click', rorde, true); removeEventListener('keydown', rorde, true); document.removeEventListener('visibilitychange', framme); removeEventListener('focus', framme) }
}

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
