import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp, Mer } from '../ui'
import {
  anmarkningAtgardad, hamtaBesiktningar, hamtaDokument, lokalIdag, nyAnmarkning, senasteBesiktningar, sparaBesiktning, taBortBesiktning,
  type Anmarkning, type Besiktning, type Besiktningstyp, type Dok, type NyBesiktning,
} from './data'
import { oppnaFil } from './hjalp'
import { dagarTill, datumIhop as datumMedAr, felText } from './text'
import { useVersion } from './nat'

// Husets besiktningar: när de gjordes, när de ska göras igen, intyget och det som ska åtgärdas.
// Intervallen är de vanliga. Föreningens egna står i det senaste protokollet från besiktningen.

export const BESIKTNING: Record<Besiktningstyp, { namn: string; forslag: string; ar: number | null; hjalp: string; lag: boolean }> = {
  ovk: { namn: 'Ventilation (OVK)', forslag: 'Ventilationen', ar: 3, hjalp: 'Vart tredje eller vart sjätte år, beroende på vilken ventilation huset har. Det står i det senaste protokollet.', lag: true },
  hiss: { namn: 'Hiss', forslag: 'Hissen', ar: 1, hjalp: 'Vanligen en gång om året.', lag: true },
  energideklaration: { namn: 'Energideklaration', forslag: 'Energideklarationen', ar: 10, hjalp: 'Gäller i tio år.', lag: true },
  brandskydd: { namn: 'Brandskydd', forslag: 'Brandskyddet', ar: 1, hjalp: 'Föreningens egen kontroll, vanligen en gång om året.', lag: false },
  radon: { namn: 'Radon', forslag: 'Radonmätningen', ar: 10, hjalp: 'Mäts ofta om vart tionde år, och efter större ändringar i huset.', lag: false },
  portar: { namn: 'Garageport och andra motordrivna portar', forslag: 'Garageporten', ar: 2, hjalp: 'Vanligen vartannat år.', lag: false },
  lekplats: { namn: 'Lekplats', forslag: 'Lekplatsen', ar: 1, hjalp: 'Vanligen en gång om året.', lag: false },
  el: { namn: 'Elanläggningen', forslag: 'Elanläggningen', ar: null, hjalp: 'Det finns inget fast intervall. Välj själva när ni vill bli påminda.', lag: false },
  annat: { namn: 'Annat', forslag: '', ar: null, hjalp: 'Välj själva när ni vill bli påminda.', lag: false },
}
const RESULTAT: Record<Besiktning['resultat'], string> = { utan: 'Utan anmärkning', med: 'Med anmärkningar', underkand: 'Inte godkänd' }
const plusAr = (iso: string, ar: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + ar); return d.toISOString().slice(0, 10) }

// Hur bråttom nästa besiktning är: försenad, inom 60 dagar eller längre fram.
export const besiktningLage = (b: Besiktning): 'sen' | 'snart' | 'lugnt' | 'okant' =>
  !b.nasta ? 'okant' : dagarTill(b.nasta) < 0 ? 'sen' : dagarTill(b.nasta) <= 60 ? 'snart' : 'lugnt'
export const oppnaAnmarkningar = (l: Besiktning[]) => l.flatMap((b) => b.anmarkningar.filter((a) => !a.atgardad).map((a) => ({ a, b })))

