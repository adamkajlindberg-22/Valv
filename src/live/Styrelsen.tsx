import { useEffect, useRef, useState } from 'react'
import { angraTid, avbrytUppskjutet, Etikett, Falt, inmatning, Knapp, Kort, Markning, Ordlista, Sidhuvud, Skelett, skjutUpp, useApp } from '../ui'
import { BjudInStyrelsen, NyaLankar, ROLLNAMN, type NyLank } from './BjudIn'
import { avslutaUppdrag, bytUppdrag, dragTillbaka, farBjudaIn, fornyInbjudan, hamtaInbjudningar, hamtaKontakter, hamtaStyrelsen, inbjudanGammal, inbjudanUte, sattFirmatecknare, STYRELSEROLLER, type Inbjudan, type Kontakt, type Ledamot, type Mig } from './data'
import { FelRad } from './FelRad'
import { Ring } from './Handelse'
import { MittNummer } from './MinaUppgifter'
import { datumMedAr, felText, uppraknat } from './text'

// Styrelsen: vilka som sitter, hur man når dem, inbjudningar och att avsluta ett uppdrag.

const rollnamn = (r: string) => ROLLNAMN[r] ?? 'Ledamot'
const datum = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })

// Registreringen avgör vilka som tecknar firman. Föreningen för in det själv här när den är klar.
function Firmatecknare({ samf, foreningId, ledamoter, klar }: { samf: boolean; foreningId: string; ledamoter: Ledamot[]; klar: (text?: string, fore?: string[]) => void }) {
  const personer = [...new Map(ledamoter.filter((l) => STYRELSEROLLER.includes(l.roll)).map((l) => [l.personId, l])).values()]
  const fore = personer.filter((l) => ledamoter.some((x) => x.personId === l.personId && x.firmatecknare)).map((l) => l.personId)
  const [valda, setValda] = useState(fore)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (valda.length === fore.length && valda.every((v) => fore.includes(v))) { klar(); return }
    setFel(''); setSparar(true)
    const namn = personer.filter((p) => valda.includes(p.personId)).map((p) => p.namn)
    try { await sattFirmatecknare(foreningId, valda); klar(namn.length ? `Sparat. ${uppraknat(namn)} är firmatecknare i Styrsam.` : 'Sparat. Ingen är firmatecknare i Styrsam.', fore) }
    catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form noValidate onSubmit={spara} className="mt-6 max-w-xl" data-test="firmatecknare">
      <fieldset>
        <legend className="font-bold">Vilka tecknar föreningens firma?</legend>
        <p className="mt-1 text-help text-muted">Kryssa för dem som står på {samf ? 'Lantmäteriets registerutdrag' : 'registreringsbeviset från Bolagsverket'}, först när den nya styrelsen är registrerad där. En firmatecknare får i Styrsam bjuda in, byta och avsluta uppdrag och beställa, precis som ordföranden. Det du ändrar här ändrar ingenting hos {samf ? 'Lantmäteriet' : 'Bolagsverket'} eller banken.</p>
        <div className="mt-3">
          {personer.map((p) => (
            <label key={p.personId} className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={valda.includes(p.personId)} onChange={(e) => setValda(e.target.checked ? [...valda, p.personId] : valda.filter((v) => v !== p.personId))} className="size-6 shrink-0 accent-[var(--c-ink)]" />
              <span>{p.namn}, {rollnamn(p.roll).toLowerCase()}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <FelRad text={fel} />
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="primar" disabled={sparar}>{sparar ? 'Sparar' : 'Spara firmatecknarna'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// Efter stämman eller det konstituerande mötet: samma person, ett nytt uppdrag. Ingen ny inbjudan behövs.
function BytUppdrag({ samf, l, harRoller, klar }: { samf: boolean; l: Ledamot; harRoller: string[]; klar: (text?: string) => void }) {
  const val = STYRELSEROLLER.filter((r) => !harRoller.includes(r))
  const [ny, setNy] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ny) { setFel('Välj det nya uppdraget.'); return }
    setFel(''); setSparar(true)
    try { await bytUppdrag(l.rollId, ny); klar(`${l.namn} är nu ${rollnamn(ny).toLowerCase()}. Uppdraget som ${rollnamn(l.roll).toLowerCase()} är avslutat och finns kvar i historiken.`) }
    catch (x) { setFel(`Uppdraget byttes inte. ${felText(x)}`); setSparar(false) }
  }
  return (
    <form noValidate onSubmit={spara} className="mt-2 w-full max-w-md space-y-4" data-test="byt-uppdrag">
      <Falt etikett={`Nytt uppdrag för ${l.namn}`} hjalp={`Det nya gäller från i dag. Firmatecknare ändras först när ${samf ? 'Lantmäteriet' : 'Bolagsverket'} har registrerat den nya styrelsen. Då ändrar du det längre ned på sidan.`}>
        <select value={ny} onChange={(e) => setNy(e.target.value)} className={inmatning}>
          <option value="">Välj uppdrag</option>
          {val.map((r) => <option key={r} value={r}>{rollnamn(r)}</option>)}
        </select>
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="primar" disabled={sparar}>{sparar ? 'Byter' : 'Byt uppdrag'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

export function StyrelseSida({ mig, foreningId, foreningNamn }: { mig: Mig; foreningId: string; foreningNamn: string }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [ledamoter, setLedamoter] = useState<Ledamot[] | null>(null)
  const [inbjudningar, setInbjudningar] = useState<Inbjudan[]>([])
  const [farBjuda, setFarBjuda] = useState(false)
  const [fel, setFel] = useState('')
  const [nya, setNya] = useState<{ lankar: NyLank[]; igen: boolean } | null>(null)
  const [fornyar, setFornyar] = useState('')
  const [borttagna, setBorttagna] = useState<Set<string>>(new Set())
  const [avslutas, setAvslutas] = useState<Set<string>>(new Set())
  // Revisorn väljs av stämman. Uppdraget avslutas först när det är bekräftat.
  const [bekraftaRevisor, setBekraftaRevisor] = useState('')
  const [andra, setAndra] = useState(false)
  const [byter, setByter] = useState('')
  const [firma, setFirma] = useState(false)
  const timers = useRef(new Map<string, number>())

  // Numren och adresserna får aldrig stoppa sidan. Går de inte att hämta visas listan som förut.
  const [kontakter, setKontakter] = useState<Kontakt[] | null>(null)
  const [mittNummer, setMittNummer] = useState(false)

  const [version, setVersion] = useState(0)
  useEffect(() => {
    let borta = false
    Promise.all([hamtaStyrelsen(foreningId), farBjudaIn(foreningId), hamtaKontakter(foreningId).catch(() => null)])
      .then(async ([l, far, k]) => {
        const i = far ? await hamtaInbjudningar(foreningId) : []
        if (!borta) { setLedamoter(l); setKontakter(k); setFarBjuda(far); setInbjudningar(i); setFel('') }
      })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const visaNya = (lankar: NyLank[], igen = false) => {
    setNya({ lankar, igen })
    setVersion((v) => v + 1)
    requestAnimationFrame(() => document.getElementById('bjud-in')?.scrollIntoView({ block: 'start' }))
  }

  // Skicka igen: en ny länk till samma person. Den gamla slutar fungera.
  const igen = async (i: Inbjudan) => {
    if (!i.epost) return
    setFornyar(i.id)
    try { visaNya([{ nyckel: await fornyInbjudan(i.id), roll: i.roll, epost: i.epost }], true) }
    catch (err) { meddelaFel(`Det gick inte att skapa en ny länk. ${felText(err)}`) }
    setFornyar('')
  }

  const ta = (i: Inbjudan) => {
    setBorttagna((b) => new Set(b).add(i.id))
    const timer = skjutUpp(async () => {
      timers.current.delete(i.id)
      try { await dragTillbaka(i.id) } catch (err) { meddelaFel(`Inbjudan kunde inte dras tillbaka. ${felText(err)}`) }
      setBorttagna((b) => { const n = new Set(b); n.delete(i.id); return n })
      setVersion((v) => v + 1)
    })
    timers.current.set(i.id, timer)
    meddela(inbjudanUte(i) ? `Inbjudan som ${rollnamn(i.roll).toLowerCase()} tas bort om ${angraTid()}.` : `Inbjudan som ${rollnamn(i.roll).toLowerCase()} dras tillbaka om ${angraTid()}. Sedan fungerar länken inte längre.`, () => {
      const t = timers.current.get(i.id)
      if (t === undefined) { meddela('Inbjudan är redan tillbakadragen. Skapa en ny om det blev fel.'); return false }
      avbrytUppskjutet(t); timers.current.delete(i.id)
      setBorttagna((b) => { const n = new Set(b); n.delete(i.id); return n })
    })
  }

  // Vid styrelsebytet. Sparas när ångra-tiden har gått, och då upphör behörigheten direkt.
  const avsluta = (l: Ledamot) => {
    const nyckel = 'roll-' + l.rollId
    // Den som har fler uppdrag ser föreningen också efteråt.
    const kvar = (ledamoter ?? []).filter((x) => x.personId === l.personId && x.rollId !== l.rollId && !avslutas.has(x.rollId)).map((x) => rollnamn(x.roll).toLowerCase()).join(' och ')
    setAvslutas((a) => new Set(a).add(l.rollId))
    const sluta = () => setAvslutas((a) => { const n = new Set(a); n.delete(l.rollId); return n })
    const timer = skjutUpp(async () => {
      timers.current.delete(nyckel)
      try {
        await avslutaUppdrag(l.rollId)
        meddela(kvar ? `${l.namn} är inte längre ${rollnamn(l.roll).toLowerCase()}, men är kvar som ${kvar} och ser föreningen som förut.`
          : `${l.namn} har inte längre något uppdrag i ${foreningNamn} och kan inte längre se föreningen i Styrsam. Det ${l.namn.split(' ')[0]} har gjort finns kvar i loggen.`)
      } catch (err) { meddelaFel(`Uppdraget kunde inte avslutas. ${felText(err)}`) }
      sluta()
      setVersion((v) => v + 1)
    })
    timers.current.set(nyckel, timer)
    meddela(`Uppdraget för ${l.namn} som ${rollnamn(l.roll).toLowerCase()} avslutas om ${angraTid()}. ${kvar ? `${l.namn.split(' ')[0]} är kvar som ${kvar}.` : `Sedan kan ${l.namn.split(' ')[0]} inte längre se föreningen.`}`, () => {
      const t = timers.current.get(nyckel)
      if (t === undefined) { meddela('Uppdraget är redan avslutat. Bjud in personen igen om det blev fel.'); return false }
      avbrytUppskjutet(t); timers.current.delete(nyckel)
      sluta()
    })
  }

  const synliga = inbjudningar.filter((i) => !borttagna.has(i.id))
  const kontakt = (id: string) => kontakter?.find((k) => k.personId === id)
  const mitt = kontakt(mig.personId)
  // Den som har två uppdrag står på två rader, men numret behöver bara stå på den första.
  const forsta = (l: Ledamot) => ledamoter!.find((x) => x.personId === l.personId)?.rollId === l.rollId
  const andrasEpost = [...new Set((ledamoter ?? []).filter((l) => l.roll !== 'revisor' && l.personId !== mig.personId).map((l) => kontakt(l.personId)?.epost).filter((x): x is string => !!x))]

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Styrelsen"
        ingress={farBjuda ? 'Alla med ett pågående uppdrag i föreningen, och hur du når dem. Här bjuder du också in nya ledamöter.' : 'Alla med ett pågående uppdrag i föreningen, och hur du når dem.'}
        forklaring={<Ordlista ord={['attest', 'firmatecknare', 'suppleant']} />} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!ledamoter && !fel && <Skelett rader={3} />}
      {ledamoter && ledamoter.length > 1 && farBjuda && !nya && (
        <div className="mb-8"><Knapp onClick={() => {
          const h = document.getElementById('bjud-in')
          h?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
          h?.closest('section')?.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true })
        }}>Bjud in någon</Knapp></div>
      )}
      {ledamoter && (
        <ul className="ark">
          {ledamoter.map((l) => (
            <li key={l.rollId} data-traff={l.rollId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="w-full font-bold">{l.namn}{l.personId === mig.personId ? ' (du)' : ''}</span>
              <span className="flex-1 text-muted">{rollnamn(l.roll)}{l.firmatecknare ? ', firmatecknare' : ''}</span>
              {andra && farBjuda && l.personId !== mig.personId && byter !== l.rollId && (avslutas.has(l.rollId)
                ? <Markning>Avslutas</Markning>
                : (
                  <span className="mt-1 flex w-full flex-wrap items-center gap-x-6 gap-y-2">
                    {STYRELSEROLLER.includes(l.roll) && <Knapp onClick={() => setByter(l.rollId)}>Byt uppdrag<span className="sr-only"> för {l.namn}</span></Knapp>}
                    {l.roll === 'revisor' && bekraftaRevisor !== l.rollId
                      ? <Knapp onClick={() => setBekraftaRevisor(l.rollId)}>Avsluta uppdraget</Knapp>
                      : <Knapp variant={l.roll === 'revisor' ? 'sekundar' : 'lank'} onClick={() => { setBekraftaRevisor(''); avsluta(l) }}>{l.roll === 'revisor' ? 'Ja, stämman har valt en ny revisor' : 'Avsluta uppdraget'}</Knapp>}
                  </span>
                ))}
              {andra && byter === l.rollId && !avslutas.has(l.rollId) && (
                <BytUppdrag samf={!!mig.forening?.samfallighet} l={l} harRoller={ledamoter.filter((x) => x.personId === l.personId).map((x) => x.roll)}
                  klar={(text) => { setByter(''); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
              )}
              {bekraftaRevisor === l.rollId && !avslutas.has(l.rollId) && (
                <span className="w-full text-help">Revisorn väljs av stämman och granskar styrelsen. Avsluta bara uppdraget när stämman har valt en annan revisor. <Knapp variant="lank" onClick={() => setBekraftaRevisor('')}>Avbryt</Knapp></span>
              )}
              {l.mandatTill && <span className="w-full text-help text-muted">Uppdraget gäller till {datumMedAr(l.mandatTill)}</span>}
              {forsta(l) && kontakt(l.personId) && l.personId !== mig.personId && (
                <span className="flex w-full flex-wrap items-center gap-x-8" data-test="ledamot-kontakt">
                  {kontakt(l.personId)!.telefon && <Ring nr={kontakt(l.personId)!.telefon!} namn={l.namn} />}
                  {kontakt(l.personId)!.epost && <a href={`mailto:${kontakt(l.personId)!.epost}`} className="inline-flex min-h-12 items-center underline decoration-line decoration-2 underline-offset-4 [overflow-wrap:anywhere]"><span><span className="sr-only">Mejla {l.namn}, </span>{kontakt(l.personId)!.epost}</span></a>}
                </span>
              )}
              {forsta(l) && l.personId === mig.personId && mitt && (mittNummer
                ? <MittNummer nummer={mitt.telefon} klar={(text) => { setMittNummer(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
                : mitt.telefon
                  ? <span className="flex w-full flex-wrap items-center gap-x-6"><span className="whitespace-nowrap">{mitt.telefon}</span><Knapp variant="lank" onClick={() => setMittNummer(true)}>Ändra ditt nummer</Knapp></span>
                  : <span className="w-full"><span className="block text-help text-muted">De andra ser inget telefonnummer till dig.</span><Knapp variant="lank" onClick={() => setMittNummer(true)}>Lägg in ditt telefonnummer</Knapp></span>)}
            </li>
          ))}
        </ul>
      )}
      {andrasEpost.length > 1 && <p className="mt-3"><a href={`mailto:${andrasEpost.join(',')}`} className="inline-flex min-h-12 items-center font-bold underline decoration-line decoration-2 underline-offset-4" data-test="mejla-alla">Mejla hela styrelsen</a></p>}

      {ledamoter && farBjuda && (
        <section aria-labelledby="bjud-in" className="mt-10">
          <h2 id="bjud-in" className="scroll-mt-24 text-h3">{(ledamoter.length <= 1) ? 'Bjud in hela styrelsen' : 'Bjud in till styrelsen'}</h2>
          {nya
            ? <NyaLankar lankar={nya.lankar} igen={nya.igen} foreningNamn={foreningNamn} minNamn={mig.namn} fler={() => setNya(null)} />
            : <BjudInStyrelsen samf={!!mig.forening?.samfallighet} foreningId={foreningId} finns={ledamoter.map((l) => l.roll)} klar={(l) => visaNya(l)} />}

          {synliga.length > 0 && (
            <div className="mt-10">
              <h3 className="font-bold">Inbjudningar som väntar</h3>
              <ul className="mt-3 ark">
                {synliga.map((i) => (
                  <li key={i.id} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <span className="min-w-0 sm:min-w-40 sm:flex-1">
                      <span className="block font-bold">{rollnamn(i.roll)}</span>
                      <span className="text-help text-muted">{i.epost ? `Till ${i.epost}, som inte har tackat ja än.` : 'Ingen har tackat ja än.'} Skapad {datum(i.skapad)}, {inbjudanUte(i) ? 'gällde' : 'gäller'} till {datum(i.giltigTill)}.</span>
                      {inbjudanUte(i) ? <span className="block text-help font-bold text-err">Länken har gått ut. Skapa en ny och skicka den, eller ta bort inbjudan.</span> : inbjudanGammal(i) && <span className="block text-help font-bold">Inget svar på mer än tre dagar. Fråga om mejlet kom fram, eller skapa en ny länk och skicka den.</span>}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-6 gap-y-1">
                      {i.epost && <Knapp onClick={() => igen(i)} disabled={fornyar === i.id}>{fornyar === i.id ? 'Skapar länk' : 'Ny länk'}</Knapp>}
                      <Knapp variant="lank" onClick={() => ta(i)}>{inbjudanUte(i) ? 'Ta bort' : 'Dra tillbaka'}</Knapp>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {ledamoter && !farBjuda && (
        <div className="mt-8"><Etikett>Ordföranden och firmatecknarna bjuder in nya ledamöter.</Etikett></div>
      )}
      {ledamoter && farBjuda && (
        <section aria-labelledby="andra-rubrik" className="mt-12 border-t border-line pt-8">
          <h2 id="andra-rubrik" className="text-h3">När styrelsen ändras</h2>
          <p className="mt-2 max-w-prose">Byt uppdrag för den som sitter kvar men får en ny roll, till exempel efter stämman. Avsluta uppdraget för den som lämnar. Behörigheten upphör direkt, och det personen har gjort finns kvar i loggen. Ditt eget uppdrag avslutas av den som tar över efter dig.</p>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
            <Knapp onClick={() => setAndra(!andra)}>{andra ? 'Klar med ändringarna' : 'Byt eller avsluta ett uppdrag'}</Knapp>
            {!firma && <Knapp onClick={() => setFirma(true)}>Ändra firmatecknare</Knapp>}
          </div>
          {andra && <p className="mt-3 text-help text-muted">Knapparna Byt uppdrag och Avsluta uppdraget visas nu vid varje person i listan ovan.</p>}
          {firma && <Firmatecknare samf={!!mig.forening?.samfallighet} foreningId={foreningId} ledamoter={ledamoter} klar={(text, fore) => {
            setFirma(false)
            if (!text) return
            setVersion((v) => v + 1)
            meddela(text, fore && (() => { sattFirmatecknare(foreningId, fore).then(() => setVersion((v) => v + 1), (e) => meddelaFel(`Det gick inte att ångra. ${felText(e)}`)) }))
          }} />}
        </section>
      )}
    </div>
  )
}
