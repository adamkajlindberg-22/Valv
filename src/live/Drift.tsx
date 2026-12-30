import { useCallback, useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Lankkort, Markning, Sidhuvud, Skelett, useApp, LANK_SOM_KNAPP } from '../ui'
import { harKontakt } from './Kontakt'
import { utskriftPa } from './data'
import {
  avslaRegistrering, godkannRegistrering, hamtaAbonnemangslista, hamtaDriftlage, hamtaFelrapporter, hamtaRegistreringar, hamtaSynpunkter, nyaKontonStangda, nyForstaLank,
  type Driftlage, type Felrapport, type Godkand, type Registrering, type Synpunkt,
} from './drift'
import { DriftAbonnemang } from './DriftAbonnemang'
import { FelRad } from './FelRad'
import { ROLLNAMN } from './BjudIn'
import { dag, dagOchTid, datumMedAr, felText } from './text'

// Sidan för den som driver Styrsam. Den syns bara för administratörer, och databasen släpper bara fram dem.
// Här finns inget om föreningarnas fakturor, dokument eller ärenden.

type Status = true | false | null
type Kontroll = { id: string; titel: string; status: Status; text: string; gor?: string }

const DYGN = 24 * 3600 * 1000
const rollnamn = (r: string) => ROLLNAMN[r] ?? (r === 'forvaltare' ? 'Förvaltare' : 'Annat')
const datumTid = dagOchTid

