import { useId, useState } from 'react'
import { Etikett, Ikon, inmatning, Knapp, useApp } from '../ui'
import { bjudIn } from './data'
import { horAvDig } from './Kontakt'
import { felText } from './text'

// Hela styrelsen bjuds in på en gång. Varje person får en egen länk som bara fungerar med sin e-postadress,
// så att länkarna kan skickas i ett gemensamt mejl utan att någon kan ta en annans plats.

export const ROLLNAMN: Record<string, string> = {
  ordforande: 'Ordförande', sekreterare: 'Sekreterare', kassor: 'Kassör', ledamot: 'Ledamot', suppleant: 'Suppleant',
  revisor: 'Revisor', forvaltare: 'Förvaltare', valberedning: 'Valberedning',
}
const rollnamn = (r: string) => ROLLNAMN[r] ?? 'Ledamot'
const VAL = ['ordforande', 'kassor', 'sekreterare', 'ledamot', 'suppleant', 'revisor']
const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type NyLank = { nyckel: string; roll: string; epost: string }
export const inbjudanLank = (nyckel: string) => `${location.origin}${location.pathname}?inbjudan=${nyckel}`

type Rad = { id: number; roll: string; epost: string; fel: string }
let radNr = 0
const ny = (roll: string): Rad => ({ id: radNr++, roll, epost: '', fel: '' })

// En ny styrelse får en rad för varje vanligt uppdrag. Uppdrag som redan finns tas bort ur förslaget,
// och en styrelse som redan är igång börjar med en enda rad.
export function forslag(finns: string[]): string[] {
  if (finns.filter((r) => r !== 'revisor').length >= 3) return ['ledamot']
  const rader = ['ordforande', 'kassor', 'sekreterare', 'ledamot', 'ledamot', 'suppleant']
  for (const r of ['ordforande', 'kassor', 'sekreterare']) if (finns.includes(r)) rader.splice(rader.indexOf(r), 1)
  return rader
}

