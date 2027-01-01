import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp, Mer, DelaKnapp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import {
  arOrdinarie, avslutaForslag, dagarFran, foreslaBeslut, hamtaAllaUppdrag, hamtaForslag, hamtaStyrelsensEpost, pagarDen, lokalIdag, svaraForslag,
  STYRELSEROLLER, type Forslag, type ForslagSvar, type Ledamot, type Mig,
} from './data'
import { Paminn } from './Paminn'
import { dagIhop, datumMedAr, felText } from './text'
import { Bordet } from './Bilder'
import { FRAGA_FORSLAG } from './nyhetforslag'
import { useVersion } from './nat'

// Beslut mellan möten. En fråga som inte kan vänta ställs till de ordinarie ledamöterna. Den är avgjord först när
// alla har svarat och ingen har sagt nej. Den som har jäv deltar inte. Ett enda nej flyttar frågan till nästa möte, där styrelsen kan prata om den.
// Styrsam skickar inga mejl om frågan. Den som frågar skickar länken själv.

const SVAR: Record<ForslagSvar['svar'], string> = { ja: 'Ja', nej: 'Nej', jav: 'Jäv, deltar inte' }

// En fråga som redan är ifylld, från Jämför offerter eller Ansökningar.
type Ifyllt = 'offert' | 'ansokan' | null

