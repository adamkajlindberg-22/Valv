import { useEffect, useRef, useState } from 'react'
import { Arsklocka } from './Bilder'
import { MANADER } from './bilder.ts'
import { avbrytUppskjutet, skjutUpp, angraTid, Falt, Ikon, inmatning, Knapp, Kort, Markning, Mer, Sidhuvud, Skelett, useApp } from '../ui'
import {
  andraArsuppgift, arsuppgiftKlar, hamtaAret, hamtaStyrelsen, lokalIdag, sparaArsuppgifter, taBortArsuppgift,
  type Arsuppgift, type Ledamot, type Mig, type NyArsuppgift,
} from './data'
import { dagarText, dagarTill, datumIhop as datumMedAr, felText } from './text'
import { vart } from './vart'
import { FelRad } from './FelRad'
import { Paminn } from './Paminn'
import { useVersion } from './nat'

const UPPREPNING: [string, string][] = [
  ['manadsvis', 'Varje månad'], ['kvartalsvis', 'Varje kvartal'], ['arligen', 'Varje år'], ['vart_tredje_ar', 'Vart tredje år'], ['vart_sjatte_ar', 'Vart sjätte år'], ['vart_tionde_ar', 'Vart tionde år'], ['ingen', 'En gång'],
]
const upprepning = (u: string) => UPPREPNING.find(([id]) => id === u)?.[1] ?? 'Varje år'