export function BesiktningarSida({ foreningId, foreningNamn, farSkriva }: { foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Besiktning[] | null>(null)
  const [dok, setDok] = useState<Dok[]>([])
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [redigerar, setRedigerar] = useState<{ rad: Besiktning | null; mall?: Besiktning } | null>(null)
  const [tarBort, setTarBort] = useState<string | null>(null)
  const [atgardar, setAtgardar] = useState<string | null>(null)
  const [atgard, setAtgard] = useState('')
  const [nyAnm, setNyAnm] = useState<string | null>(null)
  const [anmFel, setAnmFel] = useState('')
  const [nyText, setNyText] = useState('')
  const [arbetar, setArbetar] = useState('')

  useEffect(() => {
    let borta = false
    Promise.all([hamtaBesiktningar(foreningId), hamtaDokument(foreningId).catch(() => [] as Dok[])])
      .then(([b, d]) => { if (!borta) { setLista(b); setDok(d); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const senaste = senasteBesiktningar(lista ?? []).sort((a, b) => (a.nasta ?? '9999').localeCompare(b.nasta ?? '9999'))
  const aldre = (lista ?? []).filter((b) => !senaste.some((s) => s.id === b.id))
  const oppna = oppnaAnmarkningar(lista ?? [])

  const gor = async (id: string, f: () => Promise<void>, klart: string) => {
    setArbetar(id)
    try { await f(); meddela(klart); setVersion((v) => v + 1); return true }
    catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`); return false }   // rutan och det som skrevs står kvar
    finally { setArbetar('') }
  }

  if (redigerar) {
    return <BesiktningForm foreningId={foreningId} rad={redigerar.rad} mall={redigerar.mall} dok={dok}
      klar={(text) => { setRedigerar(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  const anmarkning = (a: Anmarkning, b: Besiktning) => (
    <li key={a.id} data-test="besiktning-anmarkning">
      <p className="max-w-prose"><span className="font-bold">{b.namn}.</span> {a.text}</p>
      <p className="mt-1 text-muted">Från besiktningen {datumMedAr(b.utford)}.</p>
      {farSkriva && (atgardar === a.id ? (
        <form className="utskrift-dold mt-3" onSubmit={(e) => { e.preventDefault(); gor(a.id, () => anmarkningAtgardad(a.id, true, atgard), 'Anmärkningen är märkt som åtgärdad.').then((ok) => { if (ok) { setAtgardar(null); setAtgard('') } }) }}>
          <Falt etikett="Vad som gjordes, om du vill" hjalp="Till exempel vem som åtgärdade det och när.">
            <input className={inmatning} maxLength={300} value={atgard} onChange={(e) => setAtgard(e.target.value)} />
          </Falt>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp type="submit" disabled={arbetar === a.id}>Märk som åtgärdad</Knapp>
            <Knapp variant="lank" onClick={() => setAtgardar(null)}>Avbryt</Knapp>
          </div>
        </form>
      ) : <div className="utskrift-dold mt-2"><Knapp variant="lank" onClick={() => { setAtgardar(a.id); setAtgard('') }}>Det är åtgärdat<span className="sr-only">: {a.text}</span></Knapp></div>)}
    </li>
  )

  const rad = (b: Besiktning, historik = false) => {
    const lage = besiktningLage(b)
    const d = b.dokumentId ? dok.find((x) => x.id === b.dokumentId && !x.borttagen) : null
    const klara = b.anmarkningar.filter((a) => a.atgardad)
    return (
      <li key={b.id} data-traff={b.id} data-test="besiktning-rad">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="min-w-0"><span className="font-bold">{b.namn}</span>{b.namn.toLowerCase().startsWith(BESIKTNING[b.typ].namn.toLowerCase().split(/[ (]/)[0].slice(0, 5)) ? '' : `. ${BESIKTNING[b.typ].namn}`}</p>
          {!historik && b.nasta && <p className={`font-bold sm:shrink-0 ${lage === 'sen' ? 'text-err' : ''}`}>{lage === 'sen' ? `Skulle ha gjorts senast ${datumMedAr(b.nasta)}` : `Nästa senast ${datumMedAr(b.nasta)}`}</p>}
        </div>
        <p className="mt-1 max-w-prose text-muted">Besiktad {datumMedAr(b.utford)}{b.utfordAv ? ` av ${b.utfordAv}` : ''}. {RESULTAT[b.resultat]}.{!historik && !b.nasta ? ' Ingen dag är satt för nästa besiktning.' : ''}</p>
        {b.resultat === 'underkand' && !historik && <p className="mt-1 flex max-w-prose items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Besiktningen blev inte godkänd. Åtgärda anmärkningarna och boka en ny besiktning.</p>}
        {b.anteckning && <p className="mt-1 max-w-prose">{b.anteckning}</p>}
        {klara.length > 0 && (
          <ul className="mt-2 max-w-prose list-disc space-y-1 pl-6 text-muted">
            {klara.map((a) => (
              <li key={a.id}>{a.text}. Åtgärdat {datumMedAr(a.atgardad!)}{a.atgard ? `: ${a.atgard}` : ''}.{farSkriva && <> <button type="button" className="flex min-h-11 items-center font-bold underline decoration-line decoration-2 underline-offset-4 utskrift-dold" disabled={arbetar === a.id}
                onClick={() => gor(a.id, () => anmarkningAtgardad(a.id, false, ''), 'Anmärkningen står som inte åtgärdad igen.')}>Ångra<span className="sr-only">: {a.text} är inte åtgärdat</span></button></>}</li>
            ))}
          </ul>
        )}
        {farSkriva && nyAnm === b.id && (
          <form noValidate className="utskrift-dold mt-3" onSubmit={(e) => { e.preventDefault(); if (!nyText.trim()) { setAnmFel('Skriv vad som ska åtgärdas.'); return } setAnmFel(''); gor(b.id, () => nyAnmarkning(b.id, nyText), 'Anmärkningen är tillagd.').then((ok) => { if (ok) { setNyAnm(null); setNyText('') } }) }}>
            <Falt etikett="Anmärkning"><input required className={inmatning} maxLength={300} value={nyText} onChange={(e) => setNyText(e.target.value)} /></Falt>
            {anmFel && <p className="mt-3 font-bold text-err" role="alert">{anmFel}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Knapp type="submit" disabled={arbetar === b.id}>Lägg till anmärkningen</Knapp>
              <Knapp variant="lank" onClick={() => setNyAnm(null)}>Avbryt</Knapp>
            </div>
          </form>
        )}
        {tarBort === b.id ? (
          <div className="utskrift-dold mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="font-bold">Ta bort besiktningen och dess anmärkningar?</span>
            <Knapp disabled={arbetar === b.id} onClick={() => gor(b.id, () => taBortBesiktning(b.id), `${b.namn}: besiktningen från ${datumMedAr(b.utford)} är borttagen.`).then((ok) => { if (ok) setTarBort(null) })}>Ja, ta bort</Knapp>
            <Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp>
          </div>
        ) : (
          <div className="utskrift-dold mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
            {farSkriva && !historik && <Knapp onClick={() => setRedigerar({ rad: null, mall: b })}>Ny besiktning är gjord<span className="sr-only">: {b.namn}</span></Knapp>}
            {d && <Knapp variant="lank" onClick={() => oppnaFil(d.filvag, meddelaFel)}>Öppna intyget<span className="sr-only"> för {b.namn}</span></Knapp>}
            {farSkriva && <Mer om={`${b.namn}, ${datumMedAr(b.utford)}`}>
              <Knapp variant="lank" onClick={() => setRedigerar({ rad: b })}>Ändra uppgifterna<span className="sr-only"> för {b.namn}</span></Knapp>
              <Knapp variant="lank" onClick={() => { setNyAnm(b.id); setNyText('') }}>Lägg till en anmärkning<span className="sr-only"> för {b.namn}</span></Knapp>
              <Knapp variant="lank" onClick={() => setTarBort(b.id)}>Ta bort<span className="sr-only"> {b.namn}, {datumMedAr(b.utford)}</span></Knapp>
            </Mer>}
          </div>
        )}
      </li>
    )
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Besiktningar"
        ingress={`Husets återkommande besiktningar i ${foreningNamn}: när de gjordes, när de ska göras igen och vad som ska åtgärdas.`}
        forklaring={<>
          <p>Lagen kräver att ventilationen kontrolleras (OVK), att hissar besiktas och att huset har en energideklaration som gäller. Annat är klokt att göra regelbundet, till exempel att gå igenom brandskyddet, mäta radon och besikta lekplatsen.</p>
          <p>Intervallen som Styrsam föreslår är de vanliga. Era intervall kan vara andra. Hur ofta ventilationen ska kontrolleras beror till exempel på vilken sorts ventilation huset har. Titta i protokollet från den senaste besiktningen.</p>
          <p>Spara protokollet eller intyget under Dokument och avtal och välj det här. Då finns det när försäkringsbolaget, kommunen eller en köpare frågar.</p>
          <p>En anmärkning står kvar tills någon i styrelsen märker den som åtgärdad. Revisorn kan läsa sidan men inte ändra den.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={4} />}
      {lista && (
        <div className="space-y-10">
          {farSkriva && <div className="utskrift-dold"><Knapp variant="primar" onClick={() => setRedigerar({ rad: null })}>Lägg till en besiktning</Knapp></div>}

          {lista.length === 0 && (
            <Kort>
              <p className="font-bold">Inga besiktningar är inlagda</p>
              <p className="mt-1 max-w-prose text-muted">{farSkriva ? 'Börja med de tre som lagen kräver: ventilationen, hissen och energideklarationen. Lägg in när de senast gjordes, så håller Styrsam reda på när det är dags igen.' : 'Här syns husets besiktningar när styrelsen har lagt in dem.'}</p>
            </Kort>
          )}

          {oppna.length > 0 && (
            <section aria-labelledby="bes-oppna" data-test="besiktning-oppna">
              <h2 id="bes-oppna" className="text-h3">Ska åtgärdas: {oppna.length === 1 ? 'en anmärkning' : `${oppna.length} anmärkningar`}</h2>
              <ul className="ark mt-3">{oppna.map(({ a, b }) => anmarkning(a, b))}</ul>
            </section>
          )}

          {senaste.length > 0 && (
            <section aria-labelledby="bes-nasta">
              <h2 id="bes-nasta" className="text-h3">Senaste besiktningarna</h2>
              <ul className="ark mt-3">{senaste.map((b) => rad(b))}</ul>
            </section>
          )}

          {aldre.length > 0 && (
            <details className="utskrift-dold" data-test="besiktning-aldre">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Äldre besiktningar: {aldre.length}</summary>
              <ul className="ark mt-3">{aldre.map((b) => rad(b, true))}</ul>
            </details>
          )}

          {lista.length > 0 && <div className="utskrift-dold"><Knapp variant="lank" onClick={() => window.print()}>Skriv ut listan</Knapp></div>}
        </div>
      )}
    </div>
  )
}

function BesiktningForm({ foreningId, rad, mall, dok, klar }: { foreningId: string; rad: Besiktning | null; mall?: Besiktning; dok: Dok[]; klar: (text?: string) => void }) {
  const { meddelaFel } = useApp()
  const idag = lokalIdag()
  const fran = rad ?? mall
  const [typ, setTyp] = useState<Besiktningstyp>(fran?.typ ?? 'ovk')
  const [namn, setNamn] = useState(fran?.namn ?? BESIKTNING.ovk.forslag)
  const [utford, setUtford] = useState(rad?.utford ?? '')
  const [utfordAv, setUtfordAv] = useState(fran?.utfordAv ?? '')
  const [resultat, setResultat] = useState<Besiktning['resultat'] | null>(rad?.resultat ?? null)
  const [nasta, setNasta] = useState(rad?.nasta ?? '')
  const [nastaRord, setNastaRord] = useState(!!rad)
  const [dokument, setDokument] = useState(rad?.dokumentId ?? '')
  const [anteckning, setAnteckning] = useState(rad?.anteckning ?? '')
  const [anm, setAnm] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)

  // Nästa dag följer typen och dagen för besiktningen, tills man har ändrat den själv.
  const foresla = (t: Besiktningstyp, d: string) => { if (!nastaRord) setNasta(BESIKTNING[t].ar && d ? plusAr(d, BESIKTNING[t].ar!) : '') }
  const bytTyp = (t: Besiktningstyp) => {
    if (!namn.trim() || namn === BESIKTNING[typ].forslag) setNamn(BESIKTNING[t].forslag)
    setTyp(t); foresla(t, utford)
  }

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const rader = anm.split('\n').map((x) => x.trim()).filter(Boolean)
    if (!namn.trim()) { setFel('Skriv vad som besiktades, till exempel Hissen i trapphus B.'); return }
    if (!utford || utford > idag) { setFel('Välj dagen då besiktningen gjordes. Den kan inte ligga i framtiden.'); return }
    if (!resultat) { setFel('Välj hur besiktningen gick. Det står i protokollet.'); return }
    if (nasta && nasta <= utford) { setFel('Nästa besiktning ska ligga efter den här.'); return }
    if (!rad && rader.length > 0 && resultat === 'utan') { setFel('Du har skrivit anmärkningar. Välj Med anmärkningar eller Inte godkänd.'); return }
    if (rader.some((x) => x.length > 300)) { setFel('En anmärkning får vara högst 300 tecken. Dela upp den på flera rader.'); return }
    setFel(''); setSparar(true)
    const d: NyBesiktning = { typ, namn, utford, utfordAv: utfordAv.trim() || null, resultat, nasta: nasta || null, dokumentId: dokument || null, anteckning: anteckning.trim() || null }
    try {
      await sparaBesiktning(foreningId, rad?.id ?? null, d, rad ? [] : rader)
      klar(rad ? `${namn.trim()} är ändrad.` : `${namn.trim()} är sparad${nasta ? `. Nästa besiktning senast ${datumMedAr(nasta)}` : ''}.`)
    } catch (err) { meddelaFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }

  return (
    <form onSubmit={spara} noValidate data-test="besiktning-form">
      <Sidhuvud tillbaka={() => klar()} titel={rad ? 'Ändra besiktningen' : 'Lägg till en besiktning'} ingress="Skriv in den besiktning som senast gjordes. Uppgifterna står i protokollet eller intyget." />
      <Kort>
        <div className="space-y-5">
          <Falt etikett="Vilken besiktning">
            <select className={inmatning} value={typ} onChange={(e) => bytTyp(e.target.value as Besiktningstyp)}>
              {(Object.keys(BESIKTNING) as Besiktningstyp[]).map((t) => <option key={t} value={t}>{BESIKTNING[t].namn}</option>)}
            </select>
          </Falt>
          <Falt etikett="Vad som besiktades" hjalp="Skriv så att det går att skilja från andra, till exempel Hissen i trapphus B.">
            <input className={inmatning} required maxLength={120} value={namn} onChange={(e) => setNamn(e.target.value)} />
          </Falt>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Besiktningen gjordes">
              <input type="date" className={inmatning} required max={idag} value={utford} onChange={(e) => { setUtford(e.target.value); foresla(typ, e.target.value) }} />
            </Falt>
            <Falt etikett="Vem som gjorde den" hjalp="Företaget eller personen.">
              <input className={inmatning} maxLength={120} value={utfordAv} onChange={(e) => setUtfordAv(e.target.value)} />
            </Falt>
          </div>
          <fieldset>
            <legend className="mb-3 font-bold">Hur det gick</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(RESULTAT) as Besiktning['resultat'][]).map((r) => (
                <label key={r} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-card border bg-card px-4 py-2 ${resultat === r ? 'border-ink' : 'border-kontroll'}`}>
                  <input type="radio" name="bes-resultat" required checked={resultat === r} onChange={() => setResultat(r)} className="size-5 shrink-0 accent-[var(--c-ink)]" />
                  <span>{RESULTAT[r]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {!rad && resultat && resultat !== 'utan' && (
            <Falt etikett="Anmärkningar" hjalp="En anmärkning per rad. De står kvar under Ska åtgärdas tills någon märker dem som åtgärdade.">
              <textarea rows={4} className={inmatning} value={anm} onChange={(e) => setAnm(e.target.value)} />
            </Falt>
          )}
          <Falt etikett="Nästa besiktning senast" hjalp={`${BESIKTNING[typ].hjalp} Lämna tomt om ni inte vet.`}>
            <input type="date" className={inmatning} min={utford || undefined} value={nasta} onChange={(e) => { setNasta(e.target.value); setNastaRord(true) }} />
          </Falt>
          <Falt etikett="Protokoll eller intyg" hjalp="Välj bland föreningens dokument. Lägg först in det under Dokument om det inte finns där.">
            <select className={inmatning} value={dokument} onChange={(e) => setDokument(e.target.value)}>
              <option value="">Inget valt</option>
              {dok.filter((d) => !d.borttagen || d.id === rad?.dokumentId).map((d) => <option key={d.id} value={d.id}>{d.titel}{d.datum ? `, ${datumMedAr(d.datum)}` : ''}{d.borttagen ? ' (i papperskorgen)' : ''}</option>)}
            </select>
          </Falt>
          <Falt etikett="Anteckning, om du vill">
            <input className={inmatning} maxLength={1000} value={anteckning} onChange={(e) => setAnteckning(e.target.value)} />
          </Falt>
        </div>
        {fel && <p className="mt-5 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : rad ? 'Spara ändringarna' : 'Spara besiktningen'}</Knapp>
          <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
        </div>
      </Kort>
    </form>
  )
}