export function ForslagSida({ mig, foreningId, foreningNamn, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Forslag[] | null>(null)
  // Också de som har slutat, så att namnen på dem som svarade finns kvar.
  const [alla, setAlla] = useState<Ledamot[]>([])
  const [epost, setEpost] = useState<string[]>([])
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [fran, setFran] = useState<Ifyllt>(() => { try { const v = farSkriva ? sessionStorage.getItem(FRAGA_FORSLAG) : null; return v === 'offert' || v === 'ansokan' ? v : null } catch { return null } })
  const [ny, setNy] = useState(!!fran)
  useEffect(() => { try { sessionStorage.removeItem(FRAGA_FORSLAG) } catch { /* utan lagring finns inget att ta bort */ } }, [])
  const [arbetar, setArbetar] = useState('')

  useEffect(() => {
    let borta = false
    Promise.all([hamtaForslag(foreningId), hamtaAllaUppdrag(foreningId), hamtaStyrelsensEpost(foreningId).catch(() => [])])
      .then(([f, s, e]) => { if (!borta) { setLista(f); setAlla(s); setEpost(e.map((x) => x.epost)); setFel('') } },
        (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const styrelsen = alla.filter((l) => pagarDen(l, lokalIdag()))
  const ordinarie = styrelsen.filter((l) => arOrdinarie(l.roll)).filter((l, i, a) => a.findIndex((x) => x.personId === l.personId) === i)
  const jagOrdinarie = farSkriva && ordinarie.some((l) => l.personId === mig.personId)
  const jagOrdforande = styrelsen.some((l) => l.personId === mig.personId && l.roll === 'ordforande')
  const namn = (id: string | null) => (!id ? 'En ledamot' : alla.find((l) => l.personId === id)?.namn ?? 'En tidigare ledamot')
  const idag = lokalIdag()

  const oppna = (lista ?? []).filter((x) => x.status === 'oppet')
  const beslutade = (lista ?? []).filter((x) => x.status === 'beslutat')
  const tillMote = (lista ?? []).filter((x) => x.status === 'till_mote' && (x.avgjort ?? '') >= dagarFran(-120))
  const aldre = (lista ?? []).filter((x) => x.status === 'aterkallat' || (x.status === 'till_mote' && (x.avgjort ?? '') < dagarFran(-120)))

  const avsluta = async (f: Forslag, hur: 'aterkallat' | 'till_mote') => {
    setArbetar(f.id)
    try {
      await avslutaForslag(f.id, hur)
      meddela(hur === 'aterkallat' ? 'Frågan är tillbakadragen.' : 'Frågan är flyttad till nästa möte.')
      setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Det gick inte. ${felText(e)}`) }
    setArbetar('')
  }
  const mejltext = (f: Forslag) => `Hej,\n\nJag har ställt en fråga till styrelsen i Styrsam som behöver ett svar senast ${datumMedAr(f.svaraSenast)}:\n\n${f.text}\n${f.bakgrund ? `\n${f.bakgrund}\n` : ''}\nSvara ja, nej eller jäv i Styrsam, under Meny och Beslut mellan möten:\n${location.origin}${location.pathname}#forslag\n\nFrågan är avgjord först när alla ordinarie ledamöter har svarat och ingen har sagt nej. Säger någon nej tar vi den på nästa möte.\n\n${mig.namn}`
  const kopiera = async (text: string) => {
    try { await navigator.clipboard.writeText(text); meddela('Texten är kopierad. Klistra in den i ett mejl eller ett sms.') }
    catch { meddelaFel('Det gick inte att kopiera. Markera texten och kopiera den för hand.') }
  }

  if (ny) {
    return <NyttForslagForm foreningId={foreningId} styrelsen={styrelsen} antalOrdinarie={ordinarie.length} fran={fran}
      klar={(text) => { setNy(false); setFran(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  const bordet = (f: Forslag) => {
    const svaret = (l: Ledamot) => f.svar.find((x) => x.personId === l.personId)?.svar
    const ja = ordinarie.filter((l) => svaret(l) === 'ja').length, nej = ordinarie.filter((l) => svaret(l) === 'nej').length, ej = ordinarie.filter((l) => !svaret(l)).length
    return <Bordet rubrik={nej > 0 ? `${ja} ja, ${nej} nej` : `${ja} ja`} under={ej === 0 ? 'alla har svarat' : ej === 1 ? 'en har inte svarat' : `${ej} har inte svarat`}
      stolar={ordinarie.map((l) => ({ id: l.personId, namn: l.namn, lage: svaret(l) === 'ja' ? 'ja' : svaret(l) === 'nej' ? 'nej' : svaret(l) ? 'utan' : 'vantar' }))} />
  }
  // På en fråga som är avgjord visas de som svarade då. På en som väntar visas de som ska svara.
  const svarande = (f: Forslag) => (f.status === 'oppet' ? ordinarie : f.svar.map((s) => ({ personId: s.personId, namn: namn(s.personId) })).sort((a, b) => a.namn.localeCompare(b.namn, 'sv')))
  const svarslista = (f: Forslag) => (
    <ul className="mt-3 space-y-1" aria-label="Svar från de ordinarie ledamöterna">
      {svarande(f).map((l) => {
        const s = f.svar.find((x) => x.personId === l.personId)
        return (
          <li key={l.personId} className="flex flex-wrap items-baseline gap-x-3 [&>*]:min-w-0" data-test="forslag-svar">
            <span className="font-bold">{l.namn}{l.personId === mig.personId ? ' (du)' : ''}:</span>
            <span className={s ? (s.svar === 'nej' ? 'font-bold text-err' : '') : 'text-muted'}>{s ? SVAR[s.svar] : 'Har inte svarat'}</span>
            {s?.kommentar && <span className="text-muted">{s.kommentar}</span>}
          </li>
        )
      })}
    </ul>
  )

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Beslut mellan möten"
        ingress={`En fråga i ${foreningNamn} som inte kan vänta till nästa möte. Den är avgjord först när alla ordinarie ledamöter har svarat och ingen har sagt nej.`}
        forklaring={<>
          <p>Använd det här för saker som behöver ett svar före nästa möte, till exempel en offert som går ut eller en reparation som inte kan vänta. Allt annat tas på mötet, där styrelsen kan prata om det.</p>
          <p>Alla ordinarie ledamöter svarar ja, nej eller jäv. Suppleanter svarar inte. När alla har svarat och ingen har sagt nej är beslutet fattat, och det läggs under Beslut att följa upp. Den som har jäv deltar inte, och det står i protokollet. Är de som säger ja inte fler än hälften av styrelsen flyttas frågan till nästa möte, och det gör den också direkt om någon säger nej.</p>
          <p>Beslutet ska anmälas i protokollet på nästa möte. Styrsam föreslår punkten i dagordningen och fyller i den i protokollet.</p>
          <p>Styrsam skickar inga mejl om frågan. Mejla den själv till styrelsen, så att alla vet att den finns. Kontrollera också era stadgar: en del föreningar har egna regler för beslut utan möte.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={4} />}
      {lista && (
        <div className="space-y-10">
          {jagOrdinarie && <div><Knapp variant="primar" onClick={() => setNy(true)}>Ställ en fråga till styrelsen</Knapp></div>}

          {lista.length === 0 && (
            <Kort>
              <p className="font-bold">Inga frågor har ställts mellan mötena</p>
              <p className="mt-1 max-w-prose text-muted">{jagOrdinarie ? 'När något behöver ett svar före nästa möte ställer du frågan här. Alla ordinarie ledamöter svarar, och svaren sparas.' : 'Här syns frågorna som styrelsen avgör mellan sina möten, och hur var och en svarade.'}</p>
            </Kort>
          )}

          {oppna.length > 0 && (
            <section aria-labelledby="fo-oppna" data-test="forslag-oppna">
              <h2 id="fo-oppna" className="text-h3">Väntar på svar</h2>
              <ul className="mt-3 space-y-5">
                {oppna.map((f) => {
                  const mitt = f.svar.find((s) => s.personId === mig.personId)
                  const ute = f.svaraSenast < idag
                  const kvar = ordinarie.filter((l) => !f.svar.some((s) => s.personId === l.personId)).length
                  return (
                    <li key={f.id} data-traff={f.id} className="kort rounded-card border border-line bg-card p-5 sm:p-6" data-test="forslag-kort">
                      <p className="max-w-prose font-serif text-h4 font-semibold">{f.text}</p>
                      {f.bakgrund && <p className="mt-2 max-w-prose whitespace-pre-line">{f.bakgrund}</p>}
                      <p className="mt-2 text-muted">Frågan ställdes {datumMedAr(f.skapad)} av {namn(f.skapadAv)}. {ute ? `Svarstiden gick ut ${datumMedAr(f.svaraSenast)}.` : `Svara senast ${datumMedAr(f.svaraSenast)}.`}{f.ansvarigId ? ` Ansvarig om det blir ett beslut: ${namn(f.ansvarigId)}.` : ''}</p>
                      <div className="bordrad">{bordet(f)}{svarslista(f)}</div>
                      {!ute && <p className="mt-3 text-muted">{kvar === 0 ? '' : kvar === 1 ? 'En ledamot har inte svarat än.' : `${kvar} ledamöter har inte svarat än.`}</p>}
                      {!ute && farSkriva && <Paminn foreningId={foreningId} minNamn={mig.namn} etikett="Påminn dem som inte har svarat" om={{ typ: 'fraga', fraga: f.text, senast: dagIhop(f.svaraSenast) }}
                        vem={ordinarie.filter((l) => l.personId !== mig.personId && !f.svar.some((s) => s.personId === l.personId))} />}
                      {ute && <p className="mt-3 flex max-w-prose items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Alla hann inte svara. Ta upp frågan på nästa möte.</p>}
                      {jagOrdinarie && !ute && <SvaraForm f={f} mitt={mitt?.svar ?? null} klar={(status) => {
                        meddela(status === 'beslutat' ? 'Alla har svarat, och ingen har sagt nej. Beslutet är fattat och finns under Beslut att följa upp.' : status === 'till_mote' ? 'Frågan är flyttad till nästa möte.' : 'Ditt svar är sparat.')
                        setVersion((v) => v + 1)
                      }} />}
                      {farSkriva && <div className="mt-2"><Mer om={`frågan ${f.text}`}>
                        {farSkriva && epost.length > 0 && <a className="inline-flex min-h-12 items-center font-bold underline decoration-line decoration-2 underline-offset-4"
                          href={`mailto:${epost.join(',')}?subject=${encodeURIComponent(`Fråga till styrelsen i ${foreningNamn}`)}&body=${encodeURIComponent(mejltext(f))}`}>Mejla frågan till styrelsen</a>}
                        {farSkriva && <DelaKnapp variant="lank" etikett="Dela frågan" titel={`Fråga till styrelsen i ${foreningNamn}`} text={mejltext(f)} />}
                        {farSkriva && <Knapp variant="lank" onClick={() => kopiera(mejltext(f))}>Kopiera texten</Knapp>}
                        {jagOrdinarie && (ute || f.skapadAv === mig.personId || jagOrdforande) && <Knapp variant="lank" disabled={arbetar === f.id} onClick={() => avsluta(f, 'till_mote')}>Ta frågan på nästa möte</Knapp>}
                        {jagOrdinarie && (f.skapadAv === mig.personId || jagOrdforande) && <Knapp variant="lank" disabled={arbetar === f.id} onClick={() => avsluta(f, 'aterkallat')}>Dra tillbaka frågan</Knapp>}
                      </Mer></div>}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {tillMote.length > 0 && (
            <section aria-labelledby="fo-mote" data-test="forslag-till-mote">
              <h2 id="fo-mote" className="text-h3">Tas på nästa möte</h2>
              <ul className="ark mt-3">
                {tillMote.map((f) => (
                  <li key={f.id} data-traff={f.id}>
                    <p className="max-w-prose font-bold">{f.text}</p>
                    <p className="mt-1 max-w-prose text-muted">{f.svar.some((s) => s.svar === 'nej') ? `${namn(f.svar.find((s) => s.svar === 'nej')!.personId)} svarade nej ${datumMedAr(f.avgjort ?? f.skapad)}, så frågan avgörs på mötet.` : `Flyttad till nästa möte ${datumMedAr(f.avgjort ?? f.skapad)}.`} Styrsam föreslår den i dagordningen.</p>
                    {svarslista(f)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {beslutade.length > 0 && (
            <section aria-labelledby="fo-besl" data-test="forslag-beslutade">
              <h2 id="fo-besl" className="text-h3">Beslutade</h2>
              <ul className="ark mt-3">
                {beslutade.map((f) => (
                  <li key={f.id} data-traff={f.id}>
                    <p className="max-w-prose font-bold">{f.text}</p>
                    <p className="mt-1 max-w-prose text-muted">Alla ordinarie ledamöter svarade, och ingen sa nej. Beslutat {datumMedAr(f.avgjort ?? f.skapad)}. {f.anmaltI ? 'Anmält i protokollet.' : 'Ska anmälas i protokollet på nästa möte.'}</p>
                    {svarslista(f)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {aldre.length > 0 && (
            <details>
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Äldre frågor: {aldre.length}</summary>
              <ul className="ark mt-3">
                {aldre.map((f) => (
                  <li key={f.id} data-traff={f.id}><p className="max-w-prose">{f.text}</p><p className="mt-1 text-muted">{f.status === 'aterkallat' ? 'Tillbakadragen' : 'Flyttad till ett möte'} {datumMedAr(f.avgjort ?? f.skapad)}.</p></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}

function SvaraForm({ f, mitt, klar }: { f: Forslag; mitt: ForslagSvar['svar'] | null; klar: (status: Forslag['status']) => void }) {
  const { meddelaFel } = useApp()
  const [svar, setSvar] = useState<ForslagSvar['svar'] | null>(null)
  const [kommentar, setKommentar] = useState('')
  const [sparar, setSparar] = useState(false)
  const [oppen, setOppen] = useState(mitt == null)
  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!svar) return
    setSparar(true)
    try { const status = await svaraForslag(f.id, svar, kommentar); setOppen(false); setSvar(null); setKommentar(''); klar(status) }
    catch (err) { meddelaFel(`Svaret sparades inte. ${felText(err)}`) }
    setSparar(false)
  }
  if (!oppen) return <div className="mt-4"><Knapp onClick={() => { setSvar(mitt); setOppen(true) }}>Ändra mitt svar</Knapp></div>
  return (
    <form onSubmit={skicka} noValidate className="mt-4 rounded-card border border-kontroll p-4" data-test="forslag-svara">
      <fieldset>
        <legend className="mb-3 font-bold">Ditt svar</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(['ja', 'nej', 'jav'] as const).map((s) => (
            <label key={s} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-card border bg-card px-4 py-2 ${svar === s ? 'border-ink' : 'border-kontroll'}`}>
              <input type="radio" name={`svar-${f.id}`} required checked={svar === s} onChange={() => setSvar(s)} className="size-5 shrink-0 accent-[var(--c-ink)]" />
              <span>{SVAR[s]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {svar === 'nej' && <p className="mt-3 max-w-prose font-bold">Ett nej flyttar frågan till nästa möte, där styrelsen kan prata om den.</p>}
      {svar === 'jav' && <p className="mt-3 max-w-prose">Välj jäv om frågan rör dig själv, en närstående eller ett företag du har del i. Då räknas du inte med.</p>}
      <div className="mt-4">
        <Falt etikett="Kommentar, om du vill">
          <input className={inmatning} maxLength={300} value={kommentar} onChange={(e) => setKommentar(e.target.value)} />
        </Falt>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp type="submit" disabled={!svar || sparar}>{sparar ? 'Sparar' : 'Skicka svaret'}</Knapp>
        {mitt != null && <Knapp variant="lank" onClick={() => setOppen(false)}>Avbryt</Knapp>}
      </div>
    </form>
  )
}

function NyttForslagForm({ foreningId, styrelsen, antalOrdinarie, fran, klar }: { fran: Ifyllt; foreningId: string; styrelsen: Ledamot[]; antalOrdinarie: number; klar: (text?: string) => void }) {
  const { meddelaFel } = useApp()
  // Frågan från Jämför offerter har ett eget utkast, så att en egen halvskriven fråga ligger kvar.
  const nyckel = `forslag${fran ? `-${fran}` : ''}:${foreningId}`
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string; bakgrund: string }>(nyckel))
  const [text, setText] = useState(forra?.text ?? '')
  const [bakgrund, setBakgrund] = useState(forra?.bakgrund ?? '')
  const slang = useUtkast(nyckel, { text, bakgrund }, text.trim() !== '' || bakgrund.trim() !== '')
  const [senast, setSenast] = useState(dagarFran(5))
  const [ansvarig, setAnsvarig] = useState('')
  const [uppfoljning, setUppfoljning] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const ledamoter = styrelsen.filter((l) => STYRELSEROLLER.includes(l.roll)).filter((l, i, a) => a.findIndex((x) => x.personId === l.personId) === i)
  const idag = lokalIdag()

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 3) { setFel('Skriv vad styrelsen ska besluta.'); return }
    if (!senast || senast < idag || senast > dagarFran(30)) { setFel('Välj en sista dag att svara, från i dag och högst 30 dagar framåt.'); return }
    if (uppfoljning && uppfoljning < idag) { setFel('Välj en dag för uppföljningen som inte redan har varit.'); return }
    setFel(''); setSparar(true)
    try {
      await foreslaBeslut(foreningId, { text, bakgrund, svaraSenast: senast, ansvarigId: ansvarig || null, uppfoljning: uppfoljning || null })
      slang()
      klar('Frågan är ställd. Mejla den till styrelsen, så att alla vet att den finns.')
    } catch (err) { meddelaFel(`Frågan sparades inte. ${felText(err)}`); setSparar(false) }
  }

  return (
    <form onSubmit={spara} noValidate data-test="forslag-form">
      <Sidhuvud tillbaka={() => klar()} titel="Ställ en fråga till styrelsen"
        ingress={`Frågan går till de ${antalOrdinarie} ordinarie ledamöterna. Ditt eget svar räknas som ja.`} />
      <Kort>
        <div className="space-y-5">
          {forra && <UtkastRad borjaOm={() => { slang(); setText(''); setBakgrund(''); setForra(null) }}>{fran ? `Ifyllt från ${fran === 'offert' ? 'Jämför offerter' : 'Ansökningar'}. Läs igenom innan du ställer frågan.` : undefined}</UtkastRad>}
          <Falt etikett="Vad styrelsen ska besluta" hjalp="Skriv det som en mening som går att svara ja eller nej på. Till exempel: Anta offerten på 48 000 kronor för stamspolning.">
            <textarea rows={3} className={inmatning} maxLength={500} required minLength={3} value={text} onChange={(e) => setText(e.target.value)} />
          </Falt>
          <Falt etikett="Bakgrund, om du vill" hjalp="Det som ledamöterna behöver veta för att kunna svara, och varför det inte kan vänta till nästa möte.">
            <textarea rows={4} className={inmatning} maxLength={2000} value={bakgrund} onChange={(e) => setBakgrund(e.target.value)} />
          </Falt>
          <Falt etikett="Svara senast">
            <input type="date" className={inmatning} required min={idag} max={dagarFran(30)} value={senast} onChange={(e) => setSenast(e.target.value)} />
          </Falt>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Ansvarig om det blir ett beslut">
              <select className={inmatning} value={ansvarig} onChange={(e) => setAnsvarig(e.target.value)}>
                <option value="">Ingen särskild</option>
                {ledamoter.map((l) => <option key={l.personId} value={l.personId}>{l.namn}</option>)}
              </select>
            </Falt>
            <Falt etikett="Följs upp">
              <input type="date" className={inmatning} min={idag} value={uppfoljning} onChange={(e) => setUppfoljning(e.target.value)} />
            </Falt>
          </div>
        </div>
        {fel && <p className="mt-5 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Ställ frågan'}</Knapp>
          <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
        </div>
      </Kort>
    </form>
  )
}
