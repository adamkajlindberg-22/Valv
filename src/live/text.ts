import { Fel } from './data'

// Små hjälpare för hur tal, datum och fel skrivs i det riktiga läget.
export const kr = (n: number) => n.toLocaleString('sv-SE') + ' kr'
export const dag = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })
export const datumMedAr = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })
export const felText = (e: unknown) => e instanceof Fel ? e.message : 'Valv fick inget svar. Kontrollera att du är uppkopplad och försök igen.'
// Hela dagar från i dag till ett datum. Samma dag är 0.
export const dagarTill = (iso: string) => {
  const idag = new Date(new Date().toISOString().slice(0, 10) + 'T12:00:00').getTime()
  return Math.round((new Date(iso.slice(0, 10) + 'T12:00:00').getTime() - idag) / 864e5)
}
export const dagarText = (n: number) => (n === 1 ? 'en dag' : `${n} dagar`)
