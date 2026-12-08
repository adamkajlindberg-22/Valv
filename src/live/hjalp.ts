import type { ReactNode } from 'react'
import { filLank, type LiveAvtal, type LiveBeslut } from './data'
import { dag, dagarText, dagarTill, felText } from './text'

// Filen öppnas i en ny flik med en länk som gäller i fem minuter. Fliken öppnas direkt vid klicket,
// annars stoppar webbläsaren den, och får sedan adressen när länken är klar.
export async function oppnaFil(vag: string, meddela: (t: string) => void) {
  const flik = window.open('', '_blank')
  try {
    const url = await filLank(vag)
    if (flik) flik.location.href = url
    else location.href = url
  } catch (e) {
    flik?.close()
    meddela(felText(e))
  }
}

export const DOKTYPER: [string, string][] = [
  ['protokoll', 'Protokoll'], ['avtal', 'Avtal'], ['stadgar', 'Stadgar'], ['forsakring', 'Försäkring'],
  ['arsredovisning', 'Årsredovisning'], ['energideklaration', 'Energideklaration'], ['ovrigt', 'Annat'],
]
export const typnamn = (t: string) => DOKTYPER.find(([id]) => id === t.toLowerCase())?.[1] ?? t

// Hur det ser ut med uppsägningen, så som man säger det.
export const uppsagningText = (a: LiveAvtal) => {
  if (!a.sagUppSenast) return a.slut ? `Löper ut ${dag(a.slut)}.` : 'Inget slutdatum är inskrivet.'
  const d = dagarTill(a.sagUppSenast)
  if (d < 0) return `Sista dagen att säga upp var ${dag(a.sagUppSenast)}. Avtalet förlängs om det inte redan är uppsagt.`
  if (d === 0) return 'Sista dagen att säga upp är i dag.'
  return `Säg upp senast ${dag(a.sagUppSenast)}, om ${dagarText(d)}.`
}

export const uppfoljText = (b: LiveBeslut) => {
  if (!b.uppfoljning) return 'Inget datum för uppföljning.'
  const d = dagarTill(b.uppfoljning)
  if (d < 0) return `Skulle följas upp ${dag(b.uppfoljning)}.`
  if (d === 0) return 'Följs upp i dag.'
  return `Följs upp ${dag(b.uppfoljning)}.`
}

export type Uppgift = { id: string; titel: string; text: ReactNode; knapp: string; sida: string; varning?: boolean }
