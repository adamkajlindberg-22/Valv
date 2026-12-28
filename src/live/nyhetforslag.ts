import { useEffect, useRef, useState } from 'react'

// Styrelsens år lämnar över ett förslag till nyhet till sidan Från styrelsen.
export const NYHET_FORSLAG = 'valv-nyhet-forslag'
// Underhållsplanen lämnar över raden som styrelsen vill ta in offerter på.
export const OFFERT_FRAN = 'valv-offert-fran'
// Jämför offerter lämnar över en färdig fråga till Beslut mellan möten, som då öppnar formuläret direkt.
// och säger varifrån den kommer: 'offert' eller 'ansokan'.
export const FRAGA_FORSLAG = 'valv-fraga-forslag'
// Ett ärende eller en ansökan som ska visas direkt när sidan Ansökningar öppnas.
export const ANSOKAN_FRAN = 'valv-ansokan-fran'
export const visaAnsokan = (id: string) => { try { sessionStorage.setItem(ANSOKAN_FRAN, id) } catch { /* utan lagring visas listan */ } }

// En plats eller någon i kön som ska visas direkt när sidan Platser och kö öppnas. Läses en gång.
const PLATS_FRAN = 'valv-plats-fran'
export const visaPlats = (id: string) => { try { sessionStorage.setItem(PLATS_FRAN, id) } catch { /* utan lagring visas översikten */ } }
export function platsAttVisa(): string | null {
  try { const id = sessionStorage.getItem(PLATS_FRAN); sessionStorage.removeItem(PLATS_FRAN); return id } catch { return null }
}

// Sök lämnar över vad som ska stå i sökfältet på sidan man kommer till, så att raden man valde är den som syns.
let hitta: { sida: string; ord: string } | null = null
export const lamnaHitta = (sida: string, ord: string) => { hitta = { sida, ord } }
// Hämtar det som lämnades till sidan, en gång.
export function taHitta(sida: string): string | null {
  const ord = hitta?.sida === sida ? hitta.ord : null
  if (ord) hitta = null
  return ord
}
// Ger ordet när sidan öppnas, och rullar fram till rätt rubrik när raderna har hämtats.
export function useHitta(sida: string, rubrik: string, klar: boolean): string {
  const [ord] = useState(() => (hitta?.sida === sida ? hitta.ord : ''))
  const kvar = useRef(ord !== '')
  useEffect(() => { hitta = null }, [])
  useEffect(() => {
    if (!kvar.current || !klar) return
    kvar.current = false
    document.getElementById(rubrik)?.scrollIntoView({ block: 'start' })
  }, [klar, rubrik])
  return ord
}
