import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp, DelaKnapp, LANK_SOM_KNAPP } from '../ui'
import {
  hamtaAnsokningar, hamtaArenden, hamtaAret, hamtaAvtal, hamtaBeslut, hamtaFakturor, hamtaMoten, hamtaStyrelsensEpost, lokalIdag, markeraKallelse, planeraMote, protokollForMote, taBortMote,
  attAnmala, hamtaForslag, type Forslag, hamtaDokument, hamtaInforMotet, hamtaStyrelsen, type Dok, type Handling, type InforMotet, type Ledamot,
  type Arsuppgift, type LiveArende, type LiveAvtal, type LiveBeslut, type LiveFaktura, type Mig, type Mote,
} from './data'
import { SLAG, vantar as vantarPaBeslut, type Ansokan } from './ansokan'
import { dag, dagarText, dagarTill, felText, gemen, klockan } from './text'
import { Dagordning, handlingarText, Vilkakommer } from './InforMotet'
import { MotetsInspelning } from './Inspelning'

// Styrelsemötet före mötet: dag, tid och plats, dagordningen och kallelsen. Styrsam skickar inte kallelsen.
// Ledamoten skickar den med sin egen e-post och säger sedan till här, så att sidan bara säger det som har hänt.

export const OPPNA_PROTOKOLL = 'valv-oppna-protokoll'
type Vantar = { f: LiveFaktura[]; a: LiveArende[]; b: LiveBeslut[]; av: LiveAvtal[]; ar: Arsuppgift[]; fs?: Forslag[]; ans?: Ansokan[] }