// Förslag för en förening med kalenderår som räkenskapsår. Dagarna är vanliga, inte regler:
// styrelsen ändrar dem efter stadgarna och efter hur föreningen arbetar.
type Arsforslag = { text: string; manad: number; dag: number; typ: string; upprepning?: string }
const SAMF_FORSLAG: Arsforslag[] = [
  { text: 'Stäm av föreningens konto mot attestlistan', manad: 1, dag: 10, typ: 'ekonomi', upprepning: 'manadsvis' },
  { text: 'Sista dagen för motioner till stämman. Se dagen i stadgarna', manad: 1, dag: 31, typ: 'mote' },
  { text: 'Årsredovisning och räkenskaper klara för revisorn', manad: 2, dag: 15, typ: 'ekonomi' },
  { text: 'Budget och debiteringslängd klara till stämman', manad: 2, dag: 28, typ: 'ekonomi' },
  { text: 'Gå igenom ekonomin mot budgeten', manad: 3, dag: 31, typ: 'ekonomi', upprepning: 'kvartalsvis' },
  { text: 'Kallelse till föreningsstämman. Se tiden i stadgarna', manad: 4, dag: 1, typ: 'mote' },
  { text: 'Föreningsstämma', manad: 4, dag: 30, typ: 'mote' },
  { text: 'Se över vägar, belysning och lekplats efter vintern', manad: 4, dag: 30, typ: 'hus' },
  { text: 'Anmäl ändringar i styrelsen till Lantmäteriet', manad: 5, dag: 15, typ: 'lag' },
  { text: 'Skicka ut årets avgifter enligt debiteringslängden', manad: 5, dag: 15, typ: 'ekonomi' },
  { text: 'Gå igenom vem som kan betala från kontot och har kort och nycklar, under Behörigheter', manad: 5, dag: 31, typ: 'ekonomi' },
  { text: 'Varje ledamot lämnar sin jävsdeklaration och läser rutinen mot bedrägerier', manad: 5, dag: 31, typ: 'mote' },
  { text: 'Kontrollera om föreningen ska deklarera, och lämna då deklarationen', manad: 6, dag: 15, typ: 'ekonomi' },
  { text: 'Gå igenom underhålls- och förnyelseplanen och vad som ska sättas av till fonden', manad: 9, dag: 30, typ: 'hus' },
  { text: 'Avtal om snöröjning och sandning inför vintern', manad: 10, dag: 1, typ: 'avtal' },
  { text: 'Gå igenom föreningens försäkring', manad: 12, dag: 1, typ: 'avtal' },
]
const BRF_FORSLAG: Arsforslag[] = [
  { text: 'Stäm av föreningens konto mot attestlistan', manad: 1, dag: 10, typ: 'ekonomi', upprepning: 'manadsvis' },
  { text: 'Kontrolluppgifter om överlåtelser till Skatteverket', manad: 1, dag: 31, typ: 'lag' },
  { text: 'Gå igenom ekonomin mot budgeten', manad: 3, dag: 31, typ: 'ekonomi', upprepning: 'kvartalsvis' },
  { text: 'Årsredovisningen klar för revisorn', manad: 3, dag: 31, typ: 'ekonomi' },
  { text: 'Kallelse till föreningsstämman', manad: 5, dag: 2, typ: 'mote' },
  { text: 'Föreningsstämma', manad: 5, dag: 31, typ: 'mote' },
  { text: 'Anmäl ändringar i styrelsen till Bolagsverket', manad: 6, dag: 15, typ: 'lag' },
  { text: 'Skicka årsredovisningen till Bolagsverket, inom en månad efter stämman', manad: 6, dag: 30, typ: 'lag' },
  { text: 'Kontrollera registreringsbeviset hos Bolagsverket. Stämmer styrelsen och firmatecknarna?', manad: 7, dag: 1, typ: 'lag' },
  { text: 'Gå igenom vem som kan betala från kontot och har kort och nycklar, under Behörigheter', manad: 7, dag: 15, typ: 'ekonomi' },
  { text: 'Varje ledamot lämnar sin jävsdeklaration och läser rutinen mot bedrägerier', manad: 7, dag: 15, typ: 'mote' },
  { text: 'Föreningens deklaration', manad: 7, dag: 1, typ: 'ekonomi' },
  { text: 'Gå igenom brandskyddet i trapphus, källare och vind', manad: 9, dag: 15, typ: 'hus' },
  { text: 'Gå igenom underhållsplanen', manad: 10, dag: 15, typ: 'hus' },
  { text: 'Budget och årsavgifter för nästa år', manad: 11, dag: 15, typ: 'ekonomi' },
  { text: 'Gå igenom föreningens försäkring', manad: 12, dag: 1, typ: 'avtal' },
  { text: 'Obligatorisk ventilationskontroll, OVK. Se datumet i senaste protokollet', manad: 4, dag: 30, typ: 'hus', upprepning: 'vart_sjatte_ar' },
  { text: 'Ny energideklaration. Se slutdatumet i den nuvarande', manad: 8, dag: 31, typ: 'hus', upprepning: 'vart_tionde_ar' },
]
const tva = (n: number) => String(n).padStart(2, '0')
// Nästa gång dagen infaller, i år eller nästa år.
const nastaDag = (manad: number, dag: number) => {
  const idag = lokalIdag()
  const ar = Number(idag.slice(0, 4))
  const iAr = `${ar}-${tva(manad)}-${tva(dag)}`
  return iAr >= idag ? iAr : `${ar + 1}-${tva(manad)}-${tva(dag)}`
}
// För en uppgift som kommer varje månad eller kvartal: nästa sådan dag från i dag. Kvartalen slutar i mars,
// juni, september och december. En dag som inte finns i månaden blir månadens sista dag.
const forslagDag = (f: { manad: number; dag: number; upprepning?: string }) => {
  if (f.upprepning !== 'manadsvis' && f.upprepning !== 'kvartalsvis') return nastaDag(f.manad, f.dag)
  const idag = lokalIdag()
  let ar = Number(idag.slice(0, 4)); let m = Number(idag.slice(5, 7))
  for (let i = 0; i < 15; i++) {
    const sista = new Date(Date.UTC(ar, m, 0)).getUTCDate()
    const d = `${ar}-${tva(m)}-${tva(Math.min(f.dag, sista))}`
    if (d >= idag && (f.upprepning === 'manadsvis' || m % 3 === f.manad % 3)) return d
    m += 1; if (m > 12) { m = 1; ar += 1 }
  }
  return nastaDag(f.manad, f.dag)
}
const narText = (datum: string) => {
  const d = dagarTill(datum)
  if (d < 0) return `${datumMedAr(datum)}, för ${dagarText(-d)} sedan`
  if (d === 0) return `${datumMedAr(datum)}, i dag`
  return `${datumMedAr(datum)}, om ${dagarText(d)}`
}

