import { Fel, lokalIdag } from './data'
import { TAPPAD } from './sparnyckel'

// Små hjälpare för hur tal, datum och fel skrivs i det riktiga läget.
export const kr = (n: number) => n.toLocaleString('sv-SE', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\u00a0kr'
// Ett datum (ÅÅÅÅ-MM-DD) visas som det står. En tidpunkt visas som dagen i Sverige.
const tidpunkt = (iso: string) => new Date(iso.length > 10 ? iso : iso + 'T12:00:00Z')
const sv = { timeZone: 'Europe/Stockholm' } as const
export const dag = (iso: string) => tidpunkt(iso).toLocaleDateString('sv-SE', { ...sv, day: 'numeric', month: 'long' })
export const datumMedAr = (iso: string) => tidpunkt(iso).toLocaleDateString('sv-SE', { ...sv, day: 'numeric', month: 'long', year: 'numeric' })
// Samma datum för löpande text på skärmen: dagen och månaden hålls ihop, så att ”1 januari” inte delas mellan två rader.
// Används inte i det som sparas, söks eller skickas, eftersom mellanslaget är ett annat tecken.
export const dagIhop = (iso: string) => dag(iso).replace(' ', '\u00a0')
export const datumIhop = (iso: string) => datumMedAr(iso).replace(' ', '\u00a0')
// En tidpunkt som ÅÅÅÅ-MM-DD i Sverige, för att räkna dagar.
export const svDatum = (iso: string) => iso.length > 10 ? new Date(iso).toLocaleDateString('sv-SE', sv) : iso
export const INGET_SVAR = 'Styrsam fick inget svar. Kontrollera att du är uppkopplad och försök igen.'
// Kom sparningen kanske fram ändå ska ingen behöva undra om det är farligt att trycka igen, se sparnyckel.ts.
export const felText = (e: unknown) => e instanceof Fel ? e.message
  : String((e as Error | null)?.message).includes(TAPPAD) ? `${INGET_SVAR} Inget görs två gånger om du trycker igen.` : INGET_SVAR
// Hela dagar från i dag till ett datum. Samma dag är 0.
export const dagarTill = (iso: string) => {
  const idag = new Date(lokalIdag() + 'T12:00:00').getTime()
  return Math.round((new Date(svDatum(iso) + 'T12:00:00').getTime() - idag) / 864e5)
}
// Upp till ett år räknas i dagar. Längre fram än så är år och månader lättare att förstå än 1 014 dagar.
export const dagarText = (n: number) => {
  if (n < 365) return n === 1 ? 'en dag' : `${n} dagar`
  const manader = Math.round(n / 30.4375), ar = Math.floor(manader / 12), rest = manader % 12
  return `${ar === 1 ? 'ett år' : `${ar} år`}${rest === 0 ? '' : ` och ${rest === 1 ? 'en månad' : `${rest} månader`}`}`
}

// Klockslag skrivs med punkt, 18.30, på alla sidor och i kallelserna.
export const klockan = (tid: string) => tid.replace(':', '.')
// En tidpunkt med dag och klockslag: 20 december klockan 18.12.
export const dagOchTid = (iso: string) =>
  `${dag(iso)} klockan ${klockan(new Date(iso).toLocaleTimeString('sv-SE', { ...sv, hour: '2-digit', minute: '2-digit' }))}`
// Telefonnummer hålls ihop, så att de aldrig bryts mitt i mellan två rader.
// Belopp som någon har skrivit själv, 12 000 kr, hålls också ihop.
export const ihopBelopp = (text: string) => text.replace(/\d[\d \u00a0]*(kr|kronor)\b/g, (b) => b.replace(/ /g, '\u00a0'))
// Dagen hålls ihop med månaden, och talet med ordet procent, i löpande text.
export const ihopTal = (text: string) => ihopBelopp(text).replace(/(\d) (?=januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december|procent)/g, '$1\u00a0')
export const ihop = (text: string) => text.replace(/\b0\d{1,3}-[\d ]{5,}\d/g, (nr) => nr.replace(/ /g, '\u00a0'))

// En uppräkning i löpande text: a, b och c.
export const uppraknat = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`)

// Liten begynnelsebokstav mitt i en mening. En förkortning, till exempel LED eller OVK, behåller sina stora bokstäver.
export const gemen = (text: string) => (/^\p{Lu}[\p{Lu}\d]/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1))

// De sex tecken medlemmen ser i sitt kvitto och styrelsen i listan.
export const arendeNr = (id: string) => id.replace(/-/g, '').slice(0, 6).toUpperCase()