const uppraknat = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`)
const veckodag = (datum: string, ar = false) => new Date(datum + 'T12:00:00')
  .toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', ...(ar ? { year: 'numeric' } : {}) })
const stor = (t: string) => t.replace(/^./, (c) => c.toUpperCase())
export const moteRubrik = (m: { datum: string; tid: string }) => `${stor(veckodag(m.datum))} klockan ${klockan(m.tid)}`
const narText = (datum: string) => { const n = dagarTill(datum); return n === 0 ? 'I dag' : n === 1 ? 'I morgon' : n > 1 ? `Om ${dagarText(n)}` : `För ${dagarText(-n)} sedan` }

// Dagordningen börjar med de punkter varje styrelsemöte har. Det som väntar i Styrsam läggs in som egna punkter.
export function foreslaDagordning(v: Vantar | null): { punkter: string[]; tillagt: string[] } {
  const ut = ['Mötets öppnande', 'Val av justerare', 'Godkännande av dagordningen', 'Föregående protokoll', 'Ekonomi']
  const tillagt: string[] = []
  if (v) {
    const sparrade = [...new Set(v.f.filter((f) => f.status === 'sparrad').map((f) => f.leverantor))]
    if (sparrade.length) tillagt.push(sparrade.length <= 3 ? `Spärrade fakturor från ${uppraknat(sparrade)}` : 'Spärrade fakturor')
  }
  // Beslut som fattades mellan mötena anmäls på nästa möte, och en fråga där någon sa nej tas upp där.
  if (v?.fs) {
    const fore: string[] = []
    if (attAnmala(v.fs).length > 0) fore.push('Anmälan av beslut mellan möten')
    for (const x of v.fs.filter((y) => y.status === 'till_mote' && y.avgjort && dagarTill(y.avgjort.slice(0, 10)) >= -60).slice(0, 3)) fore.push(`Fråga från tiden mellan mötena: ${x.text.length > 150 ? `${x.text.slice(0, 147).trimEnd()}…` : x.text}`)
    ut.splice(4, 0, ...fore); tillagt.push(...fore)
  }
  const efterEkonomi = tillagt.filter((t) => !t.startsWith('Anmälan av beslut') && !t.startsWith('Fråga från tiden'))
  const vantande = (v?.ans ?? []).filter(vantarPaBeslut)
  const ansokningar = vantande.length > 5 ? [`Ansökningar, ${vantande.length} stycken`] : vantande.map((a) => `Ansökan om ${a.slag === 'medlem' ? 'medlemskap' : gemen(SLAG[a.slag].namn)}, lägenhet ${a.lagenhet}`)
  tillagt.push(...ansokningar)
  ut.push(...efterEkonomi, ...ansokningar, 'Ärenden från medlemmarna')
  if (v) {
    const fler: string[] = []
    if (v.b.length) fler.push('Uppföljning av tidigare beslut')
    for (const a of v.av.filter((x) => x.sagUppSenast && dagarTill(x.sagUppSenast) <= 90 && dagarTill(x.sagUppSenast) >= -30).slice(0, 3)) fler.push(`Avtalet med ${a.motpart}: säga upp eller låta löpa`)
    for (const u of v.ar.filter((x) => dagarTill(x.datum) <= 60).slice(0, 3)) fler.push(u.text)
    ut.push(...fler); tillagt.push(...fler)
  }
  ut.push('Övriga frågor', 'Nästa möte', 'Mötets avslutande')
  return { punkter: ut, tillagt }
}

// Står i kallelsen när mötet ska spelas in, så att alla vet det i förväg.
export const INSPELNING_I_KALLELSEN = 'Mötet spelas in, så att protokollet blir lättare att skriva. Ljudet tas bort när det som sades är nedskrivet, och utskriften läses bara av styrelsen. Säg till före mötet om du inte vill bli inspelad.'

export function kallelseText(m: { datum: string; tid: string; plats: string; dagordning: string[]; spelasIn?: boolean }, forening: string, fran: string, handlingar: Handling[] = []) {
  const h = handlingarText(m.dagordning, handlingar)
  return [
    `Kallelse till styrelsemöte i ${forening}`, '',
    `Dag: ${veckodag(m.datum, true)}`, `Tid: klockan ${klockan(m.tid)}`, ...(m.plats ? [`Plats: ${m.plats}`] : []), '',
    'Dagordning', ...m.dagordning.map((p, i) => `${i + 1}. ${p}`), '',
    ...(h.length ? ['Handlingar', ...h, ''] : []),
    ...(m.spelasIn ? [INSPELNING_I_KALLELSEN, ''] : []),
    'Svara i Styrsam under Styrelsemöten om du kommer eller inte. Där finns också underlaget.', '', fran,
  ].join('\n')
}

export function MotenSida({ mig, foreningId, foreningNamn, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [moten, setMoten] = useState<Mote[] | null>(null)
  const [vantar, setVantar] = useState<Vantar | null>(null)
  const [epost, setEpost] = useState<string[]>([])
  const [infor, setInfor] = useState<InforMotet | null>(null)
  const [styrelsen, setStyrelsen] = useState<Ledamot[]>([])
  const [dokument, setDokument] = useState<Dok[]>([])
  const [fel, setFel] = useState('')
  const [version, setVersion] = useState(0)
  const [redigerar, setRedigerar] = useState<Mote | 'nytt' | null>(null)
  const [kallar, setKallar] = useState<string | null>(null)
  const [tarBort, setTarBort] = useState<string | null>(null)
  const [arbetar, setArbetar] = useState(false)

  useEffect(() => {
    let borta = false
    hamtaMoten(foreningId).then((m) => { if (!borta) { setMoten(m); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    // Det som väntar blir förslag på punkter. Går det inte att hämta blir dagordningen bara de vanliga punkterna.
    Promise.all([hamtaFakturor(foreningId), hamtaArenden(foreningId), hamtaBeslut(foreningId), hamtaAvtal(foreningId), hamtaAret(foreningId), hamtaForslag(foreningId).catch(() => [] as Forslag[]), hamtaAnsokningar(foreningId).catch(() => [] as Ansokan[])])
      .then(([f, a, b, av, ar, fs, ans]) => { if (!borta) setVantar({ f, a, b, av, ar, fs, ans }) }, () => {})
    if (farSkriva) hamtaStyrelsensEpost(foreningId).then((l) => { if (!borta) setEpost(l.map((x) => x.epost)) }, () => {})
    // Svar, handlingar och anteckningar. Går de inte att hämta visas mötet ändå, med bara dagordningen.
    Promise.all([hamtaInforMotet(foreningId), hamtaStyrelsen(foreningId), hamtaDokument(foreningId).catch(() => [] as Dok[])])
      .then(([i, s, d]) => { if (!borta) { setInfor(i); setStyrelsen(s); setDokument(d) } }, () => {})
    return () => { borta = true }
  }, [foreningId, version, farSkriva])

  const planerade = (moten ?? []).filter((m) => m.planerat)
  const kommande = planerade.filter((m) => dagarTill(m.datum) >= 0 && m.protokollStatus !== 'for_justering' && m.protokollStatus !== 'justerat')
  // Ett möte som har varit och saknar ett klart protokoll, upp till två månader bakåt.
  const attSkriva = planerade.filter((m) => dagarTill(m.datum) < 0 && dagarTill(m.datum) >= -60 && (!m.protokollStatus || m.protokollStatus === 'utkast')).reverse()
  const senastePlats = [...(moten ?? [])].reverse().find((m) => m.plats)?.plats ?? ''

  const skrivProtokoll = async (m: Mote) => {
    setArbetar(true)
    try {
      const id = await protokollForMote(m.id)
      try { sessionStorage.setItem(OPPNA_PROTOKOLL, id) } catch { /* utan lagring öppnas listan med utkastet */ }
      ga('protokoll')
    } catch (e) { meddelaFel(`Protokollet gick inte att börja på. ${felText(e)}`); setArbetar(false) }
  }
  // Ett tryck räcker. Mötet märks som inspelat, och kallelsen säger det.
  const spelaIn = async (m: Mote) => {
    setArbetar(true)
    try {
      await planeraMote(foreningId, m.id, { datum: m.datum, tid: m.tid.slice(0, 5), plats: m.plats, dagordning: m.dagordning, spelasIn: true })
      meddela(`Mötet ${dag(m.datum)} spelas in. ${m.kallelseSkickad ? 'Skicka kallelsen igen, så att alla vet.' : 'Det står i kallelsen, så att alla vet.'}`)
      setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
    setArbetar(false)
  }
  const skickad = async (m: Mote) => {
    setArbetar(true)
    try { await markeraKallelse(m.id); meddela(`Kallelsen till mötet ${dag(m.datum)} är märkt som skickad.`); setKallar(null); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
    setArbetar(false)
  }
  const bort = async (m: Mote) => {
    setArbetar(true)
    try { await taBortMote(m.id); meddela(`Mötet ${dag(m.datum)} är borttaget.`); setTarBort(null); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Mötet togs inte bort. ${felText(e)}`) }
    setArbetar(false)
  }
  const kopiera = async (text: string) => {
    try { await navigator.clipboard.writeText(text); meddela('Kallelsen är kopierad. Klistra in den i ett mejl eller ett sms.') }
    catch { meddelaFel('Det gick inte att kopiera. Markera texten och kopiera den för hand.') }
  }

  if (redigerar) {
    return <MoteForm foreningId={foreningId} mote={redigerar === 'nytt' ? null : redigerar} plats={senastePlats} vantar={vantar}
      klar={(text) => { setRedigerar(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Styrelsemöten"
        ingress={farSkriva ? 'Bestäm nästa möte, skicka kallelsen och spela in mötet. Efteråt skriver Styrsam ut det och föreslår ett protokoll.' : 'När nästa styrelsemöte är, vilka som kommer och vad som ska tas upp.'}
        forklaring={<>
          <p>När ni bestämmer ett möte föreslår Styrsam en dagordning: de punkter varje styrelsemöte har, och det som väntar på styrelsen just nu. Ändra den som ni vill.</p>
          <p>Styrsam skickar inte kallelsen. Du skickar den från din egen e-post, eller skriver ut den, och trycker sedan på ”Kallelsen är skickad”. Då ser alla i styrelsen att den har gått ut.</p>
          <p>Var och en svarar här om den kommer, så att ni ser i god tid om mötet blir beslutsfört. Lägg handlingar vid punkterna, och skriv egna anteckningar som bara du ser.</p>
          <p>På mötesdagen blir dagordningen punkterna i protokollet. Spelar ni in mötet skriver Styrsam ut det som sades och gör ett förslag till protokoll efter dagordningen. Utskriften och förslaget läses bara av styrelsen.</p>
          <p>Revisorn kan läsa mötena men inte ändra dem, och läser det justerade protokollet.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!moten && !fel && <Skelett rader={3} />}
      {moten && (
        <div className="space-y-10">
          {farSkriva && !planerade.some((m) => m.spelasIn) && <SpelaInPresentation nasta={kommande.find((m) => !m.protokollId) ?? null} arbetar={arbetar} markera={spelaIn} />}
          {kommande.length === 0 && (
            <Kort>
              <p className="font-bold">Inget styrelsemöte är bestämt</p>
              <p className="mt-1 max-w-prose text-muted">{farSkriva ? 'Bestäm dag, tid och plats. Styrsam föreslår en dagordning med det som väntar på styrelsen.' : 'Här syns nästa möte när styrelsen har bestämt det.'}</p>
              {farSkriva && <div className="mt-5"><Knapp variant="primar" onClick={() => setRedigerar('nytt')}>Bestäm nästa möte</Knapp></div>}
            </Kort>
          )}

          {kommande.map((m, nr) => {
            const idagEllerSen = dagarTill(m.datum) <= 0
            const text = kallelseText(m, foreningNamn, mig.namn, (infor?.handlingar ?? []).filter((h) => h.moteId === m.id))
            const sagt = (t: string) => { meddela(t); setVersion((v) => v + 1) }
            const amne = `Kallelse till styrelsemöte ${dag(m.datum)}`
            return (
              <section key={m.id} aria-labelledby={`mote-${m.id}`} data-test="mote">
                <p className="mb-2 text-help font-bold text-muted">{nr === 0 ? 'Nästa möte' : 'Mötet därefter'}</p>
                <Kort>
                  <h2 id={`mote-${m.id}`} className="text-h3">{moteRubrik(m)}</h2>
                  <p className="mt-1 text-muted">{m.plats ? `${m.plats}. ` : ''}{narText(m.datum)}.</p>
                  <p className="mt-3 flex flex-wrap gap-2">
                    {m.andratEfterKallelse ? <Markning ton="varning">Ändrat sedan kallelsen skickades {dag(m.kallelseSkickad!)}</Markning>
                      : m.kallelseSkickad ? <Markning ton="klar">Kallelsen skickades {dag(m.kallelseSkickad)}</Markning>
                      : <Markning>Kallelsen är inte skickad</Markning>}
                    {m.spelasIn && <Markning ton="klar">Spelas in</Markning>}
                  </p>
                  {infor && <Vilkakommer m={m} mig={mig} farSkriva={farSkriva} infor={infor} styrelsen={styrelsen} klar={sagt} />}
                  {infor ? <Dagordning m={m} farSkriva={farSkriva} infor={infor} dokument={dokument} klar={sagt} /> : <>
                    <h3 className="mt-6 font-bold">Dagordning</h3>
                    <ol className="mt-2 list-decimal space-y-1 pl-6" data-test="dagordning">{m.dagordning.map((p, i) => <li key={i}>{p}</li>)}</ol>
                  </>}

                  {kallar === m.id ? (
                    <div className="mt-6 border-t border-line pt-5" data-test="kallelse">
                      <h3 className="font-bold">Kallelsen</h3>
                      <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-card border border-line bg-bg p-4 font-sans text-body">{text}</pre>
                      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                        <a className={LANK_SOM_KNAPP}
                          href={`mailto:${epost.join(',')}?subject=${encodeURIComponent(amne)}&body=${encodeURIComponent(text)}`}>
                          <Ikon namn="brev" className="size-5 shrink-0" />Öppna ett mejl till styrelsen</a>
                        <DelaKnapp variant="lank" etikett="Dela kallelsen" titel={amne} text={text} />
                        <Knapp variant="lank" onClick={() => kopiera(text)}>Kopiera kallelsen</Knapp>
                      </div>
                      <p className="mt-3 max-w-prose text-help text-muted">{epost.length
                        ? `Mejlet öppnas i ditt eget mejlprogram med ${epost.length === 1 ? 'en mottagare ifylld' : `${epost.length} mottagare ifyllda`}. Styrsam skickar ingenting.`
                        : 'Mejlet öppnas i ditt eget e-postprogram. Fyll i mottagarna själv. Styrsam skickar ingenting.'}</p>
                      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5">
                        <Knapp disabled={arbetar} onClick={() => skickad(m)}>Kallelsen är skickad</Knapp>
                        <Knapp variant="lank" onClick={() => setKallar(null)}>Stäng</Knapp>
                      </div>
                    </div>
                  ) : tarBort === m.id ? (
                    <div className="mt-6 border-t border-line pt-5">
                      <p className="flex items-start gap-2 font-bold"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Ta bort mötet {dag(m.datum)}?</p>
                      <p className="mt-1 text-muted">{m.kallelseSkickad ? 'Kallelsen är redan skickad. Säg till styrelsen att mötet är inställt.' : 'Dagordningen tas bort med mötet.'}</p>
                      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Knapp disabled={arbetar} onClick={() => bort(m)}>Ja, ta bort mötet</Knapp>
                        <Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                      {farSkriva && idagEllerSen && <Knapp variant="primar" disabled={arbetar} onClick={() => skrivProtokoll(m)}>{m.protokollId ? 'Fortsätt på protokollet' : 'Skriv protokollet'}</Knapp>}
                      {farSkriva && !idagEllerSen && (!m.kallelseSkickad || m.andratEfterKallelse) && <Knapp variant="primar" onClick={() => setKallar(m.id)}>Skicka kallelsen</Knapp>}
                      {farSkriva && !idagEllerSen && m.kallelseSkickad && !m.andratEfterKallelse && <Knapp onClick={() => setKallar(m.id)}>Visa kallelsen</Knapp>}
                      <Knapp variant={farSkriva ? 'lank' : 'sekundar'} onClick={() => ga('underlag')}>Se underlaget till mötet</Knapp>
                      {farSkriva && !m.protokollId && <Knapp variant="lank" onClick={() => setRedigerar(m)}>Ändra mötet</Knapp>}
                      {farSkriva && !m.protokollId && <Knapp variant="lank" onClick={() => setTarBort(m.id)}>Ta bort</Knapp>}
                    </div>
                  )}
                  {/* På mötesdagen spelas mötet in här. Utskriften och förslaget till protokoll kommer när mötet är slut. */}
                  {farSkriva && dagarTill(m.datum) === 0 && (
                    <MotetsInspelning mote={{ id: m.id, datum: m.datum, foreningId, foreningNamn }} kanSpelaInNu protokollKlart={false} aviserad={m.spelasIn && !!m.kallelseSkickad}
                      anvant={(id) => { try { sessionStorage.setItem(OPPNA_PROTOKOLL, id) } catch { /* utan lagring öppnas listan */ } ga('protokoll') }} />
                  )}
                </Kort>
              </section>
            )
          })}

          {attSkriva.length > 0 && (
            <section aria-labelledby="mote-skriv">
              <h2 id="mote-skriv" className="mb-3 text-h3">Protokoll att skriva</h2>
              <ul className="kort divide-y divide-line rounded-card border border-line bg-card">
                {attSkriva.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5 sm:p-6" data-test="mote-skriv">
                    <span className="min-w-0">
                      <span className="block font-bold">Styrelsemöte {dag(m.datum)}</span>
                      <span className="mt-1 block text-help text-muted">{m.protokollId ? 'Protokollet är ett utkast.' : 'Protokollet är inte påbörjat.'}</span>
                    </span>
                    {farSkriva && <Knapp disabled={arbetar} onClick={() => skrivProtokoll(m)}>{m.protokollId ? 'Fortsätt på protokollet' : 'Skriv protokollet'}<span className="sr-only"> från {dag(m.datum)}</span></Knapp>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            {farSkriva && kommande.length > 0 && <Knapp ikon="moten" onClick={() => setRedigerar('nytt')}>Bestäm ett möte till</Knapp>}
            <Knapp variant="lank" onClick={() => ga('protokoll')}>Protokoll från tidigare möten</Knapp>
            {kommande.length === 0 && <Knapp variant="lank" onClick={() => ga('underlag')}>Underlag: det som väntar på styrelsen</Knapp>}
          </div>
        </div>
      )}
    </div>
  )
}

// En punkt kan vara lång. Fältet växer med texten, så att hela punkten syns också på en smal telefon.
function Punktfalt({ varde, andra }: { varde: string; andra: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [varde])
  return <textarea ref={ref} rows={1} maxLength={200} className={`${inmatning} block resize-none overflow-hidden`} value={varde} placeholder="Vad som ska tas upp"
    onChange={(e) => andra(e.target.value.replace(/\n/g, ' '))} />
}

// ---------------------------------------------------------------- att bestämma eller ändra ett möte
function MoteForm({ foreningId, mote, plats: senastePlats, vantar, klar }: {
  foreningId: string; mote: Mote | null; plats: string; vantar: Vantar | null; klar: (text?: string) => void
}) {
  const { meddelaFel } = useApp()
  const [forslag] = useState(() => foreslaDagordning(mote ? null : vantar))
  const [datum, setDatum] = useState(mote?.datum ?? '')
  const [tid, setTid] = useState(mote?.tid ?? '18:30')
  const [plats, setPlats] = useState(mote?.plats ?? senastePlats)
  const [punkter, setPunkter] = useState<string[]>(mote?.dagordning ?? forslag.punkter)
  const [spelasIn, setSpelasIn] = useState(mote?.spelasIn ?? false)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const idag = lokalIdag()

  const laggTill = () => setPunkter((p) => {
    const i = p.findIndex((x) => /^övriga frågor/i.test(x.trim()))
    return i < 0 ? [...p, ''] : [...p.slice(0, i), '', ...p.slice(i)]
  })
  const flytta = (n: number, steg: number) => setPunkter((p) => {
    const till = n + steg
    if (till < 0 || till >= p.length) return p
    const ny = [...p]; [ny[n], ny[till]] = [ny[till], ny[n]]
    return ny
  })
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const rena = punkter.map((p) => p.trim()).filter(Boolean)
    if (!datum) { setFel('Välj vilken dag mötet är.'); return }
    if (datum < idag) { setFel('Dagen har redan varit. Välj i dag eller en senare dag.'); return }
    if (!/^\d{2}:\d{2}/.test(tid)) { setFel('Skriv vilken tid mötet börjar, till exempel 18.30.'); return }
    if (rena.length === 0) { setFel('Dagordningen behöver minst en punkt.'); return }
    setFel(''); setSparar(true)
    try {
      await planeraMote(foreningId, mote?.id ?? null, { datum, tid: tid.slice(0, 5), plats, dagordning: rena, spelasIn })
      klar(mote ? `Mötet ${dag(datum)} är ändrat.` : `Mötet ${dag(datum)} är bestämt. Skicka kallelsen när dagordningen är klar.`)
    } catch (err) { meddelaFel(`Mötet sparades inte. ${felText(err)}`); setSparar(false) }
  }

  return (
    <form onSubmit={spara} noValidate data-test="mote-form">
      <Sidhuvud tillbaka={() => klar()} titel={mote ? 'Ändra mötet' : 'Bestäm nästa möte'}
        ingress={mote?.kallelseSkickad ? 'Kallelsen är redan skickad. Ändrar du något här behöver den skickas igen.' : 'Dag, tid, plats och dagordning. Kallelsen skickar du i nästa steg.'} />
      <div className="space-y-8">
        <Kort>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Dag"><input type="date" required min={idag} className={inmatning} value={datum} onChange={(e) => setDatum(e.target.value)} /></Falt>
            <Falt etikett="Klockan"><input type="time" required className={inmatning} value={tid} onChange={(e) => setTid(e.target.value)} /></Falt>
          </div>
          <div className="mt-5">
            <Falt etikett="Plats" hjalp="Till exempel Föreningslokalen, hemma hos någon eller en länk till ett videomöte.">
              <input className={inmatning} maxLength={200} value={plats} onChange={(e) => setPlats(e.target.value)} />
            </Falt>
          </div>
          <label className="mt-6 flex min-h-12 items-start gap-3" data-test="mote-spelas-in">
            <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" checked={spelasIn} onChange={(e) => setSpelasIn(e.target.checked)} />
            <span>
              <span className="block font-bold">Mötet spelas in</span>
              <span className="mt-1 block text-help text-muted">Det står i kallelsen, så att alla vet i förväg. Efter mötet skriver Styrsam ut det som sades och gör ett förslag till protokoll.</span>
            </span>
          </label>
        </Kort>

        <section aria-labelledby="mote-dagordning">
          <h2 id="mote-dagordning" className="text-h3">Dagordning</h2>
          {!mote && forslag.tillagt.length > 0 && (
            <p className="mt-2 max-w-prose text-muted" data-test="mote-forslag">Styrsam har lagt till {forslag.tillagt.length === 1 ? 'en punkt' : `${forslag.tillagt.length} punkter`} om det som väntar på styrelsen just nu, till exempel {forslag.tillagt[0].replace(/^./, (c) => c.toLowerCase())}. Ändra eller ta bort det som inte ska med.</p>
          )}
          <ol className="mt-4 space-y-3">
            {punkter.map((p, n) => (
              <li key={n} className="flex items-start gap-2 sm:gap-3" data-test="mote-punkt">
                <span className="mt-2.5 w-7 shrink-0 text-right font-serif text-h4 tabular-nums text-muted" aria-hidden="true">{n + 1}</span>
                <label className="block min-w-0 flex-1">
                  <span className="sr-only">Punkt {n + 1}</span>
                  <Punktfalt varde={p} andra={(v) => setPunkter((l) => l.map((x, k) => (k === n ? v : x)))} />
                </label>
                <button type="button" disabled={n === 0} onClick={() => flytta(n, -1)} aria-label={`Flytta upp punkt ${n + 1}`}
                  className="grid size-12 shrink-0 place-items-center rounded-full border border-line bg-card disabled:opacity-40"><Ikon namn="pil" className="size-5 -rotate-90" /></button>
                <button type="button" onClick={() => setPunkter((l) => l.filter((_, k) => k !== n))} aria-label={`Ta bort punkt ${n + 1}`}
                  className="grid size-12 shrink-0 place-items-center rounded-full border border-line bg-card"><Ikon namn="stang" className="size-5" /></button>
              </li>
            ))}
          </ol>
          <div className="mt-4"><Knapp onClick={laggTill}>Lägg till en punkt</Knapp></div>
        </section>

        <Kort>
          {fel && <p className="mb-4 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : mote ? 'Spara ändringarna' : 'Spara mötet'}</Knapp>
            <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
          </div>
        </Kort>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------- att spela in mötet
// Visas för styrelsen tills föreningen har märkt sitt första möte som inspelat.
function SpelaInPresentation({ nasta, arbetar, markera }: { nasta: Mote | null; arbetar: boolean; markera: (m: Mote) => void }) {
  return (
    <section aria-labelledby="spela-in-rubrik" data-test="spela-in-presentation">
      <Kort>
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary" aria-hidden="true"><Ikon namn="mic" className="size-6" /></span>
          <div className="min-w-0">
            <h2 id="spela-in-rubrik" className="text-h3">Få ett förslag till protokoll</h2>
            <p className="mt-2 max-w-prose">Spela in styrelsemötet, så skriver Styrsam ut det och gör ett förslag till protokoll efter dagordningen.</p>
          </div>
        </div>
        {nasta && <div className="mt-5"><Knapp disabled={arbetar} onClick={() => markera(nasta)}>Välj att spela in mötet {dag(nasta.datum)}</Knapp></div>}
        <details className="mt-3">
        <summary className="min-h-12 cursor-pointer py-2 font-bold">Så går det till</summary>
        <ol className="mt-2 space-y-3">
          {[
            'Kryssa i att mötet spelas in när du bestämmer det. Då står det i kallelsen.',
            'På mötesdagen trycker du på Spela in mötet, när alla i rummet vet om det.',
            'Utskriften och förslaget sparas under Dokument och läses bara av styrelsen. Ljudet tas bort.',
            'Ni granskar förslaget och justerar protokollet som vanligt.',
          ].map((t, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="w-6 shrink-0 text-right font-serif text-h4 tabular-nums text-muted" aria-hidden="true">{i + 1}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
        </details>
      </Kort>
    </section>
  )
}