export function BjudInStyrelsen({ foreningId, finns, klar }: { foreningId: string; finns: string[]; klar: (nya: NyLank[]) => void }) {
  const { meddelaFel } = useApp()
  const [rader, setRader] = useState<Rad[]>(() => forslag(finns).map(ny))
  const [fel, setFel] = useState('')
  const [skapar, setSkapar] = useState(false)
  const formId = useId()

  const andra = (id: number, del: Partial<Rad>) => setRader((rs) => rs.map((r) => r.id === id ? { ...r, ...del } : r))
  const ifyllda = rader.filter((r) => r.epost.trim())

  const skapa = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel('')
    if (ifyllda.length === 0) { setFel('Skriv minst en e-postadress. Tomma rader hoppas över.'); return }
    const sedda = new Set<string>()
    let forstaFel: number | null = null
    const granskade = rader.map((r) => {
      const adress = r.epost.trim().toLowerCase()
      if (!adress) return { ...r, fel: '' }
      const f = !EPOST.test(adress) ? 'Det här ser inte ut som en e-postadress.'
        : sedda.has(`${adress}|${r.roll}`) ? 'Samma adress och uppdrag står redan på en annan rad.' : ''
      sedda.add(`${adress}|${r.roll}`)
      if (f && forstaFel === null) forstaFel = r.id
      return { ...r, fel: f }
    })
    setRader(granskade)
    if (forstaFel !== null) {
      setFel('Rätta raderna som är markerade.')
      document.getElementById(`${formId}-epost-${forstaFel}`)?.focus()
      return
    }
    setSkapar(true)
    const klara: NyLank[] = []
    const kvar: Rad[] = []
    for (const r of granskade.filter((x) => x.epost.trim())) {
      try {
        const nyckel = await bjudIn(foreningId, r.roll, r.epost.trim())
        klara.push({ nyckel, roll: r.roll, epost: r.epost.trim().toLowerCase() })
      } catch (err) {
        kvar.push({ ...r, fel: felText(err) })
      }
    }
    setSkapar(false)
    if (kvar.length > 0) {
      setRader(kvar)
      meddelaFel(klara.length > 0
        ? `${klara.length === 1 ? 'En inbjudan är skapad' : `${klara.length} inbjudningar är skapade`}, men ${kvar.length === 1 ? 'en gick' : `${kvar.length} gick`} inte. ${kvar.length === 1 ? 'Den står' : 'De står'} kvar i formuläret.`
        : 'Inbjudningarna kunde inte skapas. Försök igen om en stund.')
    }
    if (klara.length > 0) klar(klara)
  }

  return (
    <form onSubmit={skapa} noValidate className="mt-4" data-test="bjud-in-styrelsen">
      <p className="max-w-prose text-muted">Skriv e-postadressen till var och en. Rader du lämnar tomma hoppas över, och du kan bjuda in fler senare.</p>
      <ol className="mt-5 space-y-3">
        {rader.map((r, i) => (
          <li key={r.id} className={`rounded-card border bg-card p-4 ${r.fel ? 'border-err' : 'border-line'}`}>
            <fieldset className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-end">
              <legend className="sr-only">Person {i + 1}</legend>
              <label className="block">
                <span className="mb-1 block text-help font-bold">Uppdrag</span>
                <select className={inmatning} value={r.roll} onChange={(e) => andra(r.id, { roll: e.target.value })}>
                  {VAL.map((v) => <option key={v} value={v}>{rollnamn(v)}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-help font-bold">E-post</span>
                <input id={`${formId}-epost-${r.id}`} type="email" inputMode="email" autoComplete="off" maxLength={254}
                  value={r.epost} onChange={(e) => andra(r.id, { epost: e.target.value, fel: '' })}
                  aria-invalid={r.fel ? true : undefined} aria-describedby={r.fel ? `${formId}-fel-${r.id}` : undefined}
                  className={inmatning} />
              </label>
              {/* Tomma rader hoppas över, så bara en rad som inte gick behöver kunna tas bort. */}
              {rader.length > 1 && r.fel && (
                <Knapp variant="lank" onClick={() => setRader((rs) => rs.filter((x) => x.id !== r.id))}>
                  Ta bort<span className="sr-only"> person {i + 1}</span>
                </Knapp>
              )}
            </fieldset>
            {r.fel && <p id={`${formId}-fel-${r.id}`} className="mt-2 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{r.fel}</p>}
          </li>
        ))}
      </ol>
      {rader.length < 20 && <div className="mt-3"><Knapp variant="lank" onClick={() => setRader((rs) => [...rs, ny('ledamot')])}>Lägg till en person</Knapp></div>}
      {fel && <p role="alert" className="mt-4 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
      <div className="mt-6">
        <Knapp variant="primar" type="submit" disabled={skapar}>
          {skapar ? 'Skapar inbjudningar' : ifyllda.length > 1 ? `Skapa ${ifyllda.length} inbjudningar` : 'Skapa inbjudan'}
        </Knapp>
      </div>
      <div className="mt-4">
        <Etikett>Varje person får en egen länk. Den gäller i 14 dagar och fungerar bara när personen loggar in med sin egen adress. Vilka som är firmatecknare ändras inte här. När Bolagsverket har registrerat den nya styrelsen hör ni av er till Styrsam, så ändrar vi det.{horAvDig('för att ändra firmatecknarna')}</Etikett>
      </div>
    </form>
  )
}

// Länkarna visas bara en gång. De kan skickas i ett mejl till alla, eller en och en.
export function NyaLankar({ lankar, foreningNamn, minNamn, igen, fler }: { lankar: NyLank[]; foreningNamn: string; minNamn: string; igen?: boolean; fler: () => void }) {
  const { meddela } = useApp()
  const en = lankar.length === 1
  const amne = `Inbjudan till styrelsen i ${foreningNamn}`
  const rad = (l: NyLank) => `${rollnamn(l.roll)}, ${l.epost}:\n${inbjudanLank(l.nyckel)}`
  const text = en
    ? `Hej\n\nDu är inbjuden som ${rollnamn(lankar[0].roll).toLowerCase()} i styrelsen för ${foreningNamn} i Styrsam. Öppna länken för att tacka ja. Den gäller i 14 dagar och fungerar bara med den här e-postadressen.\n\n${inbjudanLank(lankar[0].nyckel)}\n\nHälsningar\n${minNamn}`
    : `Hej\n\nVi börjar använda Styrsam i styrelsen för ${foreningNamn}. Här är var och ens egen länk för att tacka ja. En länk fungerar bara när man loggar in med den e-postadress som står vid den, och den gäller i 14 dagar.\n\n${lankar.map(rad).join('\n\n')}\n\nHälsningar\n${minNamn}`
  const mejl = (till: string, kropp: string) => `mailto:${till}?subject=${encodeURIComponent(amne)}&body=${encodeURIComponent(kropp)}`
  const kopiera = async (s: string, vad: string) => {
    try { await navigator.clipboard.writeText(s); meddela(`${vad} är kopierad. Klistra in i ett mejl eller sms.`) }
    catch { meddela('Det gick inte att kopiera. Markera texten och kopiera den själv.') }
  }

  return (
    <div className="mt-4 kort rounded-card border border-ink bg-card p-5" role="status" data-test="nya-lankar">
      <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />
        {igen ? 'En ny länk är skapad' : en ? `Inbjudan som ${rollnamn(lankar[0].roll).toLowerCase()} är skapad` : `${lankar.length} inbjudningar är skapade`}
      </p>
      <p className="mt-2 max-w-prose">
        {igen ? 'Den gamla länken fungerar inte längre. ' : ''}
        {en ? `Skicka länken till ${lankar[0].epost}.` : 'Skicka länkarna i ett mejl till alla, eller till en i taget.'} {en ? 'Länken visas bara nu, så skicka eller kopiera den innan du lämnar sidan.' : 'Länkarna visas bara nu, så skicka eller kopiera dem innan du lämnar sidan.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={mejl(lankar.map((l) => encodeURIComponent(l.epost)).join(','), text)}
          className="inline-flex min-h-12 items-center rounded-knapp bg-primary px-5 font-bold text-on-primary">
          {en ? 'Skicka med mejl' : 'Skicka ett mejl till alla'}
        </a>
        <Knapp onClick={() => kopiera(en ? inbjudanLank(lankar[0].nyckel) : text, en ? 'Länken' : 'Texten med alla länkar')}>{en ? 'Kopiera länken' : 'Kopiera alla länkar'}</Knapp>
      </div>
      {!en && (
        <ul className="mt-6 ark">
          {lankar.map((l) => (
            <li key={l.nyckel}>
              <span className="block font-bold">{rollnamn(l.roll)}</span>
              <span className="block text-muted">{l.epost}</span>
              <span className="mt-1 block break-all text-help text-muted">{inbjudanLank(l.nyckel)}</span>
              <span className="mt-1 flex flex-wrap gap-x-6">
                <a className="inline-flex min-h-12 items-center underline decoration-brass decoration-1 underline-offset-4"
                  href={mejl(encodeURIComponent(l.epost), `Hej\n\nDu är inbjuden som ${rollnamn(l.roll).toLowerCase()} i styrelsen för ${foreningNamn} i Styrsam. Öppna länken för att tacka ja. Den gäller i 14 dagar och fungerar bara med den här e-postadressen.\n\n${inbjudanLank(l.nyckel)}\n\nHälsningar\n${minNamn}`)}>
                  Mejla bara den här<span className="sr-only"> till {l.epost}</span>
                </a>
                <Knapp variant="lank" onClick={() => kopiera(inbjudanLank(l.nyckel), 'Länken')}>Kopiera<span className="sr-only"> länken till {l.epost}</span></Knapp>
              </span>
            </li>
          ))}
        </ul>
      )}
      {en && <p className="mt-3 break-all text-help text-muted">{inbjudanLank(lankar[0].nyckel)}</p>}
      <div className="mt-4"><Knapp variant="lank" onClick={fler}>Bjud in fler</Knapp></div>
    </div>
  )
}
