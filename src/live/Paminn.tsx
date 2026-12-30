import { useEffect, useRef, useState } from 'react'
import { DelaKnapp, Falt, Ikon, inmatning, Knapp, Skelett, useApp } from '../ui'
import { hamtaKontakter, type Kontakt } from './data'
import { bytHalsning, fornamn, mejllank, paminnelsetext, smslank, tellank, type Paminnelse } from './paminnelse'
import { felText, ihop } from './text'

// Påminn en kollega där något väntar på den personen. Styrsam skriver texten och öppnar telefonens egna meddelanden eller mejl.
// Om den skickas vet Styrsam inte, så det sägs aldrig.
export type Person = { personId: string; namn: string }
const lankknapp = 'knapp inline-flex min-h-[3.25rem] items-center justify-center gap-2 rounded-knapp border border-kontroll bg-card px-6 py-2 font-serif text-[1.1875rem] font-semibold text-ink no-underline hover:border-ink'
const ALLA = 'alla'
const ORD: Record<number, string> = { 3: 'tre', 4: 'fyra', 5: 'fem', 6: 'sex', 7: 'sju', 8: 'åtta', 9: 'nio', 10: 'tio' }
const pekskarm = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

type Props = {
  foreningId: string; minNamn: string; om: Paminnelse
  // Vilka det gäller. En funktion hämtar dem först när någon trycker.
  vem: Person[] | (() => Promise<Person[]>)
  ingen?: string
}

export function PaminnRuta({ foreningId, minNamn, om, vem, ingen = 'Ingen annan i styrelsen kan göra det just nu.', stang }: Props & { stang: () => void }) {
  const { meddela, meddelaFel } = useApp()
  const [personer, setPersoner] = useState<Person[] | null>(Array.isArray(vem) ? vem : null)
  const [kontakter, setKontakter] = useState<Kontakt[] | null>(null)
  const [vald, setVald] = useState<string>('')
  const [egen, setEgen] = useState<string | null>(null)
  const [fel, setFel] = useState('')
  const rubrik = useRef<HTMLHeadingElement>(null)
  useEffect(() => { rubrik.current?.focus() }, [])
  useEffect(() => {
    let borta = false
    Promise.all([Array.isArray(vem) ? vem : vem(), hamtaKontakter(foreningId)]).then(
      ([p, k]) => { if (!borta) { setPersoner(p); setKontakter(k); setVald(p.length === 1 ? p[0].personId : ALLA) } },
      (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId]) // eslint-disable-line react-hooks/exhaustive-deps

  const person = personer?.find((p) => p.personId === vald) ?? null
  const kontakt = (id: string) => kontakter?.find((k) => k.personId === id)
  const { amne, text: forslag } = paminnelsetext(om, person?.namn ?? null, minNamn)
  const text = egen ?? forslag
  const adresser = (person ? [person] : personer ?? []).map((p) => kontakt(p.personId)?.epost).filter((x): x is string => !!x)
  const telefon = person ? kontakt(person.personId)?.telefon ?? null : null
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(text); meddela('Texten är kopierad.') }
    catch { meddelaFel('Det gick inte att kopiera. Markera texten och kopiera den för hand.') }
  }
  const klar = personer && kontakter
  return (
    <section className="kort mt-3 max-w-prose rounded-card border border-ink bg-card p-5 text-left" aria-label="Påminn" data-test="paminn">
      <h3 ref={rubrik} tabIndex={-1} className="text-h3 focus:outline-none">{personer?.length === 1 ? `Påminn ${fornamn(personer[0].namn)}` : 'Påminn'}</h3>
      <p className="mt-1 text-help text-muted">Styrsam skriver texten. Du skickar den själv, eller ringer.</p>
      {fel && <p role="alert" className="mt-3 font-bold text-err">{fel}</p>}
      {!klar && !fel && <div className="mt-4"><Skelett rader={2} /></div>}
      {klar && personer.length === 0 && <p className="mt-4">{ingen}</p>}
      {klar && personer.length > 0 && (
        <div className="mt-4 space-y-5">
          {personer.length > 1 && (
            <fieldset>
              <legend className="font-bold">Till vem?</legend>
              <div className="mt-2 divide-y divide-line rounded-card border border-line" data-test="paminn-vem">
                {[{ personId: ALLA, namn: personer.length === 2 ? 'Båda' : `Alla ${ORD[personer.length] ?? personer.length}` }, ...personer].map((p) => (
                  <label key={p.personId} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2">
                    <input type="radio" name="paminn-vem" checked={vald === p.personId} onChange={() => { setVald(p.personId); setEgen((t) => (t == null ? null : bytHalsning(t, p.personId === ALLA ? null : p.namn))) }} className="size-6 shrink-0 accent-[var(--c-ink)]" />
                    <span className="font-bold">{p.namn}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Falt etikett="Texten" hjalp="Du kan ändra vad du vill.">
            <textarea rows={8} value={text} onChange={(e) => setEgen(e.target.value)} maxLength={1200} className={`${inmatning} [field-sizing:content] min-h-[11rem]`} data-test="paminn-text" />
          </Falt>
          {egen !== null && egen !== forslag && <div className="!mt-1"><Knapp variant="lank" onClick={() => setEgen(null)}>Ta tillbaka förslaget</Knapp></div>}
          <div className="flex flex-wrap gap-3">
            {telefon && pekskarm() && <a className={lankknapp} href={smslank(telefon, text)}>Sms</a>}
            {adresser.length > 0 && <a className={lankknapp} href={mejllank(adresser, amne, text)}>Mejla</a>}
            {telefon && <a className={lankknapp} href={tellank(telefon)}><Ikon namn="telefon" className="size-5 shrink-0" />Ring {ihop(telefon)}</a>}
            <Knapp onClick={kopiera}>Kopiera</Knapp><DelaKnapp titel={amne} text={text} om="texten" />
          </div>
          {person && !telefon && <p className="text-help text-muted">{fornamn(person.namn)} har inte lagt in något telefonnummer. Det gör var och en själv, under Styrelsen.</p>}
        </div>
      )}
      <p className="mt-4"><Knapp variant="lank" onClick={stang}>Stäng</Knapp></p>
    </section>
  )
}

// Knappen och rutan ihop. Fokus går tillbaka till knappen när rutan stängs.
export function Paminn({ etikett, om: sak, skal, ...p }: Props & { etikett?: string; skal?: string }) {
  const [oppen, setOppen] = useState(false)
  const plats = useRef<HTMLDivElement>(null)
  const ensam = Array.isArray(p.vem) && p.vem.length === 1 ? p.vem[0] : null
  if (Array.isArray(p.vem) && p.vem.length === 0) return null
  const stang = () => { setOppen(false); requestAnimationFrame(() => plats.current?.querySelector('button')?.focus()) }
  return (
    <div ref={plats} className="utskrift-dold">
      {oppen ? <PaminnRuta {...p} om={sak} stang={stang} />
        : <Knapp variant="lank" onClick={() => setOppen(true)}>{etikett ?? (ensam ? `Påminn ${fornamn(ensam.namn)}` : 'Påminn dem')}{skal && <span className="sr-only"> {skal}</span>}</Knapp>}
    </div>
  )
}