// Det som kommer tillbaka varje år eller med några års mellanrum. När något är gjort flyttas det till nästa gång.
export function AretSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Arsuppgift[] | null>(null)
  const [ledamoter, setLedamoter] = useState<Ledamot[]>([])
  const [fel, setFel] = useState('')
  const [form, setForm] = useState<'' | 'ny' | string>('')
  const [visaForslag, setVisaForslag] = useState(false)
  const [pagar, setPagar] = useState<Record<string, 'klar' | 'bort'>>({})
  const timers = useRef(new Map<string, number>())
  const [version, setVersion] = useVersion()
  const [manad, setManad] = useState<number | null>(null)

  useEffect(() => {
    let borta = false
    Promise.all([hamtaAret(foreningId), hamtaStyrelsen(foreningId).catch(() => [])])
      .then(([a, l]) => { if (!borta) { setLista(a); setLedamoter(l); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const personer = [...new Map(ledamoter.map((l) => [l.personId, l.namn])).entries()]
  const namn = (id: string | null) => (id ? personer.find(([p]) => p === id)?.[1] ?? 'en tidigare ledamot' : null)
  const slapp = (id: string) => setPagar((p) => { const n = { ...p }; delete n[id]; return n })

  // Sparas när ångra-tiden har gått, på samma sätt som en attest.
  const senare = (u: Arsuppgift, typ: 'klar' | 'bort', text: string, gor: () => Promise<unknown>) => {
    setPagar((p) => ({ ...p, [u.id]: typ }))
    const timer = skjutUpp(async () => {
      timers.current.delete(u.id)
      try { await gor() } catch (e) { meddelaFel(`Det gick inte att spara. ${felText(e)}`) }
      slapp(u.id); setVersion((v) => v + 1)
    })
    timers.current.set(u.id, timer)
    meddela(text, () => {
      const t = timers.current.get(u.id)
      if (t === undefined) { meddela('Det var redan sparat och kan inte ångras här.'); return false }
      avbrytUppskjutet(t); timers.current.delete(u.id); slapp(u.id)
    })
  }
  const klart = (u: Arsuppgift) => senare(u, 'klar', u.upprepning === 'ingen'
    ? `”${u.text}” är klart och sparas om ${angraTid()}. Det försvinner ur listan.`
    : `”${u.text}” är klart och sparas om ${angraTid()}. Sedan flyttas det till nästa gång det ska göras.`, () => arsuppgiftKlar(u.id, u.datum))
  const taBort = (u: Arsuppgift) => senare(u, 'bort', `”${u.text}” tas bort ur årets uppgifter om ${angraTid()}.`, () => taBortArsuppgift(u.id))

  const finns = new Set((lista ?? []).map((u) => u.text.toLowerCase()))
  const samf = !!mig.forening?.samfallighet
  const forslag = (samf ? SAMF_FORSLAG : BRF_FORSLAG).filter((f) => !finns.has(f.text.toLowerCase())).sort((a, b) => forslagDag(a).localeCompare(forslagDag(b)))
  const tom = !!lista && lista.length === 0
  // På telefonen ligger listan under klockan. Då rullar sidan precis så långt att månadens första uppgift syns.
  const manadRubrik = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (manad != null) manadRubrik.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [manad])
  // Månaden som är vald på klockan. Finns inget kvar i den visas hela året igen.
  const iManaden = (u: Arsuppgift) => Number(u.datum.slice(5, 7)) - 1 === manad
  const vald = manad != null && (lista ?? []).some(iManaden) ? manad : null
  const visas = vald == null ? lista ?? [] : (lista ?? []).filter(iManaden)
  const klocka = !!lista && lista.length > 1

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Årets uppgifter"
        ingress="Det som kommer tillbaka varje år, som stämman, budgeten och besiktningarna."
        forklaring={<p>Här står också det som kommer tillbaka med några års mellanrum. Den som är ansvarig ser uppgiften på Idag en månad innan. Är ingen ansvarig ser alla den.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!lista && !fel && <Skelett rader={3} />}
      {lista && farSkriva && form !== 'ny' && !(tom && forslag.length > 0) && (
        <div className="mb-10"><Knapp variant="primar" onClick={() => setForm('ny')}>Lägg till en uppgift</Knapp></div>
      )}
      {lista && form === 'ny' && (
        <UppgiftForm mig={mig} personer={personer} rubrik="Lägg till en uppgift"
          spara={async (d) => { await sparaArsuppgifter(foreningId, [d]); meddela(dagarTill(d.datum) < 0
            ? `”${d.text.trim()}” är sparad. Dagen ${datumMedAr(d.datum)} har redan varit, så den syns på Idag som försenad tills någon bockar av den.`
            : dagarTill(d.datum) <= 30
              ? `”${d.text.trim()}” är sparad och syns på Idag redan nu, eftersom ${datumMedAr(d.datum)} är inom en månad.`
              : `”${d.text.trim()}” är sparad. Den syns på Idag en månad före ${datumMedAr(d.datum)}.`); setForm(''); setVersion((v) => v + 1) }}
          avbryt={() => setForm('')} />
      )}
      {lista && farSkriva && forslag.length > 0 && (tom || visaForslag) && form !== 'ny' && (
        <Forslag samf={samf} forslag={forslag} primar={tom} annat={tom ? () => setForm('ny') : undefined} stang={tom ? undefined : () => setVisaForslag(false)}
          spara={async (valda) => {
            await sparaArsuppgifter(foreningId, valda.map((f) => ({ text: f.text, datum: forslagDag(f), upprepning: f.upprepning ?? 'arligen', typ: f.typ, ansvarigId: null })))
            meddela(`${valda.length === 1 ? 'En uppgift' : `${valda.length} uppgifter`} är inlagda. Ändra dagarna så att de stämmer med era stadgar, och välj vem som är ansvarig.`)
            setVisaForslag(false); setVersion((v) => v + 1)
          }} />
      )}
      {tom && !farSkriva && <Kort><p>Styrelsen har inte lagt in några uppgifter för året än.</p></Kort>}
      {lista && lista.length > 0 && (
        <div className={klocka ? 'klockrad' : undefined}>
        {klocka && <Arsklocka uppgifter={lista} vald={vald} valj={(m) => { setManad(m); if (form !== 'ny') setForm('') }} />}
        <div className="min-w-0">
        {vald != null && <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6"><h2 ref={manadRubrik} className="scroll-mb-64 text-h3">{MANADER[vald]}</h2><Knapp variant="lank" onClick={() => setManad(null)}>Visa hela året</Knapp></div>}
        <ul className="ark">
          {visas.map((u) => {
            const d = dagarTill(u.datum)
            if (form === u.id) {
              return (
                <li key={u.id} data-traff={u.id}>
                  <UppgiftForm mig={mig} personer={personer} rubrik="Ändra uppgiften" start={u}
                    spara={async (ny) => { await andraArsuppgift(u.id, ny); meddela('Uppgiften är ändrad.'); setForm(''); setVersion((v) => v + 1) }}
                    avbryt={() => setForm('')} />
                </li>
              )
            }
            return (
              <li key={u.id} data-traff={u.id}>
                <p className="max-w-prose font-bold">{u.text}</p>
                <p className={`mt-1 ${d < 0 ? 'font-bold text-err' : 'text-muted'}`}>{narText(u.datum)}.</p>
                <p className="text-help text-muted">
                  {upprepning(u.upprepning)}. {namn(u.ansvarigId) ? `${namn(u.ansvarigId)}${u.ansvarigId === mig.personId ? ' (du)' : ''} är ansvarig.` : 'Ingen är ansvarig.'}
                  {u.senastKlar ? ` Senast klart ${datumMedAr(u.senastKlar)}.` : ''}
                </p>
                {!pagar[u.id] && vart(u.text) && <Knapp variant="lank" onClick={() => ga(vart(u.text)!.sida)}>{vart(u.text)!.knapp}<span className="sr-only">: {u.text}</span></Knapp>}
                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                  {pagar[u.id] === 'klar' ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Klart</Markning>
                    : pagar[u.id] === 'bort' ? <Markning>Tas bort</Markning>
                    : farSkriva ? (
                      <>
                        <Knapp onClick={() => klart(u)}>Det är klart<span className="sr-only">: {u.text}</span></Knapp>
                        <Mer om={u.text}>
                          <Knapp variant="lank" onClick={() => setForm(u.id)}>Ändra<span className="sr-only"> {u.text}</span></Knapp>
                          <Knapp variant="lank" onClick={() => taBort(u)}>Ta bort<span className="sr-only"> {u.text}</span></Knapp>
                        </Mer>
                      </>
                    ) : null}
                </div>
                {farSkriva && !pagar[u.id] && d <= 31 && u.ansvarigId && u.ansvarigId !== mig.personId && namn(u.ansvarigId) && (
                  <Paminn foreningId={foreningId} minNamn={mig.namn} skal={`om ${u.text}`} vem={[{ personId: u.ansvarigId, namn: namn(u.ansvarigId)! }]}
                    om={{ typ: 'uppgift', uppgift: u.text, dag: datumMedAr(u.datum), passerad: d < 0 }} />
                )}
              </li>
            )
          })}
        </ul>
        </div>
        </div>
      )}
      {lista && lista.length > 0 && farSkriva && forslag.length > 0 && !visaForslag && form === '' && (
        <div className="mt-6"><Knapp variant="lank" onClick={() => setVisaForslag(true)}>Visa förslag på fler uppgifter</Knapp></div>
      )}
      {lista && farSkriva && (
        <p className="mt-8 max-w-prose text-help text-muted">Har huset hiss, eller närmar sig ventilationskontrollen (OVK) eller energideklarationen? Lägg in dem som egna uppgifter, med dagen som står i det senaste protokollet.</p>
      )}
    </div>
  )
}

function Forslag({ samf, forslag, primar, spara, annat, stang }: {
  samf: boolean; forslag: Arsforslag[]; primar: boolean; spara: (valda: Arsforslag[]) => Promise<void>; annat?: () => void; stang?: () => void
}) {
  const [valda, setValda] = useState<Set<string>>(() => new Set(forslag.filter((f) => f.upprepning !== 'vart_sjatte_ar' && f.upprepning !== 'vart_tionde_ar').map((f) => f.text)))
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const vaxla = (text: string) => setValda((v) => { const n = new Set(v); if (n.has(text)) n.delete(text); else n.add(text); return n })
  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    const ut = forslag.filter((f) => valda.has(f.text))
    if (ut.length === 0) { setFel('Välj minst en uppgift.'); return }
    setFel(''); setSparar(true)
    try { await spara(ut) } catch (err) { setFel(`Uppgifterna sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form onSubmit={skicka} noValidate className="mb-10 kort rounded-card border border-ink bg-card p-5 sm:p-6">
      <h2 className="text-h3">Ett förslag att börja med</h2>
      <p className="mt-1 text-muted">{samf ? 'Det här är vanligt i samfällighetsföreningar, varje år eller oftare. Ta bort det som inte rör er.' : 'Det här gör de flesta bostadsrättsföreningar, varje år eller oftare.'} Dagarna är ett förslag för en förening som har kalenderår som räkenskapsår. Ändra dem efteråt så att de stämmer med era stadgar.</p>
      <ul className="mt-4 ark">
        {forslag.map((f) => (
          <li key={f.text}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
              <input type="checkbox" checked={valda.has(f.text)} onChange={() => vaxla(f.text)} className="size-6 shrink-0 accent-ink" />
              <span className="min-w-0"><span className="block font-bold">{f.text}</span><span className="block text-help text-muted">{datumMedAr(forslagDag(f))}, sedan {upprepning(f.upprepning ?? 'arligen').toLowerCase()}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <FelRad text={fel} />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Knapp variant={primar ? 'primar' : undefined} type="submit" disabled={sparar}>{sparar ? 'Lägger in' : 'Lägg in de valda'}</Knapp>
        {annat && <Knapp variant="lank" onClick={annat}>Skriv en egen uppgift i stället</Knapp>}
        {stang && <Knapp variant="lank" onClick={stang}>Stäng</Knapp>}
      </div>
    </form>
  )
}

function UppgiftForm({ mig, personer, rubrik, start, spara, avbryt }: {
  mig: Mig; personer: [string, string][]; rubrik: string; start?: Arsuppgift; spara: (d: NyArsuppgift) => Promise<void>; avbryt: () => void
}) {
  const [text, setText] = useState(start?.text ?? '')
  const [datum, setDatum] = useState(start?.datum ?? '')
  const [uppr, setUppr] = useState(start?.upprepning ?? 'arligen')
  const [ansvarig, setAnsvarig] = useState(start ? start.ansvarigId ?? '' : mig.personId)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  // Den som var ansvarig kan ha lämnat styrelsen. Då står den kvar som val tills någon byter.
  const val = ansvarig && !personer.some(([id]) => id === ansvarig) ? [...personer, [ansvarig, 'En tidigare ledamot'] as [string, string]] : personer
  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 2) { setFel('Skriv vad som ska göras.'); return }
    if (!datum) { setFel('Välj dagen det ska vara klart nästa gång.'); return }
    setFel(''); setSparar(true)
    try { await spara({ text, datum, upprepning: uppr, typ: start?.typ ?? 'ovrigt', ansvarigId: ansvarig || null }) }
    catch (err) { setFel(`Uppgiften sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form onSubmit={skicka} noValidate className={`space-y-5 kort rounded-card border border-ink bg-card p-5 sm:p-6 ${start ? '' : 'mb-10'}`}>
      <h2 className="text-h3">{rubrik}</h2>
      <Falt etikett="Vad som ska göras" hjalp="Till exempel Hissbesiktning eller Gå igenom försäkringen.">
        <input required minLength={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} autoComplete="off" className={inmatning} />
      </Falt>
      <Falt etikett="Nästa gång det ska vara klart"><input type="date" required value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} /></Falt>
      <Falt etikett="Hur ofta">
        <select value={uppr} onChange={(e) => setUppr(e.target.value)} className={inmatning}>
          {UPPREPNING.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
      </Falt>
      <Falt etikett="Vem som ser till att det blir gjort">
        <select value={ansvarig} onChange={(e) => setAnsvarig(e.target.value)} className={inmatning}>
          {val.map(([id, n]) => <option key={id} value={id}>{n}{id === mig.personId ? ' (du)' : ''}</option>)}
          <option value="">Ingen särskild</option>
        </select>
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant={start ? undefined : 'primar'} type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara uppgiften'}</Knapp>
        <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>
      </div>
    </form>
  )
}
