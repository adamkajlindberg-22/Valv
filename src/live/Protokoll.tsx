import { useEffect, useRef, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp, useOsparat, Mer, UtkastRad } from '../ui'
import { platsText } from './motesplats'
import { hamtaUtkast, useUtkast } from '../utkast'
import {
  STYRELSEROLLER, attAnmala, hamtaDokument, hamtaForslag, hamtaAllaUppdrag, hamtaInforMotet, hamtaInspelningar, hamtaMoten, hamtaProtokoll, kopplaUnderskrivet, pagarDen, protokollForMote, type Mote, lokalIdag, protokollKlart, sparaProtokoll, taBortProtokollutkast,
  type Dok, type Forslag, type InforMotet, type Ledamot, type Mig, type Protokoll, type ProtokollBeslut, type ProtokollInnehall, type ProtokollPunkt,
} from './data'
import { oppnaFil } from './hjalp'
import { OPPNA_PROTOKOLL } from './genvag'
import { MotetsInspelning } from './Inspelning'
import { arVisning } from './klient'
import { dag, dagarTill, datumMedAr, felText, svDatum } from './text'
import { pappersark, skrivUtPapper } from './papper.ts'
import { useVersion } from './nat'

// Punkten som anmäler beslut som styrelsen har fattat mellan mötena. Rubriken känns igen av databasen också.
export const ANMALAN = 'Anmälan av beslut mellan möten'
export const arAnmalan = (rubrik: string) => /^anmälan av beslut mellan möten/i.test(rubrik.trim())
// Den som har svarat jäv har inte deltagit i beslutet, och det ska stå i protokollet.
export const anmalanText = (l: Forslag[], namn: (id: string) => string) => `Följande beslut har fattats mellan mötena. Alla ordinarie ledamöter har svarat, och ingen har sagt nej. Besluten anmäls här.\n${l.map((x) => {
  const jav = x.svar.filter((s) => s.svar === 'jav').map((s) => namn(s.personId)).sort((a, b) => a.localeCompare(b, 'sv'))
  return `– ${x.text} (${svDatum(x.avgjort ?? x.skapad)})${jav.length ? `. Deltog inte på grund av jäv: ${jav.join(', ')}` : ''}`
}).join('\n')}`

// Protokollet skrivs i Styrsam, under eller efter mötet. När det är klart blir besluten uppföljningar under Beslut,
// och protokollet skrivs ut för att skrivas under. Det underskrivna protokollet läggs in under Dokument och kopplas hit.

const MALL: ProtokollPunkt[] = [
  { rubrik: 'Mötets öppnande', text: 'Ordföranden öppnade mötet.', beslut: [] },
  { rubrik: 'Val av justerare', text: '', beslut: [] },
  { rubrik: 'Godkännande av dagordningen', text: 'Dagordningen godkändes.', beslut: [] },
  { rubrik: 'Föregående protokoll', text: 'Föregående protokoll lades till handlingarna.', beslut: [] },
  { rubrik: 'Ekonomi', text: '', beslut: [] },
  { rubrik: 'Ärenden från medlemmarna', text: '', beslut: [] },
  { rubrik: 'Övriga frågor', text: '', beslut: [] },
  { rubrik: 'Nästa möte', text: '', beslut: [] },
  { rubrik: 'Mötets avslutande', text: 'Ordföranden avslutade mötet.', beslut: [] },
]

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const POPUP = 'Webbläsaren stoppade fönstret med protokollet. Tillåt fönster från Styrsam och försök igen.'

function skrivUt(p: Protokoll, forening: string, namn: (id?: string | null) => string, meddela: (t: string) => void) {
  const flik = window.open('', '_blank')
  if (!flik) { meddela(POPUP); return }
  const i = p.innehall
  const paragrafer = i.punkter.map((pk, n) => `<section><h2>§ ${n + 1} ${skydda(pk.rubrik)}</h2>
${pk.text.trim() ? pk.text.trim().split(/\n+/).map((s) => `<p>${skydda(s)}</p>`).join('') : ''}
${pk.beslut.map((b) => `<p class="beslut"><strong>Beslut:</strong> ${skydda(b.text.trim().replace(/[.!?]+$/, ''))}${b.ansvarig ? `. Ansvarig: ${skydda(namn(b.ansvarig))}` : ''}${b.uppfoljning ? `. Följs upp ${skydda(datumMedAr(b.uppfoljning))}` : ''}.</p>${(b.reservationer ?? []).map((r) => `<p class="beslut"><strong>Reservation:</strong> ${skydda(namn(r.person))} reserverade sig mot beslutet.${r.skal ? ` Skäl: ${skydda(r.skal)}` : ''}</p>`).join('')}`).join('')}</section>`)
  const signatur = (roll: string, id?: string) => `<div class="sign"><div class="linje"></div><p>${skydda(roll)}${id ? `<br>${skydda(namn(id))}` : ''}</p></div>`
  // Underskrifterna följer alltid med den sista paragrafen, så att de aldrig står ensamma på ett eget blad.
  skrivUtPapper(flik, pappersark({
    titel: `Protokoll ${p.datum}, ${forening}`, forening, hoger: datumMedAr(p.datum),
    extra: `h2{margin-top:4.6mm}.huvud{margin-bottom:9mm}.beslut{border-left:2pt solid #A8853F;padding-left:3.5mm}.signaturer{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8mm;margin-top:6mm}.linje{border-bottom:.8pt solid #161B24;height:10mm}.sign p{margin:1.5mm 0 0;font-size:10.5pt}`,
    kropp: `<h1>Protokoll fört vid styrelsemöte</h1>
<p>${skydda(datumMedAr(p.datum))}${p.plats ? `, ${skydda(platsText(p.plats))}` : ''}</p>
<p><strong>Närvarande:</strong> ${i.narvarande.length ? skydda(i.narvarande.map((id) => namn(id)).join(', ')) : 'inte angivet'}.</p>
${paragrafer.slice(0, -1).join('')}
<div class="ihop">${paragrafer.at(-1) ?? ''}
<div class="signaturer">${signatur('Vid protokollet', i.sekreterare)}${signatur('Ordförande', i.ordforande)}${signatur('Justerare', i.justerare)}</div></div>`,
  }))
}

