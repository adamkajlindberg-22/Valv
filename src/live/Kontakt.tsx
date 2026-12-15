// Vart man vänder sig när något inte fungerar. Numret och adressen sätts vid bygget
// (VITE_KONTAKT_TELEFON och VITE_KONTAKT_EPOST), så att inget påhittat nummer står i appen.
// Saknas båda visas ingenting.
const TELEFON = (import.meta.env.VITE_KONTAKT_TELEFON as string | undefined)?.trim() || ''
const EPOST = (import.meta.env.VITE_KONTAKT_EPOST as string | undefined)?.trim() || ''
const TIDER = (import.meta.env.VITE_KONTAKT_TIDER as string | undefined)?.trim() || ''

export const harKontakt = () => !!(TELEFON || EPOST)
// En mening till ett meddelande, eller ingenting om inga kontaktuppgifter finns.
export const horAvDig = (nar: string) => TELEFON ? ` Ring ${TELEFON} ${nar}.` : EPOST ? ` Mejla ${EPOST} ${nar}.` : ''

export function Kontakt({ rubrik = 'Behöver du hjälp?' }: { rubrik?: string }) {
  if (!harKontakt()) return null
  return (
    <div className="mt-6">
      <p className="font-bold text-ink">{rubrik}</p>
      <ul className="mt-2 space-y-1">
        {TELEFON && (
          <li>Ring oss på{' '}
            <a href={`tel:${TELEFON.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-12 items-center whitespace-nowrap font-bold text-ink underline decoration-1 underline-offset-4">{TELEFON}</a>
            {TIDER && <span>, {TIDER}</span>}
          </li>
        )}
        {EPOST && (
          <li>Mejla{' '}
            <a href={`mailto:${EPOST}`} className="inline-flex min-h-12 items-center font-bold text-ink underline decoration-1 underline-offset-4">{EPOST}</a>
          </li>
        )}
      </ul>
    </div>
  )
}
