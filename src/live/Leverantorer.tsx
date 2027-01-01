import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp, useFler } from '../ui'
import { useHitta } from './nyhetforslag'
import { andraLeverantor, taBortLeverantor, sattLeverantorTelefon, arOrdinarie, avvisaLeverantor, bekraftaBedrageri, foreslaLeverantor, godkannLeverantor, hamtaLeverantorer, hamtaNamn, hamtaRapporter, hamtaStyrelsen, havBlockering, type Leverantor, type Mig, type Rapport } from './data'
import { skrivUtBestridande } from './Bedrageri'
import { dagIhop as dag, felText, kr } from './text'
import { bankgiroForm } from './hjalp'
import { FelRad } from './FelRad'
import { Paminn } from './Paminn'
import { useVersion } from './nat'

// De leverantörer styrelsen litar på. En faktura till ett känt bankgiro spärras inte.
// Ett bankgiro som en ledamot lägger in gäller först när en annan har godkänt det, så att ingen ensam kan lägga in ett konto.
export function LeverantorSida({ mig, foreningId, farSkriva, farGodkanna }: { mig: Mig; foreningId: string; farSkriva: boolean; farGodkanna: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Leverantor[] | null>(null)
  const [namn, setNamn] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [ny, setNy] = useState(false)
  // Kom man hit från Sök står namnet redan i sökfältet.
  const [sok, setSok] = useState(useHitta('leverantorer', 'kanda', lista !== null))
  const [jamfor, setJamfor] = useState('')
  const [arbetar, setArbetar] = useState('')
  const [version, setVersion] = useVersion()
  const [rapporter, setRapporter] = useState<Rapport[]>([])
  const ordinarie = arOrdinarie(mig.roll)

  useEffect(() => {
    let borta = false
    Promise.all([hamtaLeverantorer(foreningId), hamtaRapporter(foreningId).catch(() => [] as Rapport[])]).then(async ([l, r]) => {
      const ids = [...l.flatMap((x) => [x.foreslagetAv, x.blockeradAv, x.telefonAv]), ...r.flatMap((x) => [x.rapporteradAv, x.bekraftadAv])]
      const n = await hamtaNamn([...new Set(ids.filter((x): x is string => !!x))]).catch(() => ({}))
      if (!borta) { setLista(l); setRapporter(r); setNamn(n); setFel('') }
    }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const bekrafta = async (r: Rapport) => {
    setArbetar(r.id)
    try {
      await bekraftaBedrageri(r.id)
      meddela(`Misstanken är bekräftad. Fakturor till bankgiro ${r.bankgiro} spärras nu i alla föreningar i Styrsam.`)
      setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Misstanken bekräftades inte. ${felText(e)}`) }
    setArbetar('')
  }
  const hav = async (l: Leverantor) => {
    setArbetar(l.id)
    try {
      await havBlockering(l.id)
      meddela(`${l.namn} är inte längre spärrad. Nästa faktura granskas som vanligt.`)
      setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Spärren hävdes inte. ${felText(e)}`) }
    setArbetar('')
  }

  const godkann = async (l: Leverantor) => {
    setArbetar(l.id)
    try {
      await godkannLeverantor(l.id)
      meddela(`Bankgirot ${l.foreslagetBankgiro} gäller nu för ${l.namn}. Fakturor dit spärras inte längre.`)
      setJamfor(''); setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Bankgirot godkändes inte. ${felText(e)}`) }
    setArbetar('')
  }
  const avvisa = async (l: Leverantor) => {
    setArbetar(l.id)
    try {
      await avvisaLeverantor(l.id)
      meddela(`Förslaget på bankgiro för ${l.namn} är borttaget.`)
      setJamfor(''); setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Förslaget togs inte bort. ${felText(e)}`) }
    setArbetar('')
  }

  const vantar = lista?.filter((l) => l.foreslagetBankgiro && !l.blockerad) ?? []
  const allaKanda = lista?.filter((l) => l.bankgiro && !l.blockerad) ?? []
  const q = sok.trim().toLowerCase()
  const kanda = allaKanda.filter((l) => !q || `${l.namn} ${l.orgnr ?? ''} ${l.bankgiro ?? ''} ${(l.bankgiro ?? '').replace('-', '')}`.toLowerCase().includes(q))
  const visade = useFler(kanda.length)
  const utan = lista?.filter((l) => !l.bankgiro && !l.foreslagetBankgiro && !l.blockerad) ?? []
  const sparrade = lista?.filter((l) => l.blockerad) ?? []
  const vem = (id: string | null) => (id === mig.personId ? 'Du' : id ? namn[id] ?? 'En ledamot' : 'En ledamot')

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Leverantörer"
        ingress="De leverantörer styrelsen litar på och deras bankgiron."
        forklaring={<p>En faktura till ett känt bankgiro spärras inte. Alla andra spärras tills någon har ringt leverantören. Ett bankgiro som en ledamot lägger in gäller först när en annan har godkänt det.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!lista && !fel && <Skelett rader={3} />}
      {lista && farSkriva && (ny
        ? <NyLeverantor foreningId={foreningId} klar={(text) => { setNy(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
        : <div className="mb-10"><Knapp variant="primar" onClick={() => setNy(true)}>Lägg in en leverantör</Knapp></div>)}

      {rapporter.length > 0 && (
        <section aria-labelledby="misstankta" className="mb-12" data-test="misstankta">
          <h2 id="misstankta" className="text-h3">Misstänkta bedrägerier</h2>
          <p className="mt-1 text-muted">Fakturor som styrelsen har avvisat som misstänkt bedrägeri. När en annan ordinarie ledamot än den som larmade har bekräftat misstanken spärras bankgirot i alla föreningar i Styrsam. Bara numret delas, aldrig vilken förening som larmade.</p>
          <ul className="mt-4 ark">
            {rapporter.map((r) => (
              <li key={r.id}>
                <p className="font-bold">{r.leverantor}</p>
                <p className="text-muted">Faktura {r.fakturanummer} på {kr(r.belopp)}. <span className="whitespace-nowrap">Bankgiro <span className="font-bold tabular-nums text-ink">{r.bankgiro}</span>.</span> {vem(r.rapporteradAv)} larmade {dag(r.rapporterad)}{r.orsak ? `: ${r.orsak}` : ''}.</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                  {r.bekraftad ? <Markning ton="klar">Bekräftad av {vem(r.bekraftadAv).toLowerCase() === 'du' ? 'dig' : vem(r.bekraftadAv)} {dag(r.bekraftad)}</Markning>
                    : r.rapporteradAv === mig.personId ? <Markning>Du larmade, en annan ordinarie ledamot bekräftar</Markning>
                    : ordinarie && farSkriva ? <Knapp disabled={arbetar === r.id} onClick={() => bekrafta(r)}>Bekräfta misstanken<span className="sr-only"> om {r.leverantor}</span></Knapp>
                    : <Markning>Väntar på en ordinarie ledamot</Markning>}
                  <Knapp variant="lank" onClick={() => skrivUtBestridande(mig.forening?.namn ?? 'Föreningen', r, meddela)}>Skriv ut bestridandet<span className="sr-only"> till {r.leverantor}</span></Knapp>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sparrade.length > 0 && (
        <section aria-labelledby="sparrade" className="mb-12" data-test="sparrade">
          <h2 id="sparrade" className="text-h3">Spärrade leverantörer</h2>
          <p className="mt-1 text-muted">Alla fakturor från dem stoppas. Spärren hävs av en annan ordinarie ledamot än den som spärrade, om det var fel.</p>
          <ul className="mt-4 ark">
            {sparrade.map((l) => (
              <li key={l.id} data-traff={l.id}>
                <p className="font-bold">{l.namn}</p>
                <p className="text-muted">{vem(l.blockeradAv)} spärrade {dag(l.blockerad!)}{l.blockeradSkal ? `: ${l.blockeradSkal}` : ''}.</p>
                <div className="mt-3">
                  {l.blockeradAv === mig.personId ? <Markning>Du spärrade bankgirot. En annan ordinarie ledamot kan häva spärren</Markning>
                    : ordinarie && farSkriva ? <Knapp variant="lank" disabled={arbetar === l.id} onClick={() => hav(l)}>Häv spärren<span className="sr-only"> för {l.namn}</span></Knapp>
                    : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {vantar.length > 0 && (
        <section aria-labelledby="vantar" className="mb-12">
          <h2 id="vantar" className="text-h3">Väntar på godkännande</h2>
          <p className="mt-1 text-muted">Bankgirot gäller först när en annan ledamot än den som lade in det har godkänt det.</p>
          <ul className="mt-4 ark">
            {vantar.map((l) => {
              const min = l.foreslagetAv === mig.personId
              return (
                <li key={l.id} data-traff={l.id}>
                  <p className="font-bold">{l.namn}</p>
                  {l.bankgiro
                    ? <p className="text-muted">Nytt bankgiro <span className="whitespace-nowrap font-bold tabular-nums text-ink">{l.foreslagetBankgiro}</span> i stället för <span className="whitespace-nowrap tabular-nums">{l.bankgiro}</span>. {vem(l.foreslagetAv)} ringde leverantören och bekräftade det{l.foreslagetNar ? ` ${dag(l.foreslagetNar)}` : ''}. Till dess spärras fakturor till det nya bankgirot.</p>
                    : <p className="text-muted">Bankgiro <span className="whitespace-nowrap font-bold tabular-nums text-ink">{l.foreslagetBankgiro}</span>.{l.orgnr ? ` Organisationsnummer ${l.orgnr}.` : ''} {vem(l.foreslagetAv)} lade in det{l.foreslagetNar ? ` ${dag(l.foreslagetNar)}` : ''}.</p>}
                  {jamfor === l.id ? (
                    <div className="mt-3 kort rounded-card border border-ink bg-card p-4">
                      <p>Jämför <span className="whitespace-nowrap font-bold tabular-nums">{l.foreslagetBankgiro}</span> med avtalet eller med en faktura från {l.namn} som redan är betald. Är du osäker, ring leverantören på numret i avtalet.</p>
                      <div className="mt-4 flex flex-wrap items-center gap-4">
                        <Knapp disabled={arbetar === l.id} onClick={() => godkann(l)}>Bankgirot stämmer</Knapp>
                        <Knapp variant="lank" onClick={() => setJamfor('')}>Avbryt</Knapp>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                      {min ? <Markning>Du lade in det, en annan ledamot godkänner</Markning>
                        : farGodkanna ? <Knapp onClick={() => setJamfor(l.id)}>Godkänn bankgirot</Knapp>
                        : <Markning>Väntar på en ledamot</Markning>}
                      {farSkriva && <Knapp variant="lank" disabled={arbetar === l.id} onClick={() => avvisa(l)}>Ta bort förslaget<span className="sr-only"> för {l.namn}</span></Knapp>}
                    </div>
                  )}
                  {farSkriva && (min || !farGodkanna) && jamfor !== l.id && (
                    <Paminn foreningId={foreningId} minNamn={mig.namn} etikett="Påminn om bankgirot" skal={`till ${l.namn}`} om={{ typ: 'bankgiro', leverantor: l.namn }}
                      vem={async () => (await hamtaStyrelsen(foreningId)).filter((p, i, a) => arOrdinarie(p.roll) && p.personId !== mig.personId && p.personId !== l.foreslagetAv && a.findIndex((x) => x.personId === p.personId) === i)}
                      ingen="Ingen annan ordinarie ledamot finns i Styrsam. Bjud in en till under Styrelsen." />
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {lista && (
        <section aria-labelledby="kanda">
          <h2 id="kanda" className="text-h3">Kända bankgiron</h2>
          {(allaKanda.length > 10 || q !== '') && (
            <label className="mt-3 block max-w-md">
              <span className="mb-2 block font-bold">Sök leverantör</span>
              <input type="search" value={sok} onChange={(e) => { setSok(e.target.value); visade.fran() }} placeholder="Namn eller bankgiro" autoComplete="off" className={inmatning} data-test="leverantor-sok" />
            </label>
          )}
          {q !== '' && allaKanda.length > 0 && kanda.length === 0 && <p className="mt-4 text-muted">Ingen leverantör med bekräftat bankgiro stämmer med sökningen.</p>}
          {allaKanda.length > 0 && kanda.length === 0 ? null : kanda.length === 0
            ? <p className="mt-2 text-muted">Inga än. Då spärras den första fakturan från varje leverantör. Spärren släpper när någon har ringt och kontrollerat bankgirot. Lägg in leverantören här i förväg, så slipper ni det.</p>
            : (
              <ul className="mt-4 ark">
                {kanda.slice(0, visade.visas).map((l) => (
                  <li key={l.id} data-traff={l.id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                    <span className="mr-auto min-w-0">
                      <span className="block font-bold">{l.namn}</span>
                      {l.orgnr && <span className="block text-help text-muted">Organisationsnummer {l.orgnr}</span>}
                    </span>
                    <span className="whitespace-nowrap tabular-nums">Bankgiro <span className="font-bold">{l.bankgiro}</span></span>
                    <TelefonRad l={l} farSkriva={farSkriva} vem={vem} klar={(text) => { meddela(text); setVersion((v) => v + 1) }} />
                    {farSkriva && <Ratta l={l} ordinarie={ordinarie} klar={(text) => { meddela(text); setVersion((v) => v + 1) }} />}
                  </li>
                ))}
              </ul>
            )}
          {visade.knapp}
          {kanda.length > 0 && <p className="mt-4 max-w-prose text-help text-muted">Ett känt bankgiro ändras aldrig här. Byter leverantören bankgiro spärras nästa faktura. En ledamot ringer leverantören på numret i avtalet, och en annan godkänner det nya innan det gäller.</p>}
        </section>
      )}
      {utan.length > 0 && (
        <section aria-labelledby="utan" className="mt-12">
          <h2 id="utan" className="text-h3">Utan bekräftat bankgiro</h2>
          <p className="mt-1 max-w-prose text-muted">Nästa faktura från dem spärras tills någon har ringt leverantören. Spara numret från avtalet, så står det på fakturan när det är dags att ringa.</p>
          <ul className="mt-4 ark">
            {utan.map((l) => (
              <li key={l.id} data-traff={l.id} className="flex flex-wrap items-baseline gap-x-6">
                <span className="block w-full font-bold">{l.namn}</span>
                {l.orgnr && <span className="block w-full text-help text-muted">Organisationsnummer {l.orgnr}</span>}
                <TelefonRad l={l} farSkriva={farSkriva} vem={vem} klar={(text) => { meddela(text); setVersion((v) => v + 1) }} />
                {farSkriva && <Ratta l={l} ordinarie={ordinarie} klar={(text) => { meddela(text); setVersion((v) => v + 1) }} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function NyLeverantor({ foreningId, klar }: { foreningId: string; klar: (text: string) => void }) {
  const [f, setF] = useState({ namn: '', orgnr: '', bankgiro: '', telefon: '' })
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const satt = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (f.namn.trim().length < 2) { setFel('Skriv leverantörens namn.'); return }
    const bg = bankgiroForm(f.bankgiro)
    if (!/^\d{3,4}-\d{4}$/.test(bg)) { setFel('Skriv bankgirot med sju eller åtta siffror, till exempel 5512-0937.'); return }
    if (f.telefon.trim() && !TELEFON.test(f.telefon.trim())) { setFel('Skriv telefonnumret med siffror, eller lämna fältet tomt.'); return }
    setFel(''); setSparar(true)
    try {
      const id = await foreslaLeverantor(foreningId, { ...f, bankgiro: bg })
      const utanNummer = f.telefon.trim() !== '' && !(await sattLeverantorTelefon(id, f.telefon).then(() => true, () => false))
      klar(`${utanNummer ? 'Telefonnumret sparades inte, försök igen vid leverantören. ' : ''}${f.namn.trim()} är inlagd med bankgiro ${bg}. Det gäller när en annan ledamot har godkänt det. Den ledamoten ser det på Idag.`)
    } catch (err) {
      setFel(`Leverantören sparades inte. ${felText(err)}`)
      setSparar(false)
    }
  }
  return (
    <form onSubmit={spara} noValidate className="mb-10 space-y-5 kort rounded-card border border-ink bg-card p-5 sm:p-6">
      <h2 className="text-h3">Lägg in en leverantör</h2>
      <p className="text-muted">Lägg in de leverantörer ni redan betalar till, som el, städning och försäkring. Skriv av bankgirot från avtalet eller från en faktura som redan är betald, inte från en ny faktura.</p>
      <Falt etikett="Leverantör"><input required minLength={2} value={f.namn} onChange={satt('namn')} maxLength={200} autoComplete="off" className={inmatning} /></Falt>
      <Falt etikett="Organisationsnummer" hjalp="Frivilligt. Då känner Styrsam igen leverantören även om namnet skrivs lite olika.">
        <input value={f.orgnr} onChange={satt('orgnr')} maxLength={11} inputMode="numeric" autoComplete="off" className={inmatning} />
      </Falt>
      <Falt etikett="Bankgiro"><input required value={f.bankgiro} onChange={satt('bankgiro')} inputMode="numeric" maxLength={9} autoComplete="off" className={inmatning} /></Falt>
      <Falt etikett="Telefonnummer från avtalet" hjalp="Frivilligt. Det visas när en faktura är spärrad och någon ska ringa. Ta det aldrig från en faktura.">
        <input type="tel" inputMode="tel" value={f.telefon} onChange={satt('telefon')} maxLength={20} autoComplete="off" className={inmatning} />
      </Falt>
      <p className="flex items-start gap-2 text-muted"><Ikon namn="profil" className="mt-0.5 size-5 shrink-0" />En annan ledamot godkänner bankgirot innan det gäller.</p>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar leverantören' : 'Spara leverantören'}</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

const TELEFON = /^[0-9+][0-9 ()-]{5,19}$/

// Namnet eller numret blev fel. Bankgirot ändras aldrig här, det går bara med ett samtal och två ledamöter.
function Ratta({ l, ordinarie, klar }: { l: Leverantor; ordinarie: boolean; klar: (text: string) => void }) {
  const [oppen, setOppen] = useState<'' | 'ratta' | 'bort'>('')
  const [namn, setNamn] = useState(l.namn), [orgnr, setOrgnr] = useState(l.orgnr ?? '')
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const gor = async (vad: () => Promise<void>, text: string) => {
    setFel(''); setSparar(true)
    try { await vad(); setOppen(''); klar(text) } catch (e) { setFel(felText(e)) }
    setSparar(false)
  }
  if (oppen === '') return <Knapp variant="lank" onClick={() => { setNamn(l.namn); setOrgnr(l.orgnr ?? ''); setFel(''); setOppen('ratta') }}>Rätta<span className="sr-only"> uppgifterna om {l.namn}</span></Knapp>
  return (
    <form noValidate className="mt-2 w-full space-y-4" data-test="ratta-leverantor" onSubmit={(e) => { e.preventDefault(); if (namn.trim().length < 2) { setFel('Skriv leverantörens namn.'); return } void gor(() => andraLeverantor(l.id, { namn, orgnr }), `Uppgifterna om ${namn.trim()} är rättade.`) }}>
      <Falt etikett="Leverantör"><input required className={inmatning} value={namn} maxLength={200} autoComplete="off" onChange={(e) => setNamn(e.target.value)} /></Falt>
      <Falt etikett="Organisationsnummer" hjalp="Frivilligt."><input className={inmatning} value={orgnr} maxLength={13} inputMode="numeric" autoComplete="off" onChange={(e) => setOrgnr(e.target.value)} /></Falt>
      <FelRad text={fel} />
      {oppen === 'bort' ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="font-bold">Ta bort {l.namn}?</span>
          <Knapp disabled={sparar} onClick={() => void gor(() => taBortLeverantor(l.id), `${l.namn} är borttagen.`)}>Ja, ta bort</Knapp>
          <Knapp variant="lank" onClick={() => setOppen('ratta')}>Nej</Knapp>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Knapp type="submit" disabled={sparar}>Spara</Knapp>
          <Knapp variant="lank" onClick={() => setOppen('')}>Avbryt</Knapp>
          {ordinarie && <Knapp variant="lank" onClick={() => { setFel(''); setOppen('bort') }}>Ta bort leverantören</Knapp>}
        </div>
      )}
    </form>
  )
}

// Numret från avtalet. Det visas vid en spärrad faktura, så att den som ringer inte tar numret på fakturan.
function TelefonRad({ l, farSkriva, vem, klar }: { l: Leverantor; farSkriva: boolean; vem: (id: string | null) => string; klar: (text: string) => void }) {
  const { meddelaFel } = useApp()
  const [oppen, setOppen] = useState(false)
  const [nr, setNr] = useState(l.telefon ?? '')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    setSparar(true)
    try {
      await sattLeverantorTelefon(l.id, nr)
      setOppen(false)
      klar(nr.trim() ? `Numret till ${l.namn} är sparat. Det visas när en faktura från dem är spärrad.` : `Numret till ${l.namn} är borttaget.`)
    } catch (e) { meddelaFel(`Numret sparades inte. ${felText(e)}`) }
    setSparar(false)
  }
  if (oppen) return (
    <form onSubmit={spara} noValidate className="mt-2 w-full" data-test="telefon-form">
      <Falt etikett={`Telefonnummer till ${l.namn}`} hjalp="Ta numret från avtalet eller från leverantörens webbplats, aldrig från en faktura eller ett mejl.">
        <input className={inmatning} type="tel" inputMode="tel" maxLength={20} autoComplete="off" value={nr} onChange={(e) => setNr(e.target.value)} />
      </Falt>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Knapp type="submit" disabled={sparar}>Spara numret</Knapp>
        <Knapp variant="lank" onClick={() => { setOppen(false); setNr(l.telefon ?? '') }}>Avbryt</Knapp>
      </div>
    </form>
  )
  return (
    <>
    <span className="block w-full text-help text-muted" data-test="telefon">
      {l.telefon
        ? <>Telefon <a href={`tel:${l.telefon.replace(/[^0-9+]/g, '')}`} className="py-3 font-bold text-ink underline">{l.telefon}</a>, från avtalet{l.telefonAv ? `, sparat av ${vem(l.telefonAv).toLowerCase() === 'du' ? 'dig' : vem(l.telefonAv)}` : ''}. </>
        : 'Inget telefonnummer sparat. '}
    </span>
    {farSkriva && <Knapp variant="lank" onClick={() => setOppen(true)}>{l.telefon ? 'Ändra numret' : 'Lägg in numret från avtalet'}<span className="sr-only"> till {l.namn}</span></Knapp>}
    </>
  )
}
