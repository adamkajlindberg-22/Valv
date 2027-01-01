import { NYHET_FORSLAG } from './nyhetforslag'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { angraTid, avbrytUppskjutet, Falt, Ikon, inmatning, Knapp, Kort, LANK_SOM_KNAPP, Markning, Sidhuvud, skjutUpp, useApp, useFler, useOsparat, DelaKnapp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import {
  andraNyhet, antalNyhetsmejl, bekraftaNyhetsmejl, filLank, hamtaBoendesidan, hamtaDokument, hamtaFormularNyckel, hamtaMejllage, hamtaNyheter, hamtaPlatskoer, lokalIdag,
  nyhetsmejlStatus, prenumereraNyheter, publiceraNyhet, slutaNyhetsmejl, taBortNyhet, type Boendesida, type Dok, type Mejllage, type Mig, type Nyhet, type Platskoer,
} from './data'
import { SLAG, type Slag as Platsslag } from './platser'
import { boendeLank, POPUP_STOPP_ANSLAG, skrivUtAnslag } from './anslag'
import { boendeFel as lokalFel, Boenderam as Sida, Laddfel } from './Boendeband'
import { datumIhop as datumMedAr, felText } from './text'
import { useVersion } from './nat'

// Från styrelsen: styrelsen skriver nyheter till de boende och väljer vilka dokument de ser.
// De boende läser på en egen sida utan konto. Det går bara åt ett håll: inga kommentarer, och inga grannar syns för varandra.

const RUBRIK_MAX = 120
const TEXT_MAX = 4000

// Säger bara vad som har hänt. Väntar några mejl på sin tur står det hur många som är framme.
const mejlText = (n: Nyhet, m?: Mejllage) => {
  if (!n.mejlade) return 'Inget mejl gick iväg'
  if (!m) return `Mejlad till ${n.mejlade}`
  const alla = m.framme + m.vantar + m.fel
  if (m.vantar > 0) return `Mejlad till ${m.framme} av ${alla}, resten är på väg`
  return m.fel > 0 ? `Mejlad till ${m.framme} av ${alla}. ${m.fel === 1 ? 'En adress' : `${m.fel} adresser`} gick inte` : `Mejlad till ${m.framme || n.mejlade}`
}

export function FranStyrelsen({ foreningId, foreningNamn, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [nyheter, setNyheter] = useState<Nyhet[] | null>(null)
  const [nyckel, setNyckel] = useState<string | null>(null)
  const [antal, setAntal] = useState(0)
  const [dokument, setDokument] = useState<Dok[]>([])
  const [fel, setFel] = useState('')
  const [andrar, setAndrar] = useState('')
  const [borttagna, setBorttagna] = useState<Set<string>>(new Set())
  const timers = useRef(new Map<string, number>())
  const [version, setVersion] = useVersion()
  const [mejllage, setMejllage] = useState<Record<string, Mejllage>>({})

  useEffect(() => {
    let borta = false
    Promise.all([hamtaNyheter(foreningId), hamtaFormularNyckel(foreningId), antalNyhetsmejl(foreningId), hamtaDokument(foreningId)])
      .then(([n, k, a, d]) => { if (!borta) { setNyheter(n); setNyckel(k); setAntal(a); setDokument(d.filter((x) => x.forBoende && !x.borttagen)); setFel('') } })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    hamtaMejllage(foreningId).then((m) => { if (!borta) setMejllage(m) }, () => {})
    return () => { borta = true }
  }, [foreningId, version])

  const kopiera = async () => {
    if (!nyckel) return
    try { await navigator.clipboard.writeText(boendeLank(nyckel)); meddela('Länken är kopierad. Klistra in den i nästa utskick.') }
    catch { meddela('Det gick inte att kopiera. Tryck Visa länken och kopiera den för hand.') }
  }

  const taBort = (n: Nyhet) => {
    setBorttagna((b) => new Set(b).add(n.id))
    const timer = skjutUpp(async () => {
      timers.current.delete(n.id)
      try { await taBortNyhet(n.id) } catch (err) { meddelaFel(`Nyheten kunde inte tas bort. ${felText(err)}`) }
      setBorttagna((b) => { const x = new Set(b); x.delete(n.id); return x })
      setVersion((v) => v + 1)
    })
    timers.current.set(n.id, timer)
    meddela(`Nyheten tas bort om ${angraTid()}. Sedan syns den inte längre för de boende.`, () => {
      const t = timers.current.get(n.id)
      if (t === undefined) { meddela('Nyheten är redan borttagen. Skriv den igen om det blev fel.'); return false }
      avbrytUppskjutet(t); timers.current.delete(n.id)
      setBorttagna((b) => { const x = new Set(b); x.delete(n.id); return x })
    })
  }

  const idag = lokalIdag()
  const synliga = (nyheter ?? []).filter((n) => !borttagna.has(n.id))
  // Sidan för de boende visar de 30 senaste som gäller, så att den går att läsa också efter flera år.
  const aktuella = new Set(synliga.filter((n) => !n.visasTill || n.visasTill >= idag).slice(0, 30).map((n) => n.id))
  const fler = useFler(synliga.length, 10)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Från styrelsen"
        ingress="Nyheter och dokument till de boende. De läser på en egen sida, utan att logga in."
        forklaring={<p className="max-w-prose">Allt här kan läsas av den som har länken till sidan, även den som inte bor i föreningen. Skriv därför aldrig namn på boende eller något som rör en enskild lägenhet. De boende kan inte svara här. Vill de skriva till styrelsen gör de det i formuläret, och det blir ett ärende.</p>} />
      {fel && <Kort ton="varning" className="mb-8"><p className="font-bold">Nyheterna och dokumenten gick inte att hämta</p><p className="mt-1">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}

      {farSkriva && <SkrivNyhet foreningId={foreningId} antal={antal} klar={() => setVersion((v) => v + 1)} />}

      {!(fel && nyheter === null) && <section aria-labelledby="nyheterna">
        <h2 id="nyheterna" className="text-h3">Nyheterna</h2>
        {nyheter === null && !fel ? <p className="mt-3 text-muted" role="status">Hämtar nyheterna</p>
          : synliga.length === 0 ? <p className="mt-3 max-w-prose text-muted">Styrelsen har inte skrivit något till de boende än.{farSkriva ? ' Skriv den första nyheten, till exempel om nästa städdag eller när vattnet stängs av.' : ''}</p>
          : (
            <ul className="mt-4 space-y-4">
              {synliga.slice(0, fler.visas).map((n) => {
                const syns = aktuella.has(n.id)
                return (
                  <li key={n.id} className="kort rounded-card border border-line bg-card p-5" data-test="nyhet">
                    {andrar === n.id ? (
                      <AndraNyhet n={n} klar={() => { setAndrar(''); setVersion((v) => v + 1) }} avbryt={() => setAndrar('')} />
                    ) : (
                      <>
                        <h3 className="font-bold">{n.rubrik}</h3>
                        <p className="mt-1 text-help text-muted">{datumMedAr(n.publicerad)}{n.andrad ? `, ändrad ${datumMedAr(n.andrad)}` : ''}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {syns
                            ? <Markning ton="mässing">{n.visasTill ? `Syns till och med ${datumMedAr(n.visasTill)}` : 'Syns för de boende'}</Markning>
                            : <Markning>{!n.visasTill || n.visasTill >= idag ? 'Syns inte längre, 30 nyare finns' : 'Syns inte längre'}</Markning>}
                          {n.mejlad && <Markning>{mejlText(n, mejllage[n.id])}</Markning>}
                        </div>
                        <p className="mt-3 max-w-prose whitespace-pre-line break-words">{n.text}</p>
                        {farSkriva && (
                          <div className="mt-3 flex flex-wrap gap-x-6">
                            <Knapp variant="lank" onClick={() => setAndrar(n.id)}>Ändra</Knapp>
                            <Knapp variant="lank" onClick={() => taBort(n)}>Ta bort</Knapp>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        {fler.knapp}
      </section>}

      {nyckel && (
        <Kort className="mt-10">
          <h2 className="font-bold">Sidan för de boende</h2>
          <p className="mt-1 max-w-prose text-help text-muted">Där läser de boende nyheterna och dokumenten, och därifrån skriver de till styrelsen. Sätt upp anslaget med QR-koden i trapphuset, eller skicka länken i nästa utskick.</p>
          <details className="mt-2">
            <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Visa länken</summary>
            <p className="break-all text-help">{boendeLank(nyckel)}</p>
          </details>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={boendeLank(nyckel)} target="_blank" rel="noopener" className="knapp inline-flex min-h-[3.25rem] items-center justify-center rounded-knapp border border-kontroll bg-card px-6 font-serif text-[1.1875rem] font-semibold text-ink no-underline">Öppna sidan</a>
            <Knapp onClick={() => skrivUtAnslag(window.open('', '_blank'), foreningNamn, boendeLank(nyckel), foreningId).then((ok) => { if (!ok) meddela(POPUP_STOPP_ANSLAG) })}>Skriv ut anslag med QR-kod</Knapp>
            <DelaKnapp variant="lank" etikett="Dela länken" titel={`Sidan för de boende i ${foreningNamn}`} url={boendeLank(nyckel)} />
            <Knapp variant="lank" onClick={kopiera}>Kopiera länken</Knapp>
          </div>
          <p className="mt-3 text-help text-muted" data-test="nyhetsmejl-antal">{antal === 0
            ? 'Ingen har bett om mejl när styrelsen skriver än. De boende anmäler sig själva på sidan.'
            : `${antal === 1 ? 'En boende' : `${antal} boende`} har bett om mejl när styrelsen skriver. Styrelsen ser inte adresserna.`}</p>
        </Kort>
      )}

      {!(fel && nyheter === null) && <section aria-labelledby="boendedok" className="mt-10">
        <h2 id="boendedok" className="text-h3">Dokument för de boende</h2>
        {dokument.length === 0
          ? <p className="mt-3 max-w-prose text-muted">Inga dokument syns för de boende än. Under Dokument väljer ni vilka som ska synas, till exempel stadgarna, ordningsreglerna och årsredovisningen.</p>
          : (
            <ul className="mt-3 space-y-1" data-test="boendedok">
              {dokument.map((d) => <li key={d.id} className="flex items-start gap-2"><Ikon namn="dokument" className="mt-1 size-5 shrink-0 text-muted" />{d.titel}</li>)}
            </ul>
          )}
        <div className="mt-3"><Knapp variant="lank" onClick={() => ga('dokument')}>Välj dokument under Dokument</Knapp></div>
      </section>}
    </div>
  )
}

function SkrivNyhet({ foreningId, antal, klar }: { foreningId: string; antal: number; klar: () => void }) {
  const { meddela, meddelaFel } = useApp()
  // Ett förslag från Styrelsens år öppnar formuläret ifyllt. Det läses en gång och försvinner sedan.
  const [forslag] = useState<{ rubrik: string; text: string } | null>(() => {
    try { const f = sessionStorage.getItem(NYHET_FORSLAG); return f ? JSON.parse(f) : null } catch { return null }
  })
  useEffect(() => { try { sessionStorage.removeItem(NYHET_FORSLAG) } catch { /* inget att städa */ } }, [])
  // Fanns det redan ett utkast när förslaget kom ligger det kvar, så att ingen text försvinner för att någon ville berätta om året.
  const [undan, setUndan] = useState(() => (forslag ? hamtaUtkast<{ rubrik: string; text: string; visasTill: string }>(`nyhet:${foreningId}`) : null))
  const [forra, setForra] = useState(() => (forslag ? null : hamtaUtkast<{ rubrik: string; text: string; visasTill: string }>(`nyhet:${foreningId}`)))
  const [oppen, setOppen] = useState(!!forslag || !!forra)
  const [rubrik, setRubrik] = useState(forslag?.rubrik.slice(0, RUBRIK_MAX) ?? forra?.rubrik ?? '')
  const [text, setText] = useState(forslag?.text.slice(0, TEXT_MAX) ?? forra?.text ?? '')
  const [visasTill, setVisasTill] = useState(forra?.visasTill ?? '')
  const [mejla, setMejla] = useState(false)
  const skrivet = rubrik.trim() !== '' || text.trim() !== ''
  const slang = useUtkast(`nyhet:${foreningId}`, { rubrik, text, visasTill }, skrivet)
  // Förslaget som Styrsam har skrivit åt en är inget att fråga om förrän man har ändrat i det.
  const orort = !!forslag && !undan && !visasTill && rubrik === forslag.rubrik.slice(0, RUBRIK_MAX) && text === forslag.text.slice(0, TEXT_MAX)
  useOsparat(skrivet && !orort, slang)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    if (rubrik.trim().length < 2) { setFel('Skriv en rubrik.'); return }
    if (!text.trim()) { setFel('Skriv vad de boende behöver veta.'); return }
    if (visasTill && visasTill < lokalIdag()) { setFel('Datumet har redan varit. Välj ett senare datum, eller lämna fältet tomt.'); return }
    const d = { rubrik, text, visasTill: visasTill || null, mejla: mejla && antal > 0 }
    setFel(''); setSparar(true)
    // Ett mejl går inte att ta tillbaka. Då går det att ångra innan det skickas. Utan mejl publiceras nyheten direkt, och kan ändras eller tas bort.
    if (!d.mejla) { await publicera(d); return }
    let vantar: number | null = skjutUpp(() => { vantar = null; return publicera(d) })
    meddela(`Nyheten publiceras och mejlas till ${antal === 1 ? 'en boende' : `${antal} boende`} om ${angraTid()}.`, () => {
      if (vantar === null) { meddela('Nyheten är redan skickad.'); return false }
      avbrytUppskjutet(vantar); vantar = null; setSparar(false)
    })
  }
  const publicera = async (d: { rubrik: string; text: string; visasTill: string | null; mejla: boolean }) => {
    try {
      const r = await publiceraNyhet(foreningId, d)
      slang()
      setRubrik(''); setText(''); setVisasTill(''); setMejla(false); setOppen(false); setForra(null)
      meddela(!d.mejla ? 'Nyheten syns nu på sidan för de boende.'
        : r.mejlade > 0 ? `Nyheten syns nu på sidan för de boende. ${r.mejlade === 1 ? 'Ett mejl är på väg.' : (r.dagar ?? 1) > 1 ? `${r.mejlade} mejl skickas under ${r.dagar} dagar, eftersom Styrsam har en gräns för hur många mejl som går iväg varje dag. Är det bråttom sätter ni också upp ett anslag.` : `${r.mejlade} mejl är på väg.`}`
        : 'Nyheten syns nu på sidan för de boende. Inget mejl gick iväg, eftersom e-posten från Styrsam inte är inställd än.')
      klar()
    } catch (x) { const varfor = `Nyheten publicerades inte. ${felText(x)} Det du skrev finns kvar.`; setFel(varfor); if (d.mejla) meddelaFel(varfor) }
    setSparar(false)
  }
  const tom = () => { setRubrik(''); setText(''); setVisasTill(''); setMejla(false); setFel(''); setForra(null) }
  const avbryt = () => {
    const v = { rubrik, text, visasTill, mejla }
    tom(); setOppen(false)
    if (v.rubrik.trim() || v.text.trim()) meddela('Texten är borttagen.', () => { setRubrik(v.rubrik); setText(v.text); setVisasTill(v.visasTill); setMejla(v.mejla); setOppen(true) })
  }
  if (!oppen) return <div className="mb-10"><Knapp variant="primar" onClick={() => setOppen(true)}>Skriv en nyhet</Knapp></div>
  return (
    <Kort className="mb-10">
      <form onSubmit={skicka} noValidate data-test="skriv-nyhet">
        <fieldset disabled={sparar} className="max-w-xl space-y-5">
        <h2 className="text-h3">Skriv en nyhet</h2>
        {forra && <UtkastRad borjaOm={() => { slang(); setRubrik(''); setText(''); setVisasTill(''); setForra(null) }} />}
        {forslag && text === forslag.text && <p className="text-muted">Ett förslag från Styrsam. Läs igenom och ändra så att det låter som ni.</p>}
        {undan && (undan.rubrik.trim() || undan.text.trim()) && <p>Du höll redan på med en annan nyhet{undan.rubrik.trim() ? `, ${undan.rubrik.trim()}` : ''}. <Knapp variant="lank" onClick={() => { setRubrik(undan.rubrik); setText(undan.text); setVisasTill(undan.visasTill); setUndan(null) }}>Hämta tillbaka den</Knapp></p>}
        <Falt etikett="Rubrik">
          <input className={inmatning} required minLength={2} value={rubrik} maxLength={RUBRIK_MAX} onChange={(e) => setRubrik(e.target.value)} />
        </Falt>
        <Falt etikett="Text" hjalp="Skriv aldrig namn på boende eller något som rör en enskild lägenhet. Alla med länken kan läsa.">
          <textarea rows={6} className={inmatning} required maxLength={TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
        </Falt>
        <Falt etikett="Visas till och med (frivilligt)" hjalp="Efter det datumet syns nyheten inte längre för de boende. Lämna tomt så syns den tills ni tar bort den.">
          <input type="date" className={inmatning} value={visasTill} min={lokalIdag()} onChange={(e) => setVisasTill(e.target.value)} />
        </Falt>
        {antal > 0 ? (
          <label className="flex min-h-12 items-start gap-3">
            <input type="checkbox" checked={mejla} onChange={(e) => setMejla(e.target.checked)} className="mt-1 size-6 shrink-0 accent-[var(--c-ink)]" />
            <span><span className="font-bold">Mejla nyheten till {antal === 1 ? 'den boende' : `de ${antal} boende`} som vill ha mejl</span>
              <span className="block text-muted">Mejlet innehåller rubriken, texten och en länk till sidan. Högst tre mejl om dagen.</span></span>
          </label>
        ) : <p className="text-help text-muted">Ingen har bett om mejl än, så nyheten syns bara på sidan.</p>}
        {fel && <p className="flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Publiceras' : mejla && antal > 0 ? 'Publicera och mejla' : 'Publicera'}</Knapp>
          {!sparar && <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>}
        </div>
        </fieldset>
      </form>
    </Kort>
  )
}

function AndraNyhet({ n, klar, avbryt }: { n: Nyhet; klar: () => void; avbryt: () => void }) {
  const { meddela } = useApp()
  const [rubrik, setRubrik] = useState(n.rubrik)
  const [text, setText] = useState(n.text)
  const [visasTill, setVisasTill] = useState(n.visasTill ?? '')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  useOsparat(rubrik !== n.rubrik || text !== n.text || visasTill !== (n.visasTill ?? ''))
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (rubrik.trim().length < 2 || !text.trim()) { setFel('Rubriken och texten får inte vara tomma.'); return }
    const gammal = !!visasTill && visasTill < lokalIdag()
    if (gammal && visasTill !== (n.visasTill ?? '')) { setFel('Datumet har redan varit. Välj i dag eller senare, eller ta bort nyheten om den inte ska synas.'); return }
    setSparar(true)
    try { await andraNyhet(n.id, { rubrik, text, visasTill: visasTill || null }); meddela(gammal ? 'Ändringen är sparad. Nyheten syns inte för de boende, eftersom datumet har passerat.' : 'Ändringen syns nu för de boende. Den som redan har fått nyheten med mejl får inget nytt mejl.'); klar() }
    catch (x) { setFel(felText(x)); setSparar(false) }
  }
  return (
    <form onSubmit={spara} noValidate className="max-w-xl space-y-4">
      <Falt etikett="Rubrik"><input className={inmatning} required minLength={2} value={rubrik} maxLength={RUBRIK_MAX} onChange={(e) => setRubrik(e.target.value)} /></Falt>
      <Falt etikett="Text"><textarea rows={6} className={inmatning} required maxLength={TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} /></Falt>
      <Falt etikett="Visas till och med (frivilligt)"><input type="date" className={inmatning} value={visasTill} onChange={(e) => setVisasTill(e.target.value)} /></Falt>
      {fel && <p className="font-bold text-err" role="alert">{fel}</p>}
      <div className="flex flex-wrap gap-3"><Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara ändringen'}</Knapp><Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp></div>
    </form>
  )
}

/* ---------------------------------------------------------------- de boendes sida, utan inloggning */

// I Prova utan konto leder knappen till formuläret i visningen i stället för till en ny adress.
export function Boendesidan({ nyckel, skriv, tillKon }: { nyckel: string; skriv?: (vill?: string) => void; tillKon?: (slag: Platsslag) => void }) {
  const [s, setS] = useState<Boendesida | null>(null)
  const [koer, setKoer] = useState<Platskoer['koer']>([])
  const [fel, setFel] = useState('')
  const [filFel, setFilFel] = useState('')
  const hamta = useCallback(() => hamtaBoendesidan(nyckel).then((x) => { setS(x); setFel('') }, (e) => setFel(lokalFel(e))), [nyckel])
  useEffect(() => { hamta() }, [hamta])
  // Köerna är ett tillägg på sidan. Går de inte att hämta visas resten ändå.
  useEffect(() => { hamtaPlatskoer(nyckel).then((x) => setKoer(x.koer), () => setKoer([])) }, [nyckel])
  useEffect(() => { if (s) document.title = `Från styrelsen · ${s.forening}` }, [s])

  if (fel && !s) {
    return (
      <Laddfel fel={fel} titel="Sidan hittades inte" igen={hamta}>
        Kontrollera att hela länken kom med. Den finns också som QR-kod på anslaget i trapphuset. Styrelsen kan ha bytt länken, och då sätter de upp ett nytt anslag.
      </Laddfel>
    )
  }
  if (!s) return <Sida forening=""><p className="text-muted" role="status">Hämtar sidan</p></Sida>

  const jourTel = s.jour?.replace(/[^\d+]/g, '')
  const oppna = async (vag: string) => {
    const flik = window.open('', '_blank')
    setFilFel('')
    try { const url = await filLank(vag); if (flik) flik.location.href = url; else location.href = url }
    catch { flik?.close(); setFilFel('Dokumentet gick inte att öppna. Styrelsen kan ha slutat visa det. Finns det kvar i listan kan du försöka igen.'); void hamta() }
  }

  return (
    <Sida forening={s.forening} titel="Från styrelsen">
      <p className="mt-3">Här skriver styrelsen till alla som bor i {s.samfallighet ? 'samfälligheten' : 'föreningen'}. Har du en felanmälan eller en fråga skriver du till styrelsen, så blir det ett ärende som du kan följa.</p>
      <div className="mt-6">{skriv
        ? <Knapp variant="primar" onClick={() => skriv()}>Skriv till styrelsen</Knapp>
        : <a href={`?formular=${nyckel}`} className={LANK_SOM_KNAPP}>Skriv till styrelsen</a>}</div>
      {!s.samfallighet && (
        <div className="mt-5" data-test="boende-ansok">
          <p className="font-bold">Det här behöver du ansöka om</p>
          <ul className="mt-1 flex flex-wrap gap-x-6">{([['andrahand', 'Hyra ut i andra hand'], ['ombyggnad', 'Bygga om i lägenheten']] as const).map(([k, namn]) => (
            <li key={k}>{skriv ? <Knapp variant="lank" onClick={() => skriv(k)}>{namn}</Knapp>
              : <a href={`?formular=${nyckel}&vill=${k}`} className="inline-flex min-h-12 items-center font-bold underline decoration-brass decoration-1 underline-offset-[5px] hover:decoration-2">{namn}</a>}</li>
          ))}</ul>
        </div>
      )}
      {koer.length > 0 && (
        <div className="mt-5" data-test="boende-ko">
          <p className="font-bold">Ställ dig i kö</p>
          <ul className="mt-1 flex flex-wrap gap-x-6">{koer.map((k) => (
            <li key={k.slag}>{tillKon ? <Knapp variant="lank" onClick={() => tillKon(k.slag)}>{SLAG[k.slag].namn}</Knapp>
              : <a href={`?ko=${nyckel}&slag=${k.slag}`} className="inline-flex min-h-12 items-center font-bold underline decoration-brass decoration-1 underline-offset-[5px] hover:decoration-2">{SLAG[k.slag].namn}</a>}</li>
          ))}</ul>
        </div>
      )}
      <p className="mt-4 text-help">Är något akut, som en vattenläcka, ring jouren dygnet runt{s.jour
        ? <>:<br /><a href={`tel:${jourTel}`} className="inline-flex min-h-12 items-center font-bold text-ink underline underline-offset-4">{s.jour}</a></>
        : s.samfallighet ? '. Numret finns hos styrelsen.' : '. Numret sitter på anslagstavlan.'}</p>

      {s.handelse.length > 0 && (
        <section aria-labelledby="handelse" className="mt-12" data-test="boende-handelse">
          <h2 id="handelse" className="text-h3">Om något händer</h2>
          <a href="tel:112" className="mt-1 inline-flex min-h-12 items-center font-bold text-err underline underline-offset-4">Är någon i fara, ring 112</a>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {s.handelse.map((h) => (
              <li key={h.id} className="py-3">
                <span className="font-bold">{h.rubrik}</span>
                {h.telefon && <a href={`tel:${h.telefon.replace(/[^\d+]/g, '')}`} className="flex min-h-12 w-fit items-center font-bold underline underline-offset-4">{h.telefon}</a>}
                {h.text && <span className="block whitespace-pre-line">{h.text}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="nyheter" className="mt-12">
        <h2 id="nyheter" className="text-h3">Nyheter</h2>
        {s.nyheter.length === 0
          ? <p className="mt-3 text-muted">Styrelsen har inte skrivit något här än.</p>
          : (
            <ol className="mt-4 space-y-4">
              {s.nyheter.map((n) => (
                <li key={n.id} className="rounded-card border border-line bg-card p-5" data-test="boende-nyhet">
                  <h3 className="font-bold">{n.rubrik}</h3>
                  <p className="mt-1 text-help text-muted">{datumMedAr(n.publicerad)}{n.andrad ? `, ändrad ${datumMedAr(n.andrad)}` : ''}</p>
                  <p className="mt-3 whitespace-pre-line break-words">{n.text}</p>
                </li>
              ))}
            </ol>
          )}
      </section>

      {s.dokument.length > 0 && (
        <section aria-labelledby="dok" className="mt-12">
          <h2 id="dok" className="text-h3">Dokument</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {s.dokument.map((d) => (
              <li key={d.id} className="flex min-h-14 items-center justify-between gap-4 py-2">
                <span>{d.titel}{d.datum && <span className="block text-help text-muted">{datumMedAr(d.datum)}</span>}</span>
                <button type="button" onClick={() => oppna(d.filvag)} className="min-h-12 shrink-0 font-bold underline underline-offset-4">Öppna<span className="sr-only"> {d.titel}</span></button>
              </li>
            ))}
          </ul>
          {filFel && <p className="mt-3 font-bold text-err" role="alert">{filFel}</p>}
        </section>
      )}

      <Prenumerera nyckel={nyckel} />

      <div className="mt-10 border-t border-line pt-6 text-help text-muted">
        <p>Sidan kan läsas av alla som har länken. Här står inga namn på boende, och ingen kan se vem som har läst. Styrelsen och Styrsam ber aldrig om koder, lösenord eller betalningar.</p>
      </div>
    </Sida>
  )
}

function Prenumerera({ nyckel }: { nyckel: string }) {
  const [epost, setEpost] = useState('')
  const [fel, setFel] = useState('')
  const [klart, setKlart] = useState('')
  const [skickar, setSkickar] = useState(false)
  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost.trim())) { setFel('Skriv en hel e-postadress, till exempel namn@exempel.se.'); return }
    setFel(''); setSkickar(true)
    try { await prenumereraNyheter(nyckel, epost); setKlart(epost.trim()); setEpost('') }
    catch (x) { setFel(lokalFel(x)) }
    setSkickar(false)
  }
  return (
    <section aria-labelledby="mejl" className="mt-12 rounded-card border border-line bg-card p-5">
      <h2 id="mejl" className="font-bold">Mejl när styrelsen skriver</h2>
      {klart ? (
        <p className="mt-2" role="status">Om {klart} inte redan är anmäld skickar vi ett mejl med en länk dit. Öppna länken för att börja få nyheter. Inget mejl efter några minuter? Titta bland skräpposten.</p>
      ) : (
        <>
          <p className="mt-1">Lämna din e-post så skickar vi ett mejl med en länk. När du har öppnat länken får du ett mejl när styrelsen skriver en nyhet. Du kan sluta när du vill.</p>
          <form onSubmit={skicka} noValidate className="mt-4">
            <label htmlFor="nyhet-epost" className="mb-2 block font-bold">E-post</label>
            <input id="nyhet-epost" type="email" autoComplete="email" required value={epost} onChange={(e) => setEpost(e.target.value)} maxLength={200}
              aria-invalid={!!fel || undefined} aria-describedby={fel ? 'nyhet-epost-fel' : undefined} className={inmatning} />
            {fel && <p id="nyhet-epost-fel" className="mt-2 font-bold text-err">{fel}</p>}
            <div className="mt-3"><Knapp type="submit" disabled={skickar}>{skickar ? 'Skickar' : 'Skicka länken'}</Knapp></div>
          </form>
          <p className="mt-3 text-help text-muted">Adressen används bara till nyheterna från styrelsen. Styrelsen ser inte vilka som är anmälda.</p>
        </>
      )}
    </section>
  )
}

// Länken i mejlet. Den bekräftar adressen eller slutar skicka, och leder tillbaka till sidan.
export function Nyhetsmejl({ nyckel }: { nyckel: string }) {
  const [s, setS] = useState<{ forening: string; epost: string; bekraftad: boolean; sida: string | null } | null>(null)
  const [fel, setFel] = useState('')
  const [slutat, setSlutat] = useState(false)
  const [status, setStatus] = useState('')
  const hamta = useCallback(() => { setFel(''); nyhetsmejlStatus(nyckel).then(setS, (e) => setFel(lokalFel(e))) }, [nyckel])
  useEffect(() => { hamta() }, [hamta])
  useEffect(() => { document.title = 'Mejl från styrelsen' }, [])

  if (fel && !s) {
    return (
      <Laddfel fel={fel} titel="Länken fungerar inte" igen={hamta}>
        Vill du ha mejl kan du anmäla dig igen på sidan Från styrelsen. Länken finns som QR-kod på anslaget i trapphuset.
      </Laddfel>
    )
  }
  if (!s) return <Sida forening=""><p className="text-muted" role="status">Hämtar</p></Sida>

  const bekrafta = async () => {
    try { await bekraftaNyhetsmejl(nyckel); setS({ ...s, bekraftad: true }); setStatus(`Klart. Du får ett mejl till ${s.epost} när styrelsen skriver en nyhet.`) }
    catch (x) { setFel(lokalFel(x)) }
  }
  const sluta = async () => {
    try { await slutaNyhetsmejl(nyckel); setSlutat(true) }
    catch (x) { setFel(lokalFel(x)) }
  }
  const tillSidan = s.sida && <p className="mt-6"><a href={`?boende=${s.sida}`} className="font-bold underline underline-offset-4">Till sidan Från styrelsen</a></p>

  if (slutat) {
    return (
      <Sida forening={s.forening} titel="Du får inga fler mejl">
        <p className="mt-4">Adressen {s.epost} är borttagen. Nyheterna finns kvar på sidan, och du kan anmäla dig igen där när du vill.</p>
        {tillSidan}
      </Sida>
    )
  }
  return (
    <Sida forening={s.forening} titel="Mejl från styrelsen">
      {s.bekraftad ? (
        <>
          <p className="mt-4" role="status">{status || `Du får ett mejl till ${s.epost} när styrelsen skriver en nyhet.`}</p>
          <div className="mt-6"><Knapp onClick={sluta}>Sluta mejla mig</Knapp></div>
        </>
      ) : (
        <>
          <p className="mt-4">Vill du få ett mejl till {s.epost} när styrelsen i {s.forening} skriver en nyhet?</p>
          <div className="mt-6 flex flex-wrap gap-3"><Knapp variant="primar" onClick={bekrafta}>Ja, mejla mig</Knapp><Knapp variant="lank" onClick={sluta}>Nej, ta bort adressen</Knapp></div>
        </>
      )}
      {fel && <p className="mt-4 font-bold text-err" role="alert">{fel}</p>}
      {tillSidan}
    </Sida>
  )
}
