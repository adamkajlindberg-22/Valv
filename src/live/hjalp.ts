import type { ReactNode } from 'react'
import { filLank, type Dok, type LiveAvtal, type LiveBeslut } from './data'
import { dag, dagarText, dagarTill, datumMedAr, felText } from './text'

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
  ['arsredovisning', 'Årsredovisning'], ['energideklaration', 'Energideklaration'],
  ['ritning', 'Ritning, besiktning eller ombyggnad'], ['ansokan', 'Ansökan om andrahand eller medlemskap'], ['ovrigt', 'Annat'],
]
// Dokument som Styrsam gör av ett inspelat möte. De läggs inte in för hand och finns därför inte i listan ovan.
const FRAN_MOTEN: Record<string, string> = { motesutskrift: 'Utskrift av möte', protokollforslag: 'Förslag till protokoll' }
export const typnamn = (t: string) => DOKTYPER.find(([id]) => id === t.toLowerCase())?.[1] ?? FRAN_MOTEN[t.toLowerCase()] ?? t

// Hur länge varje sorts dokument sparas. Det är Styrsams förslag. Styrelsen bestämmer, och Styrsam raderar aldrig något själv.
export const SPARREGLER: Record<string, string> = {
  protokoll: 'Sparas så länge föreningen finns. Efter det första dygnet kan protokollet inte tas bort.',
  stadgar: 'Sparas så länge föreningen finns. De senaste stadgarna visas som gällande, och de gamla finns kvar.',
  arsredovisning: 'Sparas så länge föreningen finns. Efter det första dygnet kan den inte tas bort.',
  avtal: 'Spara avtalet i minst sju år efter att det har gått ut. Fakturor och betalningar enligt avtalet ska sparas så länge.',
  forsakring: 'Det senaste försäkringsbrevet visas som gällande. Spara gärna de gamla, eftersom en skada kan upptäckas långt senare.',
  energideklaration: 'En energideklaration gäller i tio år. Den senaste visas som gällande.',
  ritning: 'Ritningar, besiktningar och beslut om ombyggnad hör till huset och sparas så länge föreningen finns.',
  ansokan: 'Innehåller personuppgifter. Styrsam föreslår att den gallras två år efter datumet. Beslutet står kvar i protokollet.',
  motesutskrift: 'Skrivet av AI från ett inspelat möte. Granska innan ni använder den. Den kan innehålla fel och är inget protokoll. Styrsam föreslår att den gallras när protokollet är justerat.',
  protokollforslag: 'Skrivet av AI från ett inspelat möte. Granska innan ni använder det. Protokollet är det som gäller. Styrsam föreslår att förslaget gallras när protokollet är justerat.',
  ovrigt: 'Bestäm själva hur länge. Ta bort det som innehåller personuppgifter när det inte längre behövs.',
}
export const sparregel = (t: string) => SPARREGLER[t.toLowerCase()] ?? SPARREGLER.ovrigt

// Samma regel som i databasen: protokoll, stadgar och årsredovisningar kan bara kastas det första dygnet.
export const skyddadTyp = (t: string) => ['protokoll', 'stadgar', 'arsredovisning'].includes(t.toLowerCase())
export const farKastas = (d: Dok) => !skyddadTyp(d.typ) || Date.now() - new Date(d.uppladdad).getTime() < 24 * 3600 * 1000

// Ansökningar om andrahand och medlemskap föreslås för gallring två år efter datumet.
export const GALLRA_AR = 2
export const kanGallras = (d: Dok) => {
  if (d.borttagen || d.typ.toLowerCase() !== 'ansokan') return false
  const fran = new Date((d.datum ?? d.uppladdad.slice(0, 10)) + 'T12:00:00')
  fran.setFullYear(fran.getFullYear() + GALLRA_AR)
  return fran.getTime() <= Date.now()
}

// Av stadgar, försäkringsbrev och energideklarationer gäller det senaste. Det avgörs av datumet på dokumentet,
// annars av när det lades in.
const ETT_GALLER = ['stadgar', 'forsakring', 'energideklaration']
export function gallande(dok: Dok[]): Map<string, boolean> {
  const svar = new Map<string, boolean>()
  for (const typ of ETT_GALLER) {
    const av = dok.filter((d) => !d.borttagen && d.typ.toLowerCase() === typ)
      .sort((a, b) => (b.datum ?? b.uppladdad).localeCompare(a.datum ?? a.uppladdad))
    av.forEach((d, i) => svar.set(d.id, i === 0))
  }
  return svar
}

// Hur det ser ut med uppsägningen, så som man säger det.
export const uppsagningText = (a: LiveAvtal) => {
  if (!a.sagUppSenast) return a.slut ? `Löper ut ${datumMedAr(a.slut)}.` : 'Inget slutdatum är inskrivet.'
  const d = dagarTill(a.sagUppSenast)
  if (d < 0) return `Sista dagen att säga upp var ${dag(a.sagUppSenast)}. Har avtalet automatisk förlängning löper det nu vidare.`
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

export type Uppgift = { id: string; titel: string; text: ReactNode; knapp: string; sida: string; varning?: boolean; egen?: boolean; flik?: 'attestera' | 'betala'; faktura?: string; mote?: string; ansokan?: string; plats?: string }

// Bankgirot skrivs med bindestreck. Bara siffror går också bra, Styrsam sätter in strecket.
export const bankgiroForm = (v: string) => {
  const d = v.replace(/\D/g, '')
  if (d.length === 7) return `${d.slice(0, 3)}-${d.slice(3)}`
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`
  return v.trim()
}

// Text som ska in i ett utskrivet dokument.
export const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
