import { krTal } from './belopp'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DelaKnapp, Falt, inmatning, Knapp, Skelett, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { bestallningstext, loggrad, mottagare, tillMedlemmen, type Mottagare } from './bestallning'
import { hamtaForeningsuppgifter, hamtaHandelseuppgifter, hamtaLeverantorer, lokalIdag, loggaHandelse, skrivTillMedlem, type LiveArende } from './data'
import { felText } from './text'

// Från felanmälan till beställning. Styrelsen väljer vem, läser texten och skickar den själv. Först när någon säger att
// det är beställt skrivs det in i händelseloggen, och medlemmen kan få veta det i samma steg.
const ANNAN = 'annan'
const VISA = 4
type Utkast = { val: string; annan: string; kontakt: boolean; tak: string; egen: string | null }
const TOMT: Utkast = { val: '', annan: '', kontakt: false, tak: '', egen: null }
const lankknapp = 'knapp inline-flex min-h-[3.25rem] items-center justify-center rounded-knapp border border-kontroll bg-card px-6 py-2 font-serif text-[1.1875rem] font-semibold text-ink no-underline hover:border-ink'

export function Bestall({ a, nr, foreningId, foreningNamn, vem, klar }: { a: LiveArende; nr: string; foreningId: string; foreningNamn: string; vem: string; klar: (text?: string) => void }) {
  const { meddela, meddelaFel } = useApp()
  const nyckel = `bestall:${a.id}`
  const [forra, setForra] = useState(() => hamtaUtkast<Utkast>(nyckel))
  const [d, setD] = useState<Utkast>({ ...TOMT, ...forra })
  const satt = (del: Partial<Utkast>) => setD((x) => ({ ...x, ...del }))
  const slang = useUtkast(nyckel, d, d.val !== '' || d.tak !== '' || d.egen !== null)
  const [firmor, setFirmor] = useState<Mottagare[] | null>(null)
  const [alla, setAlla] = useState(false)
  const [hur, setHur] = useState<'mejl' | 'samtal' | 'annat'>('annat')
  const [beratta, setBeratta] = useState(a.harLank)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const loggat = useRef(false)

  useEffect(() => {
    let slut = false
    void Promise.all([hamtaHandelseuppgifter(foreningId), hamtaLeverantorer(foreningId), hamtaForeningsuppgifter(foreningId)]).then(([uppgifter, leverantorer, f]) => {
      if (slut) return
      const l = mottagare(`${a.rubrik} ${a.meddelande ?? ''}`, { uppgifter, leverantorer, forvaltare: f.forvaltare })
      setFirmor(l); setD((x) => ({ ...x, val: x.val && (x.val === ANNAN || l.some((m) => m.id === x.val)) ? x.val : l[0]?.id ?? ANNAN }))
    }, () => { if (!slut) { setFirmor([]); satt({ val: ANNAN }) } })
    return () => { slut = true }
  }, [foreningId, a.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const vald = firmor?.find((m) => m.id === d.val) ?? null
  const firma = (d.val === ANNAN ? d.annan : vald?.namn ?? '').trim()
  const kontakt = [a.avsandare, a.kontakt].filter(Boolean).join(', ')
  const takTal = krTal(d.tak), tak = takTal && takTal > 0 ? Math.round(takTal) : null
  const forslag = useMemo(() => bestallningstext({ nr, rubrik: a.rubrik, meddelande: a.meddelande, kontakt: d.kontakt && kontakt ? kontakt : null, tak, forening: foreningNamn, vem }), [nr, a, d.kontakt, kontakt, tak, foreningNamn, vem])
  const text = d.egen ?? forslag
  const amne = `Vi behöver hjälp, ${foreningNamn}, ärende ${nr}`
  const medlemstext = tillMedlemmen({ fornamn: a.avsandare?.trim().split(' ')[0], firma: firma || 'firman', lamnat: d.kontakt && !!kontakt, forening: foreningNamn })
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(text); setHur('mejl'); meddela('Texten är kopierad. Klistra in den i ett mejl.') }
    catch { meddelaFel('Det gick inte att kopiera. Markera texten och kopiera den för hand.') }
  }
  const spara = async () => {
    if (!firma) { setFel('Skriv vem som har fått jobbet.'); return }
    setFel(''); setSparar(true)
    try {
      if (!loggat.current) await loggaHandelse(a.id, { datum: lokalIdag(), typ: hur, text: loggrad(firma, tak), dokumentId: null })
      loggat.current = true
    } catch (e) { setFel(`Beställningen skrevs inte in. ${felText(e)}`); setSparar(false); return }
    if (beratta && a.harLank) {
      try { await skrivTillMedlem(a.id, medlemstext) }
      catch (e) { setFel(`Beställningen står i händelseloggen, men meddelandet till medlemmen gick inte iväg. ${felText(e)}`); setSparar(false); return }
    }
    slang()
    klar(`${firma} står som beställd i ärendet.${beratta && a.harLank ? ' Medlemmen har fått veta det.' : ''}`)
  }

  const synliga = firmor && (alla ? firmor : firmor.filter((m, i) => i < VISA || m.id === d.val))
  return (
    <section className="mt-4 max-w-prose kort rounded-card border border-ink bg-card p-5" aria-label={`Beställ hjälp, ärende ${nr}`} data-test="bestall">
      <h3 className="text-h3">Beställ hjälp</h3>
      <p className="mt-1 text-help text-muted">Styrsam skriver texten. Du skickar den själv, eller ringer.</p>
      {!firmor ? <div className="mt-4"><Skelett rader={2} /></div> : (
        <div className="mt-5 space-y-6">
          {forra && <UtkastRad borjaOm={() => { slang(); setForra(null); setD({ ...TOMT, val: firmor[0]?.id ?? ANNAN }) }} />}
          <fieldset>
            <legend className="font-bold">Vem ska göra det?</legend>
            <div className="mt-2 divide-y divide-line rounded-card border border-line" data-test="bestall-vem">
              {synliga!.map((m) => (
                <label key={m.id} className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
                  <input type="radio" name={`vem-${a.id}`} checked={d.val === m.id} onChange={() => satt({ val: m.id })} className="size-6 shrink-0 accent-[var(--c-ink)]" />
                  <span className="min-w-0"><span className="block font-bold">{m.namn}</span>{(m.telefon || m.text) && <span className="block text-help text-muted">{[m.telefon, m.text].filter(Boolean).join('. ')}</span>}</span>
                </label>
              ))}
              <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
                <input type="radio" name={`vem-${a.id}`} checked={d.val === ANNAN} onChange={() => satt({ val: ANNAN })} className="size-6 shrink-0 accent-[var(--c-ink)]" />
                <span className="font-bold">Någon annan</span>
              </label>
            </div>
            {firmor.length > synliga!.length && <Knapp variant="lank" onClick={() => setAlla(true)}>Visa {firmor.length - synliga!.length} till</Knapp>}
          </fieldset>
          {d.val === ANNAN && <Falt etikett="Firmans namn"><input value={d.annan} onChange={(e) => satt({ annan: e.target.value })} maxLength={120} autoComplete="off" className={inmatning} /></Falt>}
          {kontakt && (
            <label className="flex min-h-12 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={d.kontakt} onChange={(e) => satt({ kontakt: e.target.checked })} className="mt-0.5 size-6 shrink-0 accent-[var(--c-ink)]" />
              <span>Ta med medlemmens namn och kontakt<span className="block text-help text-muted">Bara om firman behöver nå medlemmen, till exempel för att komma in i lägenheten.</span></span>
            </label>
          )}
          <Falt etikett="Ring oss om det blir dyrare än" hjalp="Kronor. Frivilligt, men det skyddar er mot en överraskning på fakturan." fel={takTal != null && !(takTal > 0) ? 'Skriv beloppet med siffror, till exempel 5 000. Det står inte med i texten än.' : undefined}>
            <input inputMode="numeric" value={d.tak} onChange={(e) => satt({ tak: e.target.value })} maxLength={12} autoComplete="off" className={`${inmatning} max-w-56`} />
          </Falt>
          <Falt etikett="Texten till firman" hjalp="Läs igenom den. Du kan ändra vad du vill.">
            <textarea rows={12} value={text} onChange={(e) => satt({ egen: e.target.value })} maxLength={4000} className={`${inmatning} [field-sizing:content] min-h-[16rem]`} data-test="bestall-text" />
          </Falt>
          {d.egen !== null && d.egen !== forslag && <Knapp variant="lank" onClick={() => satt({ egen: null })}>Hämta tillbaka förslaget</Knapp>}
          <div className="flex flex-wrap gap-3">
            <a className={lankknapp} href={`mailto:?subject=${encodeURIComponent(amne)}&body=${encodeURIComponent(text)}`} onClick={() => setHur('mejl')}>Mejla</a>
            {vald?.telefon && <a className={lankknapp} href={`tel:${vald.telefon.replace(/[^0-9+]/g, '')}`} onClick={() => setHur('samtal')}>Ring {vald.telefon}</a>}
            <Knapp onClick={kopiera}>Kopiera</Knapp><DelaKnapp titel={amne} text={text} om="texten" />
          </div>
          <div className="space-y-4 border-t border-line pt-5">
            <p><strong>När du har skickat eller ringt</strong><span className="block text-help text-muted">Då skrivs beställningen in i ärendets händelselogg.</span></p>
            {a.harLank && (
              <label className="flex min-h-12 cursor-pointer items-start gap-3">
                <input type="checkbox" checked={beratta} onChange={(e) => setBeratta(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-[var(--c-ink)]" />
                <span>Berätta det för medlemmen</span>
              </label>
            )}
            {a.harLank && beratta && <p className="whitespace-pre-line rounded-card border border-line bg-bg p-4 text-help" data-test="bestall-medlem">{medlemstext}</p>}
            {fel && <p className="font-bold text-err" role="alert">{fel}</p>}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Knapp variant="primar" onClick={spara} disabled={sparar}>{sparar ? 'Sparar' : 'Det är beställt'}</Knapp>
              <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