function kontroller(l: Driftlage, stangda: boolean | null, utskrift: boolean | null): Kontroll[] {
  const ut: Kontroll[] = []
  const andra = l.andra_inloggade
  ut.push({
    id: 'epost', titel: 'Inloggningskoder till styrelserna',
    status: andra === undefined ? null : andra > 0,
    text: andra === undefined ? 'Styrsam kunde inte se om andra har loggat in.'
      : andra > 0 ? `${andra} ${andra === 1 ? 'person' : 'personer'} utöver dig har loggat in, så koderna når fram.`
      : 'Ingen utöver dig har loggat in ännu. Supabases inbyggda e-post skickar bara till dig, så de du bjuder in får ingen kod.',
    gor: 'Koppla Brevo som e-post i Supabase, under Authentication och SMTP Settings. Stegen står i docs/drift/doman-och-epost.md.',
  })
  ut.push({
    id: 'brevo', titel: 'Påminnelser och mejl från Styrsam',
    status: l.brevo_nyckel && !!l.avsandare,
    text: l.brevo_nyckel && l.avsandare ? `Mejlen skickas från ${l.avsandare}.`
      : !l.brevo_nyckel ? 'Nyckeln till Brevo saknas. Inga påminnelser, veckomejl, mejl om spärrade fakturor eller nyheter till de boende skickas.'
      : 'Avsändaren saknas, så inga mejl skickas.',
    gor: 'Lägg Brevos API-nyckel i Supabase Vault med namnet brevo_api_key, enligt del 4 i docs/drift/doman-och-epost.md.',
  })
  if (l.mejl_fel !== undefined && l.brevo_nyckel) {
    const vantar = l.mejl_vantar ?? 0, mejl = (n: number) => (n === 1 ? 'Ett mejl' : `${n} mejl`)
    const kvot = l.mejl_tak !== undefined ? ` ${l.mejl_dygn ?? 0} av ${l.mejl_tak} möjliga mejl är skickade det senaste dygnet, utöver inloggningskoderna.` : ''
    ut.push({
      id: 'mejlfel', titel: 'Mejlkön',
      status: l.mejl_fel === 0 && !l.mejl_stopp,
      text: l.mejl_stopp ? `Kön står stilla och försöker igen inom en halvtimme. ${mejl(vantar)} väntar. Brevo svarade: ${l.mejl_stopp}`
        : `${l.mejl_fel > 0 ? `${mejl(l.mejl_fel)} gick inte att skicka den senaste veckan. Senaste felet: ${l.mejl_senaste_fel ?? 'okänt'}. ` : ''}${vantar > 0 ? `${mejl(vantar)} väntar på sin tur.` : 'Inga mejl väntar.'}${kvot}`,
      gor: l.mejl_stopp ? 'Kod 401 är oftast fel nyckel eller en spärrad IP-adress hos Brevo. Kod 402 betyder att mejlen är slut för dagen. Se del 5 i docs/drift/doman-och-epost.md.'
        : 'Kod 400 är oftast en felskriven adress eller en avsändare som inte är godkänd hos Brevo. Se del 5 i docs/drift/doman-och-epost.md.',
    })
  }
  const lyckad = l.kopia_lyckad ? new Date(l.kopia_lyckad).getTime() : 0
  ut.push({
    id: 'kopia', titel: 'Nattlig säkerhetskopia',
    status: !!lyckad && Date.now() - lyckad < 1.5 * DYGN,
    text: !lyckad ? 'Ingen kopia har lyckats än. Dokument och fakturabilder finns bara hos Supabase.'
      : Date.now() - lyckad < 1.5 * DYGN ? `Senaste kopian lyckades ${datumTid(l.kopia_lyckad!)}.`
      : `Senaste kopian som lyckades var ${datumTid(l.kopia_lyckad!)}.${l.kopia_misslyckad ? ` Den ${datumTid(l.kopia_misslyckad)} misslyckades den.` : ''}`,
    gor: 'Skapa lagringen hos Hetzner och lägg in nycklarna i GitHub, enligt docs/drift/sakerhetskopia.md.',
  })
  ut.push({
    id: 'konton', titel: 'Nya konton stängda',
    status: stangda,
    text: stangda === null ? 'Styrsam kunde inte fråga Supabase.' : stangda ? 'Konton skapas bara genom en inbjudan.'
      : 'Vem som helst kan skapa ett tomt konto direkt mot Supabase. Det ser ingenting, men det ska inte gå.',
    gor: 'Slå av Allow new users to sign up i Supabase, under Authentication och Sign In / Providers.',
  })
  ut.push({
    id: 'kontakt', titel: 'Kontaktuppgifter i appen och på hemsidan',
    status: harKontakt(),
    text: harKontakt() ? 'Telefon eller e-post syns under Ring oss.' : 'Ingen telefon och ingen e-post syns, varken i appen eller på hemsidan.',
    gor: 'Lägg in KONTAKT_TELEFON, KONTAKT_EPOST och KONTAKT_TIDER som variabler i GitHub. De syns efter nästa publicering.',
  })
  ut.push({
    id: 'utskrift', titel: 'Utskrift av inspelade möten',
    status: utskrift,
    text: utskrift === null ? 'Styrsam kunde inte fråga tjänsten.' : utskrift ? 'Nyckeln till Berget AI finns, så inspelningar skrivs ut och får ett förslag till protokoll.'
      : 'Nyckeln till Berget AI saknas. Möten kan spelas in, men ingen utskrift och inget förslag till protokoll blir gjorda.',
    gor: 'Lägg nyckeln från Berget AI under Edge Functions och Secrets i Supabase, med namnet BERGET_API_KEY.',
  })
  if (l.jobb) {
    const fel = l.jobb.filter((j) => j.lyckades === false || j.fel_7d > 0), nya = l.jobb.filter((j) => j.lyckades === null).length
    ut.push({
      id: 'jobb', titel: 'Det som körs varje natt och vecka',
      status: l.jobb.length > 0 && fel.length === 0,
      text: l.jobb.length === 0 ? 'Inga schemalagda jobb finns. Då skickas inga påminnelser och inget gallras.'
        : fel.length === 0 ? nya === l.jobb.length ? `Inget av de ${nya} jobben har körts än.` : `${l.jobb.length - nya} jobb har gått igenom den senaste veckan.${nya ? ` ${nya === 1 ? 'Ett är nytt och har' : `${nya} är nya och har`} inte körts än.` : ''}`
        : `${fel.length === 1 ? 'Ett jobb har' : `${fel.length} jobb har`} misslyckats den senaste veckan: ${fel.map((j) => j.namn.replace(/^styrsam-/, '')).join(', ')}.`,
      gor: 'Se Integrations och Cron i Supabase, och felet i körningens logg.',
    })
  }
  return ut
}

