import { Fel, lokalIdag } from './data'

// Små hjälpare för hur tal, datum och fel skrivs i det riktiga läget.
export const kr = (n: number) => n.toLocaleString('sv-SE', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr'
// Ett datum (ÅÅÅÅ-MM-DD) visas som det står. En tidpunkt visas som dagen i Sverige.
const tidpunkt = (iso: string) => new Date(iso.length > 10 ? iso : iso + 'T12:00:00')
const sv = { timeZone: 'Europe/Stockholm' } as const
export const dag = (iso: string) => tidpunkt(iso).toLocaleDateString('sv-SE', { ...sv, day: 'numeric', month: 'long' })
export const datumMedAr = (iso: string) => tidpunkt(iso).toLocaleDateString('sv-SE', { ...sv, day: 'numeric', month: 'long', year: 'numeric' })
// En tidpunkt som ÅÅÅÅ-MM-DD i Sverige, för att räkna dagar.
export const svDatum = (iso: string) => iso.length > 10 ? new Date(iso).toLocaleDateString('sv-SE', sv) : iso
export const felText = (e: unknown) => e instanceof Fel ? e.message : 'Styrsam fick inget svar. Kontrollera att du är uppkopplad och försök igen.'
// Hela dagar från i dag till ett datum. Samma dag är 0.
export const dagarTill = (iso: string) => {
  const idag = new Date(lokalIdag() + 'T12:00:00').getTime()
  return Math.round((new Date(svDatum(iso) + 'T12:00:00').getTime() - idag) / 864e5)
}
export const dagarText = (n: number) => (n === 1 ? 'en dag' : `${n} dagar`)

// Klockslag skrivs med punkt, 18.30, på alla sidor och i kallelserna.
export const klockan = (tid: string) => tid.replace(':', '.')
// En tidpunkt med dag och klockslag: 20 december klockan 18.12.
export const dagOchTid = (iso: string) =>
  `${dag(iso)} klockan ${klockan(new Date(iso).toLocaleTimeString('sv-SE', { ...sv, hour: '2-digit', minute: '2-digit' }))}`
// Telefonnummer hålls ihop, så att de aldrig bryts mitt i mellan två rader.
export const ihop = (text: string) => text.replace(/\b0\d{1,3}-[\d ]{5,}\d/g, (nr) => nr.replace(/ /g, '\u00a0'))
