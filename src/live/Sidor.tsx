import { useEffect, useRef, useState } from 'react'
import { angraMs, angraTid, Falt, Ikon, Installningar, inmatning, Knapp, Kort, Lankkort, Markning, Sidhuvud, Skelett, useApp } from '../ui'
import {
  attestlista, avtalUppsagt, beslutGenomfort, hamtaAllt, hamtaAvtal, hamtaBeslut, hamtaDokument, hamtaStyrelsen, laddaUpp,
  sparaBeslut, sparaDokument, taBortDokument, taBortFil, type Dok, type Ledamot, type LiveAvtal, type LiveBeslut, type Mig,
} from './data'
import { dag, dagarTill, felText } from './text'
import { DOKTYPER, oppnaFil, typnamn, uppfoljText, uppsagningText } from './hjalp'

export const FelRad = ({ text }: { text: string }) =>
  text ? <p role="alert" className="mt-4 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{text}</p> : null

/* ---------------------------------------------------------------- meny */

export function Meny() {
  const { ga } = useApp()
  return (
    <div>
      <Sidhuvud titel="Meny" ingress="Det som inte behövs varje dag." />
      <div className="space-y-4">
        <Lankkort ikon="dokument" titel="Dokument och avtal" text="Protokoll, stadgar, försäkring och avtal, och när avtalen ska sägas upp." onClick={() => ga('dokument')} />
        <Lankkort ikon="klocka" titel="Beslut att följa upp" text="Det styrelsen har bestämt, vem som gör det och när." onClick={() => ga('beslut')} />
        <Lankkort ikon="medlemmar" titel="Styrelsen" text="Vilka som sitter i styrelsen, och att bjuda in nya." onClick={() => ga('styrelsen')} />
        <Lankkort ikon="nyckel" titel="Föreningen" text="Abonnemanget, överlämningen vid styrelsebyte och att ta ut uppgifterna." onClick={() => ga('foreningen')} />
      </div>
      <section aria-labelledby="visning" className="mt-12 max-w-md border-t border-line pt-6">
        <h2 id="visning" className="text-h3">Så visas Valv för dig</h2>
        <p className="mt-1 mb-4 text-help text-muted">Det du väljer här gäller bara på den här enheten.</p>
        <Installningar />
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- föreningen */

export function Foreningen({ foreningId, foreningNamn }: { foreningId: string; foreningNamn: string }) {
  const { ga } = useApp()
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel={foreningNamn} ingress="Abonnemanget, överlämningen vid styrelsebyte och föreningens uppgifter." />
      <div className="space-y-4">
        <Lankkort ikon="nyckel" titel="Abonnemang" text="Provperiod, beställning och faktura för Valv." onClick={() => ga('abonnemang')} />
        <Lankkort ikon="dokument" titel="Överlämning vid styrelsebyte" text="En sida att skriva ut till den nya styrelsen: vilka som sitter, det som väntar och hur de tar över." onClick={() => ga('overlamning')} />
      </div>
      <TaUt foreningId={foreningId} foreningNamn={foreningNamn} />
    </div>
  )
}

// Föreningens uppgifter tillhör föreningen. Allt kan tas ut, gratis och när som helst.
function TaUt({ foreningId, foreningNamn }: { foreningId: string; foreningNamn: string }) {
  const { meddela } = useApp()
  const [hamtar, setHamtar] = useState<'' | 'lista' | 'allt'>('')
  const [fel, setFel] = useState('')
  const filnamn = (slut: string) => `${foreningNamn.toLowerCase().replace(/[^a-z0-9åäö]+/g, '-')}-${new Date().toISOString().slice(0, 10)}${slut}`
  const laddaNer = (namn: string, innehall: string, typ: string) => {
    const url = URL.createObjectURL(new Blob([innehall], { type: typ }))
    const a = document.createElement('a')
    a.href = url; a.download = namn; document.body.append(a); a.click(); a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const ta = async (vad: 'lista' | 'allt') => {
    setHamtar(vad); setFel('')
    try {
      const u = await hamtaAllt(foreningId)
      if (vad === 'lista') {
        laddaNer(filnamn('-attestlista.csv'), attestlista(u), 'text/csv;charset=utf-8')
        meddela(`Attestlistan med ${u.fakturor.length} fakturor är nedladdad. Den öppnas i ett kalkylprogram och kan skickas till revisorn.`)
      } else {
        laddaNer(filnamn('-allt.json'), JSON.stringify(u, null, 2), 'application/json')
        meddela('Allt om föreningen är nedladdat i en fil. Spara den på ett säkert ställe, eftersom den innehåller personuppgifter.')
      }
    } catch (e) {
      setFel(`Det gick inte att hämta uppgifterna. ${felText(e)}`)
    }
    setHamtar('')
  }
  return (
    <section aria-labelledby="ta-ut" className="mt-12 border-t border-line pt-8">
      <h2 id="ta-ut" className="text-h3">Ta ut föreningens uppgifter</h2>
      <p className="mt-2 max-w-prose">Uppgifterna tillhör föreningen. Ni kan ta ut dem när som helst, utan kostnad, till exempel för revisorn eller om ni byter system.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Knapp disabled={hamtar !== ''} onClick={() => ta('lista')}>{hamtar === 'lista' ? 'Hämtar attestlistan' : 'Ladda ner attestlistan'}</Knapp>
        <Knapp disabled={hamtar !== ''} onClick={() => ta('allt')}>{hamtar === 'allt' ? 'Hämtar allt' : 'Ladda ner allt om föreningen'}</Knapp>
      </div>
      <p className="mt-3 text-help text-muted">Attestlistan visar varje faktura med vem som attesterade och när. Den öppnas i ett kalkylprogram. Filen med allt innehåller också styrelsen, leverantörerna, ärendena, dokumentlistan, avtalen, besluten och loggen, så att ett annat system kan läsa in den. Själva dokumenten öppnar du ett och ett under Dokument och avtal.</p>
      <FelRad text={fel} />
    </section>
  )
}

/* ---------------------------------------------------------------- dokument och avtal */

export function DokumentSida({ foreningId, farSkriva }: { foreningId: string; farSkriva: boolean }) {
  const { ga, meddela } = useApp()
  const [dok, setDok] = useState<Dok[] | null>(null)
  const [avtal, setAvtal] = useState<LiveAvtal[]>([])
  const [fel, setFel] = useState('')
  const [sok, setSok] = useState('')
  const [ny, setNy] = useState(false)
  const [borta, setBorta] = useState<Set<string>>(new Set())
  const timers = useRef(new Map<string, number>())
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let slut = false
    Promise.all([hamtaDokument(foreningId), hamtaAvtal(foreningId)])
      .then(([d, a]) => { if (!slut) { setDok(d); setAvtal(a); setFel('') } })
      .catch((e) => { if (!slut) setFel(felText(e)) })
    return () => { slut = true }
  }, [foreningId, version])

  // Det tas bort först när ångra-tiden har gått.
  const senare = (id: string, text: string, gor: () => Promise<void>, angrat: string) => {
    setBorta((b) => new Set(b).add(id))
    const ta = () => setBorta((b) => { const n = new Set(b); n.delete(id); return n })
    const timer = window.setTimeout(async () => {
      timers.current.delete(id)
      try { await gor() } catch (e) { meddela(`Det gick inte att spara. ${felText(e)}`) }
      ta(); setVersion((v) => v + 1)
    }, angraMs())
    timers.current.set(id, timer)
    meddela(text, () => {
      const t = timers.current.get(id)
      if (t === undefined) { meddela(angrat); return }
      clearTimeout(t); timers.current.delete(id); ta()
    })
  }

  const s = sok.trim().toLowerCase()
  const synliga = (dok ?? []).filter((d) => !borta.has(d.id) && (!s || `${d.titel} ${typnamn(d.typ)}`.toLowerCase().includes(s)))
  const attSaga = avtal.filter((a) => !borta.has(a.id))

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Dokument och avtal"
        ingress="Det föreningen behöver spara: protokoll, stadgar, försäkring och avtal. Alla i styrelsen och revisorn kan läsa dem." />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!dok && !fel && <Skelett rader={3} />}

      {dok && farSkriva && (
        ny
          ? <NyttDokument foreningId={foreningId} klar={(text) => { setNy(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
          : <div className="mb-10"><Knapp variant="primar" ikon="dokument" onClick={() => setNy(true)}>Lägg till ett dokument</Knapp></div>
      )}

      {dok && attSaga.length > 0 && (
        <section aria-labelledby="avtal-rubrik" className="mb-10">
          <h2 id="avtal-rubrik" className="text-h3">Avtal och när de ska sägas upp</h2>
          <ul className="mt-3 border-t border-line">
            {attSaga.map((a) => {
              const d = a.sagUppSenast ? dagarTill(a.sagUppSenast) : null
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 border-b border-line py-4">
                  <span className="min-w-48 flex-1">
                    <span className="block font-bold">{a.motpart}</span>
                    <span className={`text-help ${d !== null && d <= 30 ? 'font-bold text-err' : 'text-muted'}`}>{uppsagningText(a)}</span>
                  </span>
                  {farSkriva && <Knapp onClick={() => senare(a.id, `Avtalet med ${a.motpart} markeras som uppsagt om ${angraTid()}. Spara bekräftelsen på uppsägningen som ett dokument.`,
                    () => avtalUppsagt(a.id), 'Det är redan sparat som uppsagt.')}>Det är uppsagt</Knapp>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {dok && dok.length > 0 && (
        <section aria-labelledby="dok-rubrik">
          <h2 id="dok-rubrik" className="text-h3">Alla dokument</h2>
          <label className="mt-3 block max-w-md">
            <span className="mb-2 block font-bold">Sök bland dokumenten</span>
            <input type="search" value={sok} onChange={(e) => setSok(e.target.value)} className={inmatning} />
          </label>
          {synliga.length === 0
            ? <p className="mt-4 text-muted">Inget dokument heter så. Pröva ett annat ord.</p>
            : (
              <ul className="mt-4 border-t border-line">
                {synliga.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 border-b border-line py-4">
                    <span className="min-w-48 flex-1">
                      <span className="block font-bold">{d.titel}</span>
                      <span className="text-help text-muted">{typnamn(d.typ)}{d.datum ? `, ${dag(d.datum)} ${d.datum.slice(0, 4)}` : ''}</span>
                    </span>
                    <Knapp onClick={() => oppnaFil(d.filvag, meddela)}>Öppna</Knapp>
                    {farSkriva && <Knapp variant="lank" onClick={() => senare(d.id, `”${d.titel}” tas bort om ${angraTid()}. Filen raderas och går inte att få tillbaka.`,
                      () => taBortDokument(d), 'Dokumentet är redan borttaget.')}>Ta bort</Knapp>}
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}
      {dok && dok.length === 0 && attSaga.length === 0 && (
        <Kort><p className="font-bold">Inga dokument än</p><p className="mt-1 text-muted">{farSkriva ? 'Börja med stadgarna, det senaste protokollet och försäkringsbrevet. Ett foto med telefonen går bra.' : 'Styrelsen lägger in dokumenten här.'}</p></Kort>
      )}
    </div>
  )
}

function NyttDokument({ foreningId, klar }: { foreningId: string; klar: (text: string) => void }) {
  const [fil, setFil] = useState<File | null>(null)
  const [typ, setTyp] = useState('protokoll')
  const [titel, setTitel] = useState('')
  const [datum, setDatum] = useState('')
  const [motpart, setMotpart] = useState('')
  const [slut, setSlut] = useState('')
  const [tid, setTid] = useState('3')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)

  const valjFil = (f: File | null) => {
    setFil(f)
    if (f && !titel) setTitel(f.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').slice(0, 200))
  }
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fil) { setFel('Välj filen eller ta ett foto.'); return }
    if (!titel.trim()) { setFel('Skriv vad dokumentet heter.'); return }
    const arAvtal = typ === 'avtal'
    if (arAvtal && (!motpart.trim() || !slut)) { setFel('Skriv vem avtalet är med och när det löper ut, så att Valv kan påminna om uppsägningen.'); return }
    setFel(''); setSparar(true)
    let vag = ''
    try {
      vag = await laddaUpp(foreningId, 'dokument', fil)
      await sparaDokument(foreningId, {
        filvag: vag, typ, titel, datum: datum || null,
        avtal: arAvtal ? { motpart, slut, uppsagningstid: Math.max(0, Math.min(120, parseInt(tid, 10) || 0)) } : undefined,
      })
      klar(arAvtal
        ? `”${titel.trim()}” är sparat. Avtalet med ${motpart.trim()} syns överst, och på Idag när det är dags att säga upp det.`
        : `”${titel.trim()}” är sparat. Alla i styrelsen och revisorn kan läsa det.`)
    } catch (err) {
      if (vag) await taBortFil(vag)
      setFel(`Dokumentet sparades inte. ${felText(err)}`)
      setSparar(false)
    }
  }

  return (
    <form onSubmit={spara} className="mb-10 space-y-5 rounded-[12px] border border-ink bg-card p-6">
      <h2 className="text-h3">Lägg till ett dokument</h2>
      <Falt etikett="Filen" hjalp="En pdf eller ett foto, högst 20 MB. På telefonen kan du ta ett foto direkt.">
        <input type="file" accept="application/pdf,image/*" onChange={(e) => valjFil(e.target.files?.[0] ?? null)} className="block w-full text-body file:mr-4 file:min-h-12 file:rounded-full file:border file:border-kontroll file:bg-card file:px-5 file:font-bold" />
      </Falt>
      <Falt etikett="Vad är det">
        <select value={typ} onChange={(e) => setTyp(e.target.value)} className={inmatning}>
          {DOKTYPER.map(([id, namn]) => <option key={id} value={id}>{namn}</option>)}
        </select>
      </Falt>
      <Falt etikett="Vad dokumentet heter" hjalp="Till exempel Protokoll styrelsemöte 12 november.">
        <input value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={200} className={inmatning} />
      </Falt>
      <Falt etikett="Datum på dokumentet" hjalp="Frivilligt.">
        <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} />
      </Falt>
      {typ === 'avtal' && (
        <fieldset className="space-y-5 border-t border-line pt-5">
          <legend className="sr-only">Avtalet</legend>
          <Falt etikett="Vem avtalet är med">
            <input value={motpart} onChange={(e) => setMotpart(e.target.value)} maxLength={200} className={inmatning} />
          </Falt>
          <Falt etikett="När avtalet löper ut" hjalp="Står ofta under avtalstid eller giltighet.">
            <input type="date" value={slut} onChange={(e) => setSlut(e.target.value)} className={inmatning} />
          </Falt>
          <Falt etikett="Uppsägningstid i månader" hjalp="Valv räknar ut sista dagen att säga upp och visar den på Idag i god tid.">
            <input inputMode="numeric" value={tid} onChange={(e) => setTid(e.target.value.replace(/\D/g, '').slice(0, 3))} className={inmatning} />
          </Falt>
        </fieldset>
      )}
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar dokumentet' : 'Spara dokumentet'}</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------- beslut */

export function BeslutSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela } = useApp()
  const [beslut, setBeslut] = useState<LiveBeslut[] | null>(null)
  const [ledamoter, setLedamoter] = useState<Ledamot[]>([])
  const [fel, setFel] = useState('')
  const [ny, setNy] = useState(false)
  const [klara, setKlara] = useState<Set<string>>(new Set())
  const timers = useRef(new Map<string, number>())
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let slut = false
    Promise.all([hamtaBeslut(foreningId), hamtaStyrelsen(foreningId)])
      .then(([b, l]) => { if (!slut) { setBeslut(b); setLedamoter(l); setFel('') } })
      .catch((e) => { if (!slut) setFel(felText(e)) })
    return () => { slut = true }
  }, [foreningId, version])

  const namn = (id: string | null) => (id ? ledamoter.find((l) => l.personId === id)?.namn ?? 'en tidigare ledamot' : null)
  const genomfort = (b: LiveBeslut) => {
    setKlara((k) => new Set(k).add(b.id))
    const ta = () => setKlara((k) => { const n = new Set(k); n.delete(b.id); return n })
    const timer = window.setTimeout(async () => {
      timers.current.delete(b.id)
      try { await beslutGenomfort(b.id) } catch (e) { meddela(`Det gick inte att spara. ${felText(e)}`) }
      ta(); setVersion((v) => v + 1)
    }, angraMs())
    timers.current.set(b.id, timer)
    meddela(`Beslutet är genomfört och sparas om ${angraTid()}. Det försvinner ur listan men finns kvar när ni tar ut föreningens uppgifter.`, () => {
      const t = timers.current.get(b.id)
      if (t === undefined) { meddela('Det är redan sparat som genomfört.'); return }
      clearTimeout(t); timers.current.delete(b.id); ta()
    })
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Beslut att följa upp"
        ingress="Det styrelsen har bestämt och som någon ska göra. Det du är ansvarig för syns på Idag två veckor innan det ska följas upp." />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!beslut && !fel && <Skelett rader={3} />}
      {beslut && farSkriva && (
        ny
          ? <NyttBeslut mig={mig} foreningId={foreningId} ledamoter={ledamoter} klar={(text) => { setNy(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
          : <div className="mb-10"><Knapp variant="primar" onClick={() => setNy(true)}>Skriv in ett beslut</Knapp></div>
      )}
      {beslut && beslut.length === 0 && (
        <Kort ton="klar"><p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inga beslut väntar på uppföljning</p></Kort>
      )}
      {beslut && beslut.length > 0 && (
        <ul className="border-t border-line">
          {beslut.map((b) => {
            const d = b.uppfoljning ? dagarTill(b.uppfoljning) : null
            return (
              <li key={b.id} className="border-b border-line py-5">
                <p className="max-w-prose font-bold">{b.text}</p>
                <p className={`mt-1 text-help ${d !== null && d < 0 ? 'font-bold text-err' : 'text-muted'}`}>
                  {namn(b.ansvarigId) ? `${namn(b.ansvarigId)}${b.ansvarigId === mig.personId ? ' (du)' : ''} är ansvarig. ` : 'Ingen är ansvarig. '}{uppfoljText(b)}
                </p>
                <div className="mt-3">
                  {klara.has(b.id) ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Genomfört</Markning>
                    : farSkriva ? <Knapp onClick={() => genomfort(b)}>Det är genomfört</Knapp> : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function NyttBeslut({ mig, foreningId, ledamoter, klar }: { mig: Mig; foreningId: string; ledamoter: Ledamot[]; klar: (text: string) => void }) {
  const [text, setText] = useState('')
  const [ansvarig, setAnsvarig] = useState(mig.personId)
  const [datum, setDatum] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const personer = [...new Map(ledamoter.map((l) => [l.personId, l.namn])).entries()]
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 3) { setFel('Skriv vad styrelsen beslutade.'); return }
    setFel(''); setSparar(true)
    try {
      await sparaBeslut(foreningId, { text, ansvarigId: ansvarig || null, uppfoljning: datum || null })
      const vem = personer.find(([id]) => id === ansvarig)?.[1]
      klar(datum && vem ? `Beslutet är sparat. ${vem === mig.namn ? 'Du' : vem} ser det på Idag två veckor före ${dag(datum)}.` : 'Beslutet är sparat i listan.')
    } catch (err) {
      setFel(`Beslutet sparades inte. ${felText(err)}`)
      setSparar(false)
    }
  }
  return (
    <form onSubmit={spara} className="mb-10 space-y-5 rounded-[12px] border border-ink bg-card p-6">
      <h2 className="text-h3">Skriv in ett beslut</h2>
      <Falt etikett="Vad styrelsen beslutade" hjalp="Som det står i protokollet, till exempel Byta lås till cykelrummet före årsskiftet.">
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} className={inmatning} />
      </Falt>
      <Falt etikett="Vem som ser till att det blir gjort">
        <select value={ansvarig} onChange={(e) => setAnsvarig(e.target.value)} className={inmatning}>
          {personer.map(([id, n]) => <option key={id} value={id}>{n}{id === mig.personId ? ' (du)' : ''}</option>)}
          <option value="">Ingen särskild</option>
        </select>
      </Falt>
      <Falt etikett="När det ska följas upp" hjalp="Frivilligt. Ofta nästa styrelsemöte.">
        <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar beslutet' : 'Spara beslutet'}</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