export function ProtokollSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Protokoll[] | null>(null)
  // Alla som har eller har haft ett uppdrag, så att namnen i äldre protokoll finns kvar.
  const [alla, setAlla] = useState<Ledamot[]>([])
  const styrelsen = alla.filter((l) => pagarDen(l, lokalIdag()))
  const [moten, setMoten] = useState<Mote[]>([])
  // Mötena vars inspelning finns kvar som text. När protokollet är klart kan den tas bort härifrån.
  const [inspelade, setInspelade] = useState<Set<string>>(new Set())
  const [tarBort, setTarBort] = useState('')
  const [dok, setDok] = useState<Dok[]>([])
  const [oanmalda, setOanmalda] = useState<Forslag[]>([])
  const [fel, setFel] = useState('')
  const [redigerar, setRedigerar] = useState<Protokoll | 'ny' | null>(null)
  const [version, setVersion] = useVersion()
  const [valtDok, setValtDok] = useState<Record<string, string>>({})
  const [arbetar, setArbetar] = useState('')

  useEffect(() => {
    let borta = false
    Promise.all([hamtaProtokoll(foreningId), hamtaAllaUppdrag(foreningId), hamtaDokument(foreningId), hamtaForslag(foreningId).catch(() => [] as Forslag[]), hamtaMoten(foreningId).catch(() => [] as Mote[])])
      .then(([p, s, d, fo, mo]) => { if (!borta) { setLista(p); setAlla(s); setMoten(mo); setDok(d.filter((x) => x.typ === 'protokoll' && !x.borttagen)); setOanmalda(attAnmala(fo)); setFel('') } },
        (e) => { if (!borta) setFel(felText(e)) })
    if (farSkriva) hamtaInspelningar(foreningId).then((l) => { if (!borta) setInspelade(new Set(l.map((x) => x.moteId))) }, () => {})
    return () => { borta = true }
  }, [foreningId, version, farSkriva])

  // Kommer man från ett möte öppnas utkastet som mötet skapade, med dagordningens punkter.
  useEffect(() => {
    if (!lista || !farSkriva) return
    let id: string | null = null
    try { id = sessionStorage.getItem(OPPNA_PROTOKOLL); sessionStorage.removeItem(OPPNA_PROTOKOLL) } catch { /* utan lagring visas listan */ }
    const p = id ? lista.find((x) => x.id === id && x.status === 'utkast') : null
    if (p) setRedigerar(p)
  }, [lista, farSkriva])

  const namn = (id?: string | null) => (!id ? '' : alla.find((l) => l.personId === id)?.namn ?? 'En tidigare ledamot')
  const forening = mig.forening?.namn ?? 'Föreningen'

  if (redigerar) {
    return <Skrivare mig={mig} foreningId={foreningId} senastePlats={platsText((lista ?? []).find((p) => p.plats)?.plats)} styrelsen={styrelsen} alla={alla} oanmalda={oanmalda} protokoll={redigerar === 'ny' ? null : redigerar}
      klar={(text) => { setRedigerar(null); setVersion((v) => v + 1); if (text) meddela(text) }} skrivUt={(p) => skrivUt(p, forening, namn, meddela)} />
  }

  const utkast = (lista ?? []).filter((p) => p.status === 'utkast')
  const vantar = (lista ?? []).filter((p) => p.status === 'for_justering' && !p.underskrivet)
  const klara = (lista ?? []).filter((p) => p.status === 'justerat' || (p.status === 'for_justering' && p.underskrivet))

  // Utkastet hämtas på nytt när det öppnas, så att man inte börjar från en text som någon annan redan har ändrat.
  const fortsatt = async (p: Protokoll) => {
    setArbetar(p.id)
    try {
      const l = await hamtaProtokoll(foreningId)
      const nu = l.find((x) => x.id === p.id)
      if (nu?.status === 'utkast') setRedigerar(nu)
      else { setLista(l); meddelaFel(nu ? 'Protokollet är redan klart och går inte att ändra.' : 'Utkastet är borttaget.') }
    } catch (e) { meddelaFel(`Utkastet öppnades inte. ${felText(e)}`) }
    setArbetar('')
  }
  // Ett möte som var bestämt i förväg och saknar protokoll. Då börjar protokollet med mötets egen dagordning.
  const utanProtokoll = moten.filter((m) => m.planerat && !m.protokollId && dagarTill(m.datum) <= 0 && dagarTill(m.datum) >= -60).reverse()
  const franMote = async (m: Mote) => {
    setArbetar(m.id)
    try {
      const id = await protokollForMote(m.id)
      const l = await hamtaProtokoll(foreningId)
      setLista(l)
      const p = l.find((x) => x.id === id && x.status === 'utkast')
      if (p) setRedigerar(p); else setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Protokollet gick inte att börja på. ${felText(e)}`) }
    setArbetar('')
  }
  const taBort = async (p: Protokoll) => {
    setArbetar(p.id)
    try { await taBortProtokollutkast(p.id); setTarBort(''); meddela(`Utkastet från ${dag(p.datum)} är borttaget.`); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det togs inte bort. ${felText(e)}`) }
    setArbetar('')
  }
  const koppla = async (p: Protokoll) => {
    const d = valtDok[p.id]
    if (!d) { meddelaFel('Välj det underskrivna protokollet i listan först.'); return }
    setArbetar(p.id)
    try { await kopplaUnderskrivet(p.id, d); meddela(`Det underskrivna protokollet från ${dag(p.datum)} är kopplat.`); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det kopplades inte. ${felText(e)}`) }
    setArbetar('')
  }
  const rubrik = (p: Protokoll) => `Styrelsemöte ${datumMedAr(p.datum)}`
  const antalBeslut = (p: Protokoll) => p.innehall.punkter.reduce((n, pk) => n + pk.beslut.length, 0)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Protokoll"
        ingress="Skriv protokollet under eller efter mötet. Spelar ni in mötet finns ett förslag att utgå från. När protokollet är klart blir besluten uppföljningar och det skrivs ut för underskrift."
        forklaring={<>
          <p>Mallen har de punkter som de flesta styrelsemöten har. Ändra, ta bort eller lägg till punkter. Ett beslut skrivs under den punkt där det fattades, med vem som ansvarar och när det följs upp.</p>
          <p>Den som röstar emot ett beslut kan reservera sig. Reservationen skrivs under beslutet, står i protokollet och följer med beslutet till Beslut att följa upp.</p>
          <p>Ett utkast kan alla i styrelsen ändra tills någon trycker Protokollet är klart. Sedan går det inte att ändra, besluten finns under Beslut att följa upp, och protokollet skrivs ut. Ordföranden, den som förde protokollet och justeraren skriver under. Lägg sedan in det underskrivna protokollet under Dokument och koppla det här.</p>
          <p>Revisorn kan läsa protokollen men inte ändra dem.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={3} />}
      {lista && (
        <div className="space-y-10">
          {farSkriva && (utanProtokoll.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3" data-test="protokoll-fran-mote">
              {utanProtokoll.slice(0, 3).map((m, i) => (
                <Knapp key={m.id} variant={i === 0 ? 'primar' : 'sekundar'} disabled={arbetar === m.id} onClick={() => franMote(m)}>Skriv protokollet från mötet {dag(m.datum)}</Knapp>
              ))}
              <Knapp variant="lank" onClick={() => setRedigerar('ny')}>Skriv ett protokoll från ett annat möte</Knapp>
            </div>
          ) : <Knapp variant="primar" onClick={() => setRedigerar('ny')}>Skriv ett nytt protokoll</Knapp>)}

          {utkast.length > 0 && (
            <section aria-labelledby="p-utkast">
              <h2 id="p-utkast" className="mb-3 text-h3">Utkast</h2>
              <ul className="kort divide-y divide-line rounded-card border border-line bg-card">
                {utkast.map((p) => (
                  <li key={p.id} data-traff={p.id} className="p-5 sm:p-6" data-test="protokoll-utkast">
                    <p className="font-bold">{rubrik(p)}</p>
                    <p className="mt-1 text-help text-muted">Utkast med {p.innehall.punkter.length === 1 ? 'en punkt' : `${p.innehall.punkter.length} punkter`} och {antalBeslut(p) === 1 ? 'ett beslut' : `${antalBeslut(p)} beslut`}. Ändrat {dag(p.andrad)}.</p>
                    {tarBort === p.id && (
                      <div className="mt-4 border-t border-line pt-4" role="alert">
                        <p className="flex items-start gap-2 font-bold"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Ta bort utkastet från {dag(p.datum)}?</p>
                        <p className="mt-1 max-w-prose text-muted">Det som är skrivet går inte att få tillbaka.{moten.some((m) => m.id === p.moteId && m.planerat) ? ' Mötet med dagordningen finns kvar.' : ' Är mötet inspelat tas inspelningen och det som är nedskrivet också bort.'}</p>
                        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                          <Knapp disabled={arbetar === p.id} onClick={() => taBort(p)}>Ja, ta bort utkastet</Knapp>
                          <Knapp variant="lank" onClick={() => setTarBort('')}>Avbryt</Knapp>
                        </div>
                      </div>
                    )}
                    {farSkriva && tarBort !== p.id && (
                      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Knapp disabled={arbetar === p.id} onClick={() => fortsatt(p)}>Fortsätt skriva<span className="sr-only"> protokollet från {dag(p.datum)}</span></Knapp>
                        <Mer om={`utkastet från ${dag(p.datum)}`}><Knapp variant="lank" disabled={arbetar === p.id} onClick={() => setTarBort(p.id)}>Ta bort utkastet</Knapp></Mer>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {vantar.length > 0 && (
            <section aria-labelledby="p-vantar">
              <h2 id="p-vantar" className="mb-3 text-h3">Väntar på underskrift</h2>
              <ul className="kort divide-y divide-line rounded-card border border-line bg-card">
                {vantar.map((p) => (
                  <li key={p.id} data-traff={p.id} className="p-5 sm:p-6" data-test="protokoll-vantar">
                    <p className="font-bold">{rubrik(p)}</p>
                    <p className="mt-1 text-help text-muted">Klart. {antalBeslut(p) === 0 ? 'Inga beslut.' : `${antalBeslut(p) === 1 ? 'Beslutet finns' : `De ${antalBeslut(p)} besluten finns`} under Beslut att följa upp.`} Skriv ut det, så att {namn(p.innehall.ordforande) || 'ordföranden'} och {namn(p.innehall.justerare) || 'justeraren'} kan skriva under.</p>
                    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                      <Knapp ikon="dokument" onClick={() => skrivUt(p, forening, namn, meddela)}>Skriv ut protokollet<span className="sr-only"> från {dag(p.datum)}</span></Knapp>
                    </div>
                    {farSkriva && p.moteId && inspelade.has(p.moteId) && (
                      <MotetsInspelning jag={mig.personId} namn={namn} mote={{ id: p.moteId, datum: p.datum, foreningId, foreningNamn: forening }} kanSpelaInNu={false} protokollKlart anvant={() => {}} />
                    )}
                    {farSkriva && (
                      <div className="mt-5 border-t border-line pt-4">
                        {dok.length === 0 ? (
                          <p className="text-help text-muted">När det är underskrivet: lägg in det under Dokument som ett protokoll, och koppla det sedan här.
                            {' '}<button className="font-bold text-ink underline decoration-brass underline-offset-4" onClick={() => ga('dokument')}>Gå till Dokument</button>.</p>
                        ) : (
                          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                            <div className="min-w-0 flex-1 basis-60">
                              <Falt etikett="Det underskrivna protokollet" hjalp="Lägg in det under Dokument först, som ett protokoll.">
                                <select className={inmatning} value={valtDok[p.id] ?? ''} onChange={(e) => setValtDok((v) => ({ ...v, [p.id]: e.target.value }))}>
                                  <option value="">Välj under Dokument</option>
                                  {dok.map((d) => <option key={d.id} value={d.id}>{d.titel}{d.datum ? `, ${dag(d.datum)}` : ''}</option>)}
                                </select>
                              </Falt>
                            </div>
                            <Knapp disabled={arbetar === p.id} onClick={() => koppla(p)}>Koppla</Knapp>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {klara.length > 0 && (
            <section aria-labelledby="p-klara">
              <h2 id="p-klara" className="mb-3 text-h3">Underskrivna</h2>
              <ul className="kort divide-y divide-line rounded-card border border-line bg-card">
                {klara.map((p) => {
                  const d = dok.find((x) => x.id === p.underskrivet)
                  return (
                    <li key={p.id} data-traff={p.id} className="p-5 sm:p-6" data-test="protokoll-klart">
                      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                      <span className="min-w-0">
                        <span className="block font-bold">{rubrik(p)}</span>
                        <span className="mt-1 block text-help text-muted">{antalBeslut(p) === 1 ? 'Ett beslut' : `${antalBeslut(p)} beslut`}. {p.status === 'justerat' ? 'Justerat.' : 'Underskrivet.'}</span>
                      </span>
                      <span className="flex flex-wrap gap-x-6 gap-y-2">
                        {d && <Knapp onClick={() => oppnaFil(d.filvag, meddela)}>Öppna det underskrivna<span className="sr-only"> från {dag(p.datum)}</span></Knapp>}
                        <Knapp variant="lank" onClick={() => skrivUt(p, forening, namn, meddela)}>Skriv ut</Knapp>
                      </span>
                      </div>
                      {farSkriva && p.moteId && inspelade.has(p.moteId) && (
                        <MotetsInspelning jag={mig.personId} namn={namn} mote={{ id: p.moteId, datum: p.datum, foreningId, foreningNamn: forening }} kanSpelaInNu={false} protokollKlart anvant={() => {}} />
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {lista.length === 0 && (
            <Kort>
              <p className="font-bold">Inga protokoll skrivna i Styrsam än</p>
              <p className="mt-1 text-muted">{farSkriva ? 'Skriv nästa protokoll här, så blir besluten uppföljningar av sig själva. Äldre protokoll lägger ni in under Dokument.' : 'Här syns protokollen när styrelsen har skrivit dem i Styrsam.'}</p>
            </Kort>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- att skriva protokollet
function Skrivare({ mig, foreningId, senastePlats, styrelsen, alla, oanmalda, protokoll, klar, skrivUt: skrivUtP }: {
  mig: Mig; foreningId: string; senastePlats: string; styrelsen: Ledamot[]; alla: Ledamot[]; oanmalda: Forslag[]; protokoll: Protokoll | null
  klar: (text?: string) => void; skrivUt: (p: Protokoll) => void
}) {
  const { meddelaFel } = useApp()
  const ledamoter = styrelsen.filter((l) => STYRELSEROLLER.includes(l.roll))
  const forslag = (roll: string) => ledamoter.find((l) => l.roll === roll)?.personId
  const [id, setId] = useState<string | null>(protokoll?.id ?? null)
  // Handlingarna till punkterna och den egna anteckningen inför mötet, som stöd när protokollet skrivs.
  const [infor, setInfor] = useState<InforMotet | null>(null)
  // Ett nytt protokoll får sitt möte när det sparas första gången. Då går mötet att spela in härifrån.
  const [moteId, setMoteId] = useState<string | null>(protokoll?.moteId ?? null)
  const [aiUtkast, setAiUtkast] = useState(!!protokoll?.aiUtkast)
  useEffect(() => {
    if (!moteId) return
    let borta = false
    hamtaInforMotet(foreningId).then((i) => { if (!borta) setInfor(i) }, () => {})
    return () => { borta = true }
  }, [foreningId, moteId])
  const stod = (rubrik: string) => {
    if (!infor || !moteId) return null
    const hs = infor.handlingar.filter((h) => h.moteId === moteId && h.punkt === rubrik)
    const a = infor.anteckningar.find((x) => x.moteId === moteId && x.punkt === rubrik)
    if (!hs.length && !a) return null
    return (
      <div className="mt-3 space-y-1 rounded-card border border-dashed border-kontroll px-4 py-3 text-help" data-test="protokoll-stod">
        {hs.map((h) => <p key={h.id}><span className="font-bold">Handling: </span>{[h.titel, h.text].filter(Boolean).join('. ')}</p>)}
        {a && <p><span className="font-bold">Din anteckning inför mötet, som bara du ser: </span><span className="whitespace-pre-line">{a.text}</span></p>}
      </div>
    )
  }
  // Det som inte hann sparas förra gången ligger kvar på enheten. Har någon annan sparat sedan dess märks det när man sparar.
  type Osparat = { datum: string; plats: string; inn: ProtokollInnehall; sedan: string | null }
  const nyckel = `protokoll:${id ?? `nytt:${foreningId}`}`
  const [forra, setForra] = useState(() => hamtaUtkast<Osparat>(nyckel))
  const [datum, setDatum] = useState(forra?.datum ?? (protokoll?.datum || lokalIdag()))
  const [plats, setPlats] = useState(forra?.plats ?? protokoll?.plats ?? senastePlats)
  const fran = (): ProtokollInnehall => protokoll?.innehall ?? {
    narvarande: ledamoter.map((l) => l.personId),
    ordforande: forslag('ordforande'),
    sekreterare: ledamoter.some((l) => l.personId === mig.personId) ? mig.personId : forslag('sekreterare'),
    punkter: MALL.map((p) => ({ ...p, beslut: [] })),
  }
  const [inn, setInn] = useState<ProtokollInnehall>(() => forra?.inn ?? fran())
  const [andrat, setAndrat] = useState(!!forra)
  // När utkastet senast sparades. Har någon annan sparat efter det visas deras text innan något skrivs över.
  const sedan = useRef<string | null>(forra ? forra.sedan : protokoll?.andrad ?? null)
  const slang = useUtkast<Osparat>(nyckel, { datum, plats, inn, sedan: sedan.current }, andrat)
  useOsparat(andrat, slang)
  const [annans, setAnnans] = useState<Protokoll | null>(null)
  const krock = useRef<HTMLDivElement>(null)
  useEffect(() => { if (annans) krock.current?.focus() }, [annans])
  const [sparar, setSparar] = useState(false)
  const [fraga, setFraga] = useState(false)
  const [klartMed, setKlartMed] = useState<{ p: Protokoll; antal: number } | null>(null)

  const satt = (f: (i: ProtokollInnehall) => ProtokollInnehall) => { setInn((i) => f(i)); setAndrat(true) }
  const punkt = (n: number, f: (p: ProtokollPunkt) => ProtokollPunkt) => satt((i) => ({ ...i, punkter: i.punkter.map((p, k) => (k === n ? f(p) : p)) }))
  const beslutet = (n: number, b: number, f: (x: ProtokollBeslut) => ProtokollBeslut) => punkt(n, (p) => ({ ...p, beslut: p.beslut.map((x, k) => (k === b ? f(x) : x)) }))
  // De som satt i styrelsen på mötesdagen, de som sitter nu och de som redan står som närvarande. Var och en en gång.
  const valjbara = alla.filter((l) => pagarDen(l, datum || lokalIdag()) || pagarDen(l, lokalIdag()) || inn.narvarande.includes(l.personId))
    .filter((l, i, a) => a.findIndex((x) => x.personId === l.personId) === i)
  const namnet = (id: string | null) => alla.find((l) => l.personId === id)?.namn ?? 'en ledamot'
  const narvarande = valjbara.filter((l) => inn.narvarande.includes(l.personId))
  const valbara = narvarande.length ? narvarande : ledamoter
  const antal = inn.punkter.reduce((n, p) => n + p.beslut.length, 0)

  const spara = async (): Promise<{ id: string; ren: ProtokollInnehall } | null> => {
    setSparar(true)
    try {
      // Ett beslut som lades till men aldrig skrevs tas bort innan det sparas.
      // En reservation utan namn tas bort. Tas punkten med anmälan bort anmäls inga beslut mellan möten.
      const ren: ProtokollInnehall = { ...inn, punkter: inn.punkter.map((p) => ({ ...p, beslut: p.beslut.filter((b) => b.text.trim() !== '')
        .map((b) => ({ ...b, reservationer: (b.reservationer ?? []).filter((r) => r.person) })) })) }
      if (!ren.punkter.some((p) => arAnmalan(p.rubrik))) delete ren.anmalda
      const svar = await sparaProtokoll(foreningId, id, datum, plats, ren, sedan.current)
      if ('krock' in svar) {
        const deras = (await hamtaProtokoll(foreningId)).find((x) => x.id === id) ?? null
        setAnnans(deras); setFraga(false); setSparar(false)
        if (!deras) meddelaFel('Utkastet sparades inte. Någon annan i styrelsen har ändrat eller tagit bort det. Kopiera din text innan du lämnar sidan.')
        return null
      }
      const nytt = svar.id
      sedan.current = svar.andrad
      slang(); setForra(null)
      setInn(ren)
      setId(nytt); setAndrat(false); setAnnans(null); setSparar(false)
      if (!moteId) hamtaProtokoll(foreningId).then((l) => setMoteId(l.find((x) => x.id === nytt)?.moteId ?? null), () => {})
      return { id: nytt, ren }
    } catch (e) { meddelaFel(`Utkastet sparades inte. ${felText(e)}`); setSparar(false); return null }
  }
  const gorKlart = async () => {
    const s = await spara()
    if (!s) return
    setSparar(true)
    try {
      const n = await protokollKlart(s.id)
      setKlartMed({ p: { id: s.id, datum, plats, status: 'for_justering', innehall: s.ren, underskrivet: null, andrad: new Date().toISOString(), skapadAv: mig.personId, moteId }, antal: n })
    } catch (e) { meddelaFel(`Protokollet blev inte klart. ${felText(e)}`) }
    setSparar(false); setFraga(false)
  }

  // Förslaget från inspelningen står nu i protokollet. Punkterna läses in på nytt från databasen.
  const efterForslag = async (pid: string) => {
    try {
      const p = (await hamtaProtokoll(foreningId)).find((x) => x.id === pid)
      if (p) { setInn(p.innehall); setId(p.id); setAiUtkast(true); setAndrat(false); sedan.current = p.andrad }
    } catch (e) { meddelaFel(`Protokollet kunde inte läsas in. ${felText(e)}`) }
  }

  const tagDeras = (p: Protokoll) => {
    setInn(p.innehall); setDatum(p.datum); setPlats(p.plats); setAiUtkast(!!p.aiUtkast)
    slang(); setForra(null)
    sedan.current = p.andrad; setAndrat(false); setAnnans(null)
  }
  const behallMin = async (p: Protokoll) => {
    sedan.current = p.andrad
    await spara()
  }
  // Punkterna i den andras version som inte är likadana här, så att man ser vad som skiljer innan man väljer.
  const likadan = (x: ProtokollPunkt) => JSON.stringify([x.rubrik.trim(), x.text.trim(), x.beslut.map((b) => [b.text.trim(), b.ansvarig ?? null, b.uppfoljning ?? null, (b.reservationer ?? []).length])])
  const skiljer = annans ? annans.innehall.punkter.filter((x) => !inn.punkter.some((y) => likadan(y) === likadan(x))) : []

  if (klartMed) {
    return (
      <div>
        <Sidhuvud titel="Protokollet är klart" ingress={`Styrelsemöte ${datumMedAr(datum)}. ${klartMed.antal === 0 ? 'Det hade inga beslut.' : klartMed.antal === 1 ? 'Beslutet finns nu under Beslut att följa upp.' : `De ${klartMed.antal} besluten finns nu under Beslut att följa upp.`}`} />
        <Kort>
          <p>Skriv ut protokollet. Den som förde protokollet, ordföranden och justeraren skriver under. Lägg sedan in det underskrivna under Dokument och koppla det under Protokoll.</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp variant="primar" onClick={() => skrivUtP(klartMed.p)}>Skriv ut protokollet</Knapp>
            <Knapp variant="lank" onClick={() => klar()}>Till protokollen</Knapp>
          </div>
        </Kort>
      </div>
    )
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => { if (!andrat || window.confirm('Du har ändringar som inte är sparade. Vill du lämna utan att spara?')) { slang(); klar() } }}
        titel={id ? 'Utkast till protokoll' : 'Nytt protokoll'}
        ingress="Det sparas som ett utkast tills du trycker Protokollet är klart. Alla i styrelsen kan fortsätta skriva på utkastet." />

      <div className="space-y-8">
        {forra && (
          <UtkastRad borjaOm={() => {
            slang(); setForra(null); setInn(fran()); setDatum(protokoll?.datum || lokalIdag()); setPlats(protokoll?.plats ?? senastePlats)
            sedan.current = protokoll?.andrad ?? null; setAndrat(false)
          }}>Det du skrev förra gången hann inte sparas, men det finns kvar här. Tryck på Spara utkastet längst ned, så ser resten av styrelsen det också.</UtkastRad>
        )}
        {aiUtkast && (
          <Kort ton="varning">
            <div data-ai-genererat="" data-test="protokoll-ai">
              <p className="font-bold">Skrivet av AI. Granska innan protokollet blir klart.</p>
              <p className="mt-1 max-w-prose">Punkterna är ett förslag som AI har gjort från inspelningen av mötet. Läs och rätta varje punkt. Det är styrelsen som ansvarar för protokollet.</p>
            </div>
          </Kort>
        )}
        {moteId && (
          <Kort>
            <MotetsInspelning forst jag={mig.personId} namn={namnet} mote={{ id: moteId, datum, foreningId, foreningNamn: mig.forening?.namn ?? 'Föreningen' }}
              kanSpelaInNu={dagarTill(datum) >= -1 || arVisning} protokollKlart={false}
              fore={async () => (andrat ? !!(await spara()) : true)} anvant={(pid) => void efterForslag(pid)} />
          </Kort>
        )}
        <Kort>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Mötets datum"><input type="date" required className={inmatning} value={datum} onChange={(e) => { setDatum(e.target.value); setAndrat(true) }} /></Falt>
            <Falt etikett="Plats" hjalp="Till exempel Föreningslokalen."><input className={inmatning} maxLength={1000} value={plats} onChange={(e) => { setPlats(e.target.value); setAndrat(true) }} /></Falt>
          </div>
          <fieldset className="mt-6">
            <legend className="mb-2 font-bold">Närvarande</legend>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {valjbara.map((l) => (
                <label key={l.personId} className="flex min-h-12 items-center gap-3">
                  <input type="checkbox" className="size-5 accent-[var(--c-ink)]" checked={inn.narvarande.includes(l.personId)}
                    onChange={(e) => satt((i) => ({ ...i, narvarande: e.target.checked ? [...i.narvarande, l.personId] : i.narvarande.filter((x) => x !== l.personId) }))} />
                  <span>{l.namn}{l.personId === mig.personId ? ' (du)' : ''}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            {([['ordforande', 'Mötets ordförande'], ['sekreterare', 'Vid protokollet'], ['justerare', 'Justerare']] as const).map(([k, etikett]) => (
              <Falt key={k} etikett={etikett}>
                <select className={inmatning} value={inn[k] ?? ''} onChange={(e) => satt((i) => ({ ...i, [k]: e.target.value || undefined }))}>
                  <option value="">Välj</option>
                  {valbara.map((l) => <option key={l.personId} value={l.personId}>{l.namn}</option>)}
                </select>
              </Falt>
            ))}
          </div>
        </Kort>

        {(() => {
          const kvar = oanmalda.filter((x) => !(inn.anmalda ?? []).includes(x.id))
          if (kvar.length === 0) return null
          const laggTill = () => satt((i) => {
            const attAnm = oanmalda
            const ny = { rubrik: ANMALAN, text: anmalanText(attAnm, namnet), beslut: [] }
            const finns = i.punkter.findIndex((p) => arAnmalan(p.rubrik))
            const sista = i.punkter.length - 1
            const punkter = finns >= 0 ? i.punkter.map((p, k) => (k === finns ? { ...p, text: ny.text } : p))
              : sista >= 0 && /avslut/i.test(i.punkter[sista].rubrik) ? [...i.punkter.slice(0, sista), ny, i.punkter[sista]] : [...i.punkter, ny]
            return { ...i, punkter, anmalda: attAnm.map((x) => x.id) }
          })
          return (
            <Kort ton="varning">
              <p className="font-bold" data-test="protokoll-anmal">{kvar.length === 1 ? 'Ett beslut har fattats mellan mötena och ska anmälas i protokollet' : `${kvar.length} beslut har fattats mellan mötena och ska anmälas i protokollet`}</p>
              <ul className="mt-2 max-w-prose list-disc pl-6">{kvar.map((x) => <li key={x.id}>{x.text}</li>)}</ul>
              <div className="mt-4"><Knapp onClick={laggTill}>Lägg till punkten i protokollet</Knapp></div>
            </Kort>
          )
        })()}

        <ol className="space-y-5">
          {inn.punkter.map((p, n) => (
            <li key={n} className="kort rounded-card border border-line bg-card p-5 sm:p-6" data-test="protokoll-punkt">
              <div className="flex items-baseline gap-3">
                <span className="shrink-0 font-serif text-h3 tabular-nums" aria-hidden="true">§ {n + 1}</span>
                <label className="block min-w-0 flex-1">
                  <span className="sr-only">Rubrik för paragraf {n + 1}</span>
                  <input className={`${inmatning} font-bold`} maxLength={200} value={p.rubrik} onChange={(e) => punkt(n, (x) => ({ ...x, rubrik: e.target.value }))} />
                </label>
              </div>
              {stod(p.rubrik)}
              <label className="mt-4 block">
                <span className="sr-only">Vad som sades under paragraf {n + 1}</span>
                <textarea rows={p.text ? 3 : 2} maxLength={6000} className={inmatning} placeholder="Vad som togs upp" value={p.text}
                  onChange={(e) => punkt(n, (x) => ({ ...x, text: e.target.value }))} />
              </label>
              {p.beslut.map((b, k) => (
                <div key={k} className="mt-4 rounded-card border border-line bg-bg p-4" data-test="protokoll-beslut">
                  <Falt etikett={`Beslut under § ${n + 1}`}>
                    <input className={inmatning} maxLength={500} value={b.text} placeholder="Till exempel: Byta lås till cykelrummet"
                      onChange={(e) => beslutet(n, k, (x) => ({ ...x, text: e.target.value }))} />
                  </Falt>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Falt etikett="Ansvarig">
                      <select className={inmatning} value={b.ansvarig ?? ''} onChange={(e) => beslutet(n, k, (x) => ({ ...x, ansvarig: e.target.value || null }))}>
                        <option value="">Ingen särskild</option>
                        {ledamoter.map((l) => <option key={l.personId} value={l.personId}>{l.namn}</option>)}
                      </select>
                    </Falt>
                    <Falt etikett="Följs upp">
                      <input type="date" className={inmatning} value={b.uppfoljning ?? ''} onChange={(e) => beslutet(n, k, (x) => ({ ...x, uppfoljning: e.target.value || null }))} />
                    </Falt>
                  </div>
                  {(b.reservationer ?? []).map((r, ri) => (
                    <div key={ri} className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2" data-test="protokoll-reservation">
                      <Falt etikett="Vem som reserverar sig">
                        <select className={inmatning} value={r.person} onChange={(e) => beslutet(n, k, (x) => ({ ...x, reservationer: (x.reservationer ?? []).map((y, j) => (j === ri ? { ...y, person: e.target.value } : y)) }))}>
                          <option value="">Välj</option>
                          {valbara.map((l) => <option key={l.personId} value={l.personId}>{l.namn}</option>)}
                        </select>
                      </Falt>
                      <Falt etikett="Skäl, om ledamoten vill ange det">
                        <input className={inmatning} maxLength={300} value={r.skal ?? ''} onChange={(e) => beslutet(n, k, (x) => ({ ...x, reservationer: (x.reservationer ?? []).map((y, j) => (j === ri ? { ...y, skal: e.target.value } : y)) }))} />
                      </Falt>
                      <div className="sm:col-span-2"><Knapp variant="lank" onClick={() => beslutet(n, k, (x) => ({ ...x, reservationer: (x.reservationer ?? []).filter((_, j) => j !== ri) }))}>Ta bort reservationen</Knapp></div>
                    </div>
                  ))}
                  <div className="mt-2 flex flex-wrap gap-x-6">
                    <Knapp variant="lank" onClick={() => beslutet(n, k, (x) => ({ ...x, reservationer: [...(x.reservationer ?? []), { person: '', skal: '' }] }))}>Någon reserverar sig<span className="sr-only"> mot beslutet under § {n + 1}</span></Knapp>
                    <Knapp variant="lank" onClick={() => punkt(n, (x) => ({ ...x, beslut: x.beslut.filter((_, j) => j !== k) }))}>Ta bort beslutet</Knapp>
                  </div>
                </div>
              ))}
              <div className="mt-3 flex flex-wrap gap-x-6">
                <Knapp variant="lank" onClick={() => punkt(n, (x) => ({ ...x, beslut: [...x.beslut, { text: '', ansvarig: null, uppfoljning: null }] }))}>Lägg till ett beslut<span className="sr-only"> under § {n + 1}</span></Knapp>
                <Knapp variant="lank" onClick={() => satt((i) => ({ ...i, punkter: i.punkter.filter((_, k) => k !== n) }))}>Ta bort punkten<span className="sr-only"> § {n + 1}</span></Knapp>
              </div>
            </li>
          ))}
        </ol>
        <Knapp ikon="dokument" onClick={() => satt((i) => {
          const sista = i.punkter.length - 1
          const ny = { rubrik: 'Ny punkt', text: '', beslut: [] }
          // En ny punkt hamnar före Mötets avslutande, om den finns sist.
          return sista >= 0 && /avslut/i.test(i.punkter[sista].rubrik)
            ? { ...i, punkter: [...i.punkter.slice(0, sista), ny, i.punkter[sista]] }
            : { ...i, punkter: [...i.punkter, ny] }
        })}>Lägg till en punkt</Knapp>

        {annans && (
          <div ref={krock} tabIndex={-1} className="scroll-mt-24 outline-none">
          <Kort ton="varning">
            <div data-test="protokoll-krock" role="alert">
              <h2 className="text-h3">Någon annan har sparat utkastet medan du skrev</h2>
              <p className="mt-2 max-w-prose">Därför sparades ingenting nu. Din text är kvar här på sidan. {skiljer.length === 0 ? 'Punkterna i den andra versionen är likadana som dina eller saknas.' : 'Det här står i den andra versionen och skiljer sig från din:'}</p>
              {skiljer.length > 0 && (
                <ul className="mt-4 space-y-3">
                  {skiljer.map((x, k) => (
                    <li key={k} className="rounded-card border border-line bg-bg px-4 py-3">
                      <p className="font-bold">{x.rubrik}</p>
                      {x.text.trim() && <p className="mt-1 whitespace-pre-line break-words">{x.text}</p>}
                      {x.beslut.map((b, j) => <p key={j} className="mt-1"><span className="font-bold">Beslut: </span>{b.text}</p>)}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 max-w-prose">Skriv in det du vill ha med i din text ovanför och spara sedan din version. Då ersätter den den andra. Eller fortsätt från den andra versionen. Då försvinner det du har skrivit sedan du öppnade utkastet.</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Knapp variant="primar" disabled={sparar} onClick={() => void behallMin(annans)}>Spara min version</Knapp>
                <Knapp disabled={sparar} onClick={() => tagDeras(annans)}>Fortsätt från den andra</Knapp>
              </div>
            </div>
          </Kort>
          </div>
        )}

        {!annans && <Kort>
          {fraga ? (
            <div data-test="protokoll-fraga">
              <p className="flex items-start gap-2 font-bold"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />När protokollet är klart går det inte att ändra.</p>
              <p className="mt-2 text-muted">{antal === 0 ? 'Det har inga beslut.' : antal === 1 ? 'Beslutet läggs in under Beslut att följa upp.' : `De ${antal} besluten läggs in under Beslut att följa upp.`} Sedan skriver ni ut det och skriver under.</p>
              {!inn.justerare && <p className="mt-2 font-bold text-err">Välj vem som justerar protokollet först.</p>}
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Knapp variant="primar" disabled={sparar || !inn.justerare} onClick={gorKlart}>{sparar ? 'Sparar' : 'Ja, protokollet är klart'}</Knapp>
                <Knapp variant="lank" onClick={() => setFraga(false)}>Avbryt</Knapp>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Knapp variant="primar" disabled={sparar} onClick={async () => { if (await spara()) klar(`Utkastet från ${dag(datum)} är sparat.`) }}>{sparar ? 'Sparar' : 'Spara utkastet'}</Knapp>
              <Knapp disabled={sparar} onClick={() => setFraga(true)}>Protokollet är klart</Knapp>
              {andrat ? <Markning>Inte sparat</Markning> : id ? <Markning ton="klar">Sparat</Markning> : null}
            </div>
          )}
        </Kort>}
      </div>
    </div>
  )
}