function StatusIkon({ status }: { status: Status }) {
  if (status === true) return <Ikon namn="klar" className="mt-0.5 size-6 shrink-0 text-ok" />
  if (status === false) return <Ikon namn="varning" className="mt-0.5 size-6 shrink-0 text-err" />
  return <Ikon namn="klocka" className="mt-0.5 size-6 shrink-0 text-muted" />
}

export function DriftSida() {
  const { ga } = useApp()
  const [lage, setLage] = useState<Driftlage | null>(null)
  const [stangda, setStangda] = useState<boolean | null>(null)
  const [utskrift, setUtskrift] = useState<boolean | null>(null)
  const [regs, setRegs] = useState<Registrering[] | null>(null)
  const [felen, setFelen] = useState<Felrapport[] | null>(null)
  const [synp, setSynp] = useState<Synpunkt[] | null>(null)
  // Det som inte gick att hämta ska aldrig se ut som att allt är bra.
  const [saknas, setSaknas] = useState<Set<string>>(new Set())
  const [fel, setFel] = useState('')
  const [laser, setLaser] = useState(true)

  const lasIn = useCallback(async () => {
    setLaser(true); setFel('')
    const [l, s, u, r, f, p] = await Promise.allSettled([
      hamtaDriftlage(), nyaKontonStangda(), utskriftPa().then((pa) => pa, () => null), hamtaRegistreringar(), hamtaFelrapporter(7), hamtaSynpunkter(60),
    ])
    if (l.status === 'fulfilled') setLage(l.value); else setFel(felText(l.reason))
    setStangda(s.status === 'fulfilled' ? s.value : null)
    setUtskrift(u.status === 'fulfilled' ? u.value : null)
    setRegs(r.status === 'fulfilled' ? r.value : [])
    setFelen(f.status === 'fulfilled' ? f.value : [])
    setSynp(p.status === 'fulfilled' ? p.value : [])
    setSaknas(new Set([r.status !== 'fulfilled' && 'regs', f.status !== 'fulfilled' && 'fel', p.status !== 'fulfilled' && 'synp'].filter((x): x is string => !!x)))
    setLaser(false)
  }, [])
  useEffect(() => { void lasIn() }, [lasIn])

  const lista = lage ? kontroller(lage, stangda, utskrift) : []
  const klara = lista.filter((k) => k.status === true).length
  const nya = (regs ?? []).filter((r) => !r.hanterad)
  // Upplagda föreningar där ingen har tackat ja än. Länken kan ha gått ut eller gått till fel adress.
  const utanJa = (regs ?? []).filter((r) => r.hanterad && !r.avslagen && r.forening_id && !r.tackat_ja)
  const hanterade = (regs ?? []).filter((r) => r.hanterad && !utanJa.includes(r))
  const kundeInte = <Kort ton="varning"><p className="font-bold">Listan kunde inte hämtas</p><p className="mt-1">Försök igen med Läs in igen.</p></Kort>

  return (
    <div data-test="drift">
      <Sidhuvud tillbaka={() => ga('meny')} titel="Styrsams drift"
        ingress="Det här ser bara du som driver Styrsam: vad som är på plats, nya registreringar, abonnemangen, fel i appen och synpunkter. Föreningarnas fakturor, dokument och ärenden syns inte här." />
      <FelRad text={fel} />
      {laser && !lage ? <Skelett rader={4} /> : lage && (
        <>
          <section aria-labelledby="drift-lage" className="mb-10">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="drift-lage" className="font-serif text-h3">Det här behöver vara på plats</h2>
              <span data-test="drift-summa" className="text-muted">{klara} av {lista.length} är på plats</span>
            </div>
            <ul className="ark" data-test="drift-kontroller">
              {lista.map((k) => (
                <li key={k.id} data-test={`drift-${k.id}`} data-status={k.status === null ? 'okant' : k.status ? 'klar' : 'saknas'} className="flex items-start gap-3">
                  <StatusIkon status={k.status} />
                  <div className="min-w-0">
                    <p className="font-bold">{k.titel}</p>
                    <p className="max-w-prose">{k.text}</p>
                    {k.status !== true && k.gor && <p className="mt-1 max-w-prose text-help text-muted">{k.gor}</p>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-help text-muted">{lage.foreningar} {lage.foreningar === 1 ? 'förening' : 'föreningar'} och {lage.konton} {lage.konton === 1 ? 'konto' : 'konton'} i Styrsam.</p>
            <div className="mt-2"><Knapp variant="lank" onClick={() => void lasIn()} disabled={laser}>{laser ? 'Läser in …' : 'Läs in igen'}</Knapp></div>
          </section>

          <section aria-labelledby="drift-reg" className="mb-10" data-test="drift-registreringar">
            <h2 id="drift-reg" className="mb-1 font-serif text-h3">Nya registreringar</h2>
            <p className="mb-4 max-w-prose text-muted">Hemsidan lovar ett mejl inom två arbetsdagar. Kontrollera hos Bolagsverket att personen sitter i styrelsen, och om det är en firmatecknare, innan du godkänner.</p>
            {saknas.has('regs') ? kundeInte : nya.length === 0 ? <Kort><p>Inga nya registreringar väntar.</p></Kort>
              : <div className="space-y-4">{nya.map((r) => <RegistreringKort key={r.id} r={r} klar={() => void lasIn()} />)}</div>}
            {utanJa.length > 0 && (
              <div className="mt-8" data-test="drift-utan-ja">
                <h3 className="font-serif text-h4 font-semibold">Upplagda, men ingen har tackat ja</h3>
                <ul className="ark mt-3">{utanJa.map((r) => <li key={r.id}><UtanJa r={r} /></li>)}</ul>
              </div>
            )}
            {hanterade.length > 0 && (
              <details className="mt-4">
                <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-1 underline-offset-4">Hanterade de senaste 30 dagarna ({hanterade.length})</summary>
                <ul className="ark mt-2">
                  {hanterade.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span><span className="font-bold">{r.forening}</span> <span className="text-muted">{r.orgnr}</span></span>
                      <span className="text-help text-muted">{r.avslagen ? 'Avslagen' : 'Godkänd'} {dag(r.hanterad!)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <DriftAbonnemang />

          <section aria-labelledby="drift-fel" className="mb-10" data-test="drift-fel">
            <h2 id="drift-fel" className="mb-1 font-serif text-h3">Fel i appen</h2>
            <p className="mb-4 max-w-prose text-muted">Fel som uppstått hos någon de senaste sju dagarna, samlade per sort. E-post, id, nycklar och långa siffror är borttagna innan felet sparades.</p>
            {saknas.has('fel') ? kundeInte : (felen ?? []).length === 0 ? <Kort><p>Inga fel de senaste sju dagarna.</p></Kort> : (
              <ul className="ark">
                {felen!.map((f, i) => (
                  <li key={i}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="min-w-0 break-words font-bold">{f.text}</p>
                      <Markning ton={f.antal > 5 ? 'varning' : 'neutral'}>{f.antal} {f.antal === 1 ? 'gång' : 'gånger'}</Markning>
                    </div>
                    <p className="mt-1 text-help text-muted">
                      Senast {datumTid(f.senast)}{f.sida ? `, på sidan ${f.sida}` : ''}{f.inloggade < f.antal ? `, ${f.antal - f.inloggade} utan inloggning` : ''}{f.version ? `, version ${f.version}` : ''}
                    </p>
                    {f.plats && <p className="mt-1 break-all font-mono text-help text-muted">{f.plats}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="drift-synp" className="mb-10" data-test="drift-synpunkter">
            <h2 id="drift-synp" className="mb-1 font-serif text-h3">Synpunkter</h2>
            <p className="mb-4 max-w-prose text-muted">Det som skrivits under Tyck till de senaste 60 dagarna. E-postadressen syns bara när personen bett om svar.</p>
            {saknas.has('synp') ? kundeInte : (synp ?? []).length === 0 ? <Kort><p>Inga synpunkter de senaste 60 dagarna.</p></Kort> : (
              <ul className="ark">
                {synp!.map((s) => (
                  <li key={s.id}>
                    <p className="text-help text-muted">{dag(s.skapad)}, {s.forening}{s.roll ? `, ${rollnamn(s.roll).toLowerCase()}` : ''}{s.sida ? `, om ${s.sida}` : ''}</p>
                    <p className="mt-1 max-w-prose whitespace-pre-line">{s.text}</p>
                    {s.vill_ha_svar && s.epost && (
                      <p className="mt-2"><span className="font-bold">Vill ha svar: </span>
                        <a className="inline-flex min-h-11 items-center font-bold underline decoration-brass decoration-1 underline-offset-4" href={`mailto:${s.epost}?subject=${encodeURIComponent('Svar på din synpunkt om Styrsam')}`}>{s.epost}</a></p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- en registrering */

// Mejlet med länken in. Styrsam skickar det inte själv: den som driver Styrsam ska ha kontrollerat adressen.
function LankMejl({ g, klar }: { g: Godkand; klar: () => void }) {
  const { meddela } = useApp()
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(g.mejl); meddela('Mejlet är kopierat.') } catch { meddela('Markera texten och kopiera den själv.') }
  }
  return (
    <>
      <p className="mt-2 max-w-prose">Skicka mejlet nedan till {g.epost}. Länken gäller i 14 dagar och fungerar bara med den adressen.</p>
      <textarea readOnly rows={10} className={`${inmatning} mt-4 font-sans`} value={g.mejl} aria-label="Mejlet till föreningen" />
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <a className={LANK_SOM_KNAPP}
          href={`mailto:${g.epost}?subject=${encodeURIComponent('Välkommen till Styrsam')}&body=${encodeURIComponent(g.mejl)}`}>Öppna i e-postprogrammet</a>
        <Knapp onClick={() => void kopiera()}>Kopiera mejlet</Knapp>
        <Knapp variant="lank" onClick={klar}>Klar</Knapp>
      </div>
    </>
  )
}

function UtanJa({ r }: { r: Registrering }) {
  const [oppen, setOppen] = useState(false)
  const [epost, setEpost] = useState(r.epost)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [ny, setNy] = useState<Godkand | null>(null)
  const ute = !r.lank_till || new Date(r.lank_till).getTime() < Date.now()
  const skapa = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost.trim())) { setFel('Skriv en e-postadress.'); return }
    setFel(''); setSparar(true)
    try { setNy(await nyForstaLank(r.id, epost)) } catch (x) { setFel(felText(x)) }
    setSparar(false)
  }
  return (
    <div data-test="drift-ny-lank">
      <p className="font-bold">{r.forening}</p>
      {ny ? <LankMejl g={ny} klar={() => { setNy(null); setOppen(false) }} /> : (
        <>
          <p className={ute ? 'font-bold text-err' : 'text-muted'}>{ute ? 'Länken har gått ut' : `Länken gäller till ${dag(r.lank_till!)}`}. Den gick till {r.epost}.</p>
          {oppen ? (
            <form noValidate onSubmit={skapa} className="mt-3 max-w-md space-y-4">
              <Falt etikett="E-postadress" hjalp="Rätta adressen om den blev fel. Den gamla länken slutar fungera."><input type="email" className={inmatning} value={epost} maxLength={254} onChange={(e) => setEpost(e.target.value)} /></Falt>
              <FelRad text={fel} />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <Knapp type="submit" variant="primar" disabled={sparar}>{sparar ? 'Skapar länken' : 'Skapa ny länk'}</Knapp>
                <Knapp variant="lank" onClick={() => setOppen(false)}>Avbryt</Knapp>
              </div>
            </form>
          ) : <div className="mt-2"><Knapp onClick={() => setOppen(true)}>Ny länk<span className="sr-only"> till {r.forening}</span></Knapp></div>}
        </>
      )}
    </div>
  )
}

function RegistreringKort({ r, klar }: { r: Registrering; klar: () => void }) {
  const { meddela } = useApp()
  const styrelseroll = ['ordforande', 'kassor', 'sekreterare', 'ledamot'].includes(r.roll)
  const [roll, setRoll] = useState(styrelseroll ? r.roll : '')
  const [firmatecknare, setFirmatecknare] = useState(false)
  const [typ, setTyp] = useState('brf')
  const [prov, setProv] = useState('90')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [avsla, setAvsla] = useState(false)
  const [godkand, setGodkand] = useState<Godkand | null>(null)
  const dagar = Math.floor((Date.now() - new Date(r.skapad).getTime()) / DYGN)

  const godkann = async () => {
    const dagarProv = Number(prov)
    if (!roll) { setFel('Välj personens roll i styrelsen.'); return }
    if (roll !== 'ordforande' && !firmatecknare) { setFel('Den som inte är ordförande måste vara firmatecknare för att kunna bjuda in resten av styrelsen. Ring och fråga vem som ska få länken.'); return }
    if (!Number.isInteger(dagarProv) || dagarProv < 1 || dagarProv > 90) { setFel('En provperiod kan vara 1 till 90 dagar.'); return }
    setFel(''); setSparar(true)
    try {
      setGodkand(await godkannRegistrering(r.id, { roll, firmatecknare, typ, provDagar: dagarProv }))
      meddela(`${r.forening} är upplagd i Styrsam.`)
    } catch (x) { setFel(felText(x)) }
    setSparar(false)
  }
  const nej = async () => {
    setFel(''); setSparar(true)
    try { await avslaRegistrering(r.id); meddela('Registreringen är avslagen. Inget mejl skickades.'); klar() } catch (x) { setFel(felText(x)) }
    setSparar(false)
  }
  if (godkand) {
    return (
      <Kort ton="klar">
        <div data-test="drift-godkand">
          <p className="flex items-start gap-2 font-bold"><Ikon namn="klar" className="mt-1 size-5 shrink-0" />{r.forening} är upplagd, och provperioden har börjat.</p>
          <LankMejl g={godkand} klar={klar} />
        </div>
      </Kort>
    )
  }

  return (
    <Kort>
      <div data-test="drift-registrering">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="font-serif text-h4 font-semibold">{r.forening}</h3>
          {dagar >= 2 ? <Markning ton="varning">{dagar} dagar sedan</Markning> : <Markning>{dagar === 0 ? 'I dag' : 'I går'}</Markning>}
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">Organisationsnummer</dt><dd className="font-bold">{r.orgnr ?? 'Saknas'}</dd>
          {r.hushall && <><dt className="text-muted">Hushåll</dt><dd>{r.hushall}</dd></>}
          <dt className="text-muted">Registrerad av</dt><dd>{r.namn}, {rollnamn(r.roll).toLowerCase()}</dd>
          <dt className="text-muted">E-post</dt><dd className="break-all">{r.epost}</dd>
          {r.telefon && <><dt className="text-muted">Telefon</dt><dd><a className="inline-flex min-h-11 items-center underline decoration-brass decoration-1 underline-offset-4" href={`tel:${r.telefon.replace(/\s/g, '')}`}>{r.telefon}</a></dd></>}
          <dt className="text-muted">Registrerad</dt><dd>{datumMedAr(r.skapad)}</dd>
        </dl>
        {r.meddelande && <p className="mt-3 max-w-prose whitespace-pre-line border-l-2 border-line pl-3">{r.meddelande}</p>}

        {!r.orgnr ? <p className="mt-4 max-w-prose text-muted">Registreringen saknar organisationsnummer. Ring eller mejla personen och be dem registrera föreningen igen.</p> : (
          <div className="mt-5 grid max-w-xl gap-5 sm:grid-cols-2">
            <Falt etikett="Roll i styrelsen">
              <select className={inmatning} value={roll} onChange={(e) => setRoll(e.target.value)}>
                {!roll && <option value="">Välj roll</option>}
                {['ordforande', 'kassor', 'sekreterare', 'ledamot', 'suppleant'].map((x) => <option key={x} value={x}>{rollnamn(x)}</option>)}
              </select>
            </Falt>
            <Falt etikett="Föreningen är">
              <select className={inmatning} value={typ} onChange={(e) => setTyp(e.target.value)}>
                <option value="brf">Bostadsrättsförening</option>
                <option value="samfallighet">Samfällighet</option>
              </select>
            </Falt>
            <Falt etikett="Provperiod i dagar" hjalp="Till efter nästa styrelsemöte, högst 90.">
              <input type="number" inputMode="numeric" min={1} max={90} className={inmatning} value={prov} onChange={(e) => setProv(e.target.value)} />
            </Falt>
            <label className="flex min-h-12 items-start gap-3 sm:mt-9">
              <input type="checkbox" checked={firmatecknare}
                onChange={(e) => setFirmatecknare(e.target.checked)} className="mt-1 size-6 shrink-0 accent-[var(--c-ink)]" />
              <span><span className="font-bold">Firmatecknare enligt Bolagsverket</span>
                <span className="block text-help text-muted">{roll === 'ordforande' ? 'Kryssa i om ordföranden också tecknar firman.' : 'Krävs för den som inte är ordförande. Kontrollera hos Bolagsverket.'}</span></span>
            </label>
          </div>
        )}
        <FelRad text={fel} />
        {avsla ? (
          <div className="mt-5 rounded-card border border-line p-4">
            <p className="font-bold">Avslå registreringen?</p>
            <p className="mt-1 max-w-prose">Föreningen läggs inte upp, och inget mejl skickas. Säg själv till personen varför.</p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
              <Knapp variant="fara" onClick={() => void nej()} disabled={sparar}>Ja, avslå</Knapp>
              <Knapp variant="lank" onClick={() => setAvsla(false)}>Avbryt</Knapp>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            {r.orgnr && <Knapp variant="primar" onClick={() => void godkann()} disabled={sparar}>{sparar ? 'Lägger upp …' : 'Godkänn och lägg upp föreningen'}</Knapp>}
            <Knapp variant="lank" onClick={() => setAvsla(true)}>Avslå</Knapp>
          </div>
        )}
      </div>
    </Kort>
  )
}

/* ---------------------------------------------------------------- på Idag */

// Administratören ser på Idag när en förening väntar på svar.
export function DriftPaIdag() {
  const { ga } = useApp()
  const [antal, setAntal] = useState(0)
  const [fakturor, setFakturor] = useState(0)
  const [radering, setRadering] = useState(0)
  useEffect(() => {
    let borta = false
    hamtaDriftlage().then((l) => { if (!borta) setAntal(l.registreringar) }, () => {})
    hamtaAbonnemangslista().then((l) => { if (!borta) { setFakturor(l.filter((a) => a.gor === 'fakturera').length); setRadering(l.filter((a) => a.gor === 'besked' || a.gor === 'radera').length) } }, () => {})
    return () => { borta = true }
  }, [])
  if (!antal && !fakturor && !radering) return null
  const rader = [antal === 1 ? 'En förening har registrerat sig och väntar på svar.' : antal > 1 ? `${antal} föreningar har registrerat sig och väntar på svar.` : '',
    fakturor === 1 ? 'En förening ska få sin faktura.' : fakturor > 1 ? `${fakturor} föreningar ska få sin faktura.` : '',
    radering === 1 ? 'En förening har slutat och ska raderas.' : radering > 1 ? `${radering} föreningar har slutat och ska raderas.` : ''].filter(Boolean)
  return (
    <div className="mb-6" data-test="drift-idag">
      <Lankkort ikon="verktyg" titel="Styrsams drift" onClick={() => ga('drift')}
        text={rader.join(' ')} />
    </div>
  )
}
