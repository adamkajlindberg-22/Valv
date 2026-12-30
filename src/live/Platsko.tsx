import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Lgh } from './lgh'
import { Ikon, inmatning, Knapp, Kort, LANK_SOM_KNAPP, Stampel, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { boendeFel, Boenderam, Laddfel, EgenLank, Mejlval, NY_LANK } from './Boendeband'
import { andraPlatsmejl, formularForening, hamtaMinKoplats, hamtaPlatskoer, lamnaPlatsko, stallIKo, svaraOmPlats, type MinKoplats, type Platskoer } from './data'
import { antalPlatser, krText, SLAG, type Slag } from './platser'
import { datumIhop, gemen } from './text'

/* De boendes två sidor om platser, utan inloggning. Med länken till de boendes sida ställer man sig i kön,
   och med sin egen länk ser man vilket nummer man har och svarar på ett erbjudande. Ingen ser namnen på de andra i kön. */

const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const adress = () => `${location.origin}${location.pathname}`

function Reglerna({ regler }: { regler: string | null }) {
  const rader = (regler ?? '').split('\n').filter((x) => x.trim())
  if (!rader.length) return null
  return (
    <section aria-labelledby="ko-regler" className="mt-10">
      <h2 id="ko-regler" className="text-h3">Så fördelas platserna</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5">{rader.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </section>
  )
}

/* ---------------------------------------------------------------- ställ dig i kön */
type Falten = { slag: Slag | ''; lgh: string; namn: string; laddning: boolean; onskemal: string; kontakt: string }
type Fel = Partial<Record<'slag' | 'lgh' | 'namn' | 'kontakt' | 'server', string>>

export function StallIKo({ nyckel, slag, oppna, hem }: { nyckel: string; slag?: string; oppna?: (nyckel: string) => void; hem?: () => void }) {
  const [info, setInfo] = useState<{ namn: string; samfallighet: boolean } & Platskoer>()
  const [laddfel, setLaddfel] = useState(''), [forsok, setForsok] = useState(0)
  const utkast = `platsko:${nyckel}`, borjan: Falten = { slag: '', lgh: '', namn: '', laddning: false, onskemal: '', kontakt: '' }
  const [forra, setForra] = useState(() => hamtaUtkast<Falten>(utkast))
  const [d, setD] = useState<Falten>({ ...borjan, ...forra, ...(slag && slag in SLAG ? { slag: slag as Slag } : {}) })
  const [mejla, setMejla] = useState(true), [fel, setFel] = useState<Fel>({}), [skickar, setSkickar] = useState(false)
  const [kvitto, setKvitto] = useState<{ lank: string; nummer: number; mejlad: boolean } | null>(null)
  const form = useRef<HTMLFormElement>(null), satt = (x: Partial<Falten>) => setD((v) => ({ ...v, ...x }))
  const slang = useUtkast(utkast, d, [d.lgh, d.namn, d.onskemal, d.kontakt].some((x) => x.trim()))
  useEffect(() => {
    let borta = false
    Promise.all([formularForening(nyckel), hamtaPlatskoer(nyckel)]).then(([f, k]) => { if (borta) return; if (f) setInfo({ namn: f.namn, samfallighet: f.samfallighet, ...k }); else setLaddfel('Länken kan vara felskriven eller gammal.') }, (e) => { if (!borta) setLaddfel(boendeFel(e)) })
    return () => { borta = true }
  }, [nyckel, forsok])
  useEffect(() => { if (info) document.title = `Ställ dig i kö · ${info.namn}` }, [info])

  if (laddfel) return <Laddfel fel={laddfel} titel="Sidan hittades inte" igen={() => { setLaddfel(''); setForsok((n) => n + 1) }}>Skanna QR-koden på anslaget i trapphuset igen, eller fråga styrelsen.</Laddfel>
  if (!info) return <Boenderam forening=""><p className="text-muted" role="status">Hämtar sidan</p></Boenderam>
  const tillbaka = hem ? <Knapp variant="lank" onClick={hem}>Till sidan från styrelsen</Knapp> : <a href={`?boende=${nyckel}`} className="inline-flex min-h-12 items-center font-bold underline decoration-brass decoration-1 underline-offset-[5px]">Till sidan från styrelsen</a>
  if (!info.koer.length) return <Boenderam forening={info.namn} titel="Ställ dig i kö"><p>Det går inte att ställa sig i kö här just nu. Fråga styrelsen om du behöver en plats.</p><div className="mt-4">{tillbaka}</div></Boenderam>

  const ko = info.koer.find((k) => k.slag === d.slag) ?? (info.koer.length === 1 ? info.koer[0] : undefined), arEpost = EPOST.test(d.kontakt.trim())
  if (kvitto && ko) return (
    <Boenderam forening={info.namn} titel={`Tack, ${d.namn.trim().split(' ')[0]}`}>
      <p className="text-h4" role="status">{kvitto.nummer === 1 ? `Du står först i kön till ${SLAG[ko.slag].flera}.` : `Du står som nummer ${kvitto.nummer} i kön till ${SLAG[ko.slag].flera}.`}</p>
      <p className="mt-2">När det blir din tur skickar styrelsen ett erbjudande till dig.</p>
      <EgenLank rubrik="Din länk till köplatsen" text="Med länken ser du vilket nummer du har och svarar när du får ett erbjudande. Du behöver inget konto." lank={`${adress()}?plats=${kvitto.lank}`} knapp="Se din köplats" titel={`Min plats i kön till ${SLAG[ko.slag].flera}`}
        mejladTill={kvitto.mejlad ? d.kontakt.trim() : ''} tappad="tappar du bort den får du den igen av styrelsen" slut="Den som har länken kan svara i ditt namn, så dela den inte." oppna={oppna && (() => oppna(kvitto.lank))} />
    </Boenderam>
  )

  const kolla = (): Fel => {
    const f: Fel = {}, k = d.kontakt.trim()
    if (!ko) f.slag = 'Välj vad du vill stå i kö till.'
    if (!d.lgh.trim()) f.lgh = info.samfallighet ? 'Skriv din adress eller fastighet.' : 'Skriv ditt lägenhetsnummer.'
    if (d.namn.trim().length < 2) f.namn = 'Skriv ditt namn.'
    if (k && (k.includes('@') ? !EPOST.test(k) : !/^[\d\s+()-]{6,20}$/.test(k))) f.kontakt = k.includes('@') ? 'Skriv hela e-postadressen, till exempel namn@exempel.se.' : 'Skriv ett telefonnummer med siffror, eller en e-postadress.'
    return f
  }
  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    const f = kolla(); setFel(f)
    if (Object.keys(f).length || !ko) { requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return }
    setSkickar(true)
    try { const k = await stallIKo(nyckel, { ...d, slag: ko.slag, laddning: d.laddning && ko.laddning, mejla: arEpost && mejla }); slang(); setKvitto(k); window.scrollTo(0, 0) }
    catch (err) { setFel({ server: `${boendeFel(err)} Det du skrev finns kvar.` }) }
    setSkickar(false)
  }
  const rad = (k: keyof Fel) => (fel[k] ? <p id={`ko-fel-${k}`} className="mt-2 flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5 shrink-0" />{fel[k]}</p> : null)
  const om = (k: keyof Fel, ...mer: string[]) => ({ 'aria-invalid': fel[k] ? true : undefined, 'aria-describedby': [...mer, fel[k] ? `ko-fel-${k}` : ''].filter(Boolean).join(' ') || undefined })
  const antal = (k: Platskoer['koer'][number]) => `${antalPlatser(k.slag, k.platser)}, ${k.ko === 0 ? 'ingen står i kö' : k.ko === 1 ? 'en står i kö' : `${k.ko} står i kö`}.`
  return (
    <Boenderam forening={info.namn} titel={info.koer.length === 1 ? `Kö till ${SLAG[info.koer[0].slag].flera}` : 'Ställ dig i kö'}>
      <p>{info.koer.length === 1 ? `Det finns ${gemen(antal(info.koer[0]))} ` : ''}Du får en egen länk där du ser vilket nummer du har. Blir det din tur skickar styrelsen ett erbjudande till dig.</p>
      <Reglerna regler={info.regler} />
      <form ref={form} onSubmit={skicka} noValidate className="mt-10 space-y-7" data-test="stall-i-ko">
        {forra && <UtkastRad borjaOm={() => { slang(); setForra(null); setD(borjan); setFel({}) }} />}
        {info.koer.length > 1 && (
          <fieldset aria-describedby={fel.slag ? 'ko-fel-slag' : undefined}>
            <legend className="mb-3 font-bold">Vad vill du stå i kö till?</legend>
            <div className="space-y-2">{info.koer.map((k, i) => (
              <label key={k.slag} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-card border bg-card p-4 ${d.slag === k.slag ? 'border-ink' : 'border-kontroll'}`}>
                <input type="radio" name="slag" checked={d.slag === k.slag} onChange={() => satt({ slag: k.slag })} aria-invalid={i === 0 && fel.slag ? true : undefined} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
                <span><span className="block font-bold">{SLAG[k.slag].namn}</span><span className="block text-help text-muted">{antal(k)}</span></span>
              </label>
            ))}</div>
            {rad('slag')}
          </fieldset>
        )}
        <div className="grid gap-7 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div><label htmlFor="ko-lgh" className="mb-2 block font-bold">{info.samfallighet ? 'Adress eller fastighet' : 'Lägenhet'}</label>
            <input id="ko-lgh" autoComplete="off" maxLength={60} value={d.lgh} onChange={(e) => satt({ lgh: e.target.value })} {...om('lgh', 'ko-lgh-hjalp')} className={inmatning} />
            <p id="ko-lgh-hjalp" className="mt-2 text-help text-muted">{info.samfallighet ? 'Till exempel Björkvägen 4.' : 'Numret står på dörren.'}</p>{rad('lgh')}</div>
          <div><label htmlFor="ko-namn" className="mb-2 block font-bold">Ditt namn</label><input id="ko-namn" autoComplete="name" maxLength={100} value={d.namn} onChange={(e) => satt({ namn: e.target.value })} {...om('namn')} className={inmatning} />{rad('namn')}</div>
        </div>
        {ko?.laddning && <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" checked={d.laddning} onChange={(e) => satt({ laddning: e.target.checked })} className="size-6 shrink-0 accent-[var(--c-ink)]" /><span>Jag vill kunna ladda elbil</span></label>}
        <div><label htmlFor="ko-onskemal" className="mb-2 block font-bold">Önskemål <span className="font-normal text-muted">(om du vill)</span></label>
          <p id="ko-onskemal-hjalp" className="mb-2 text-help text-muted">Till exempel att bilen är hög. Uppgifter om hälsa behövs inte.</p>
          <textarea id="ko-onskemal" rows={3} maxLength={500} aria-describedby="ko-onskemal-hjalp" value={d.onskemal} onChange={(e) => satt({ onskemal: e.target.value })} className={inmatning} /></div>
        <div><label htmlFor="ko-kontakt" className="mb-2 block font-bold">E-post eller telefon <span className="font-normal text-muted">(om du vill)</span></label>
          <input id="ko-kontakt" autoComplete="email" maxLength={200} value={d.kontakt} onChange={(e) => satt({ kontakt: e.target.value })} {...om('kontakt', 'ko-kontakt-hjalp')} className={inmatning} />
          <p id="ko-kontakt-hjalp" className="mt-2 text-help text-muted">Då når styrelsen dig när det blir din tur.</p>{rad('kontakt')}
          {arEpost && <label className="mt-3 flex min-h-12 cursor-pointer items-start gap-3"><input type="checkbox" checked={mejla} onChange={(e) => setMejla(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" /><span>Mejla mig länken, och när jag får ett erbjudande</span></label>}</div>
        {fel.server && <p role="alert" className="flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel.server}</p>}
        <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Skickar' : 'Ställ mig i kön'}</Knapp>
        <p className="text-help text-muted">Styrelsen och föreningens revisor ser vem som står i kön. De andra i kön ser bara hur många ni är. Uppgifterna tas bort ett år efter att du har lämnat kön.</p>
      </form>
      <div className="mt-6">{tillbaka}</div>
    </Boenderam>
  )
}

/* ---------------------------------------------------------------- min plats i kön */
// Kön sedd uppifrån: en bil för var och en, och din egen med numret på taket.
function Kobild({ nummer, antal }: { nummer: number; antal: number }) {
  const max = 9, borjan = Math.max(1, Math.min(nummer - 4, antal - max + 1)), visas = Array.from({ length: Math.min(antal, max) }, (_, i) => borjan + i)
  return <div className="kobild" aria-hidden="true">{visas.map((n) => <span key={n} className={n === nummer ? 'du' : ''}>{n === nummer ? n : ''}</span>)}</div>
}

export function MinPlatsko({ nyckel, omigen }: { nyckel: string; omigen?: () => void }) {
  const [k, setK] = useState<MinKoplats | null>(null)
  const [fel, setFel] = useState(''), [steg, setSteg] = useState<'nej' | 'lamna' | null>(null), [skickar, setSkickar] = useState(false), [status, setStatus] = useState('')
  const hamta = useCallback(() => hamtaMinKoplats(nyckel).then((x) => { setK(x); setFel('') }, (e) => setFel(boendeFel(e))), [nyckel])
  useEffect(() => { hamta() }, [hamta])
  // Den som kommer tillbaka till fliken ser rätt nummer utan att ladda om.
  useEffect(() => {
    const igen = () => { if (document.visibilityState === 'visible') hamta() }
    document.addEventListener('visibilitychange', igen)
    return () => document.removeEventListener('visibilitychange', igen)
  }, [hamta])
  useEffect(() => { if (k) document.title = `Din plats i kön · ${k.forening}` }, [k])
  if (fel && !k) return <Laddfel fel={fel} titel="Länken fungerar inte" igen={hamta}>Kontrollera att hela länken kom med, till exempel genom att öppna den direkt från mejlet. Fungerar det ändå inte frågar du styrelsen.</Laddfel>
  if (!k) return <Boenderam forening=""><p className="text-muted" role="status">Hämtar din plats i kön</p></Boenderam>

  const s = SLAG[k.slag], p = k.plats, platsen = p ? `${s.nr} ${p.beteckning}` : '', ute = k.status === 'erbjuden' && !!k.svaraSenast && k.svaraSenast < new Date().toLocaleDateString('sv-SE')
  const gor = async (vad: () => Promise<unknown>, text: string) => {
    setSkickar(true); setFel('')
    try { await vad(); setSteg(null); setStatus(text); await hamta() } catch (e) { setFel(boendeFel(e)) }
    setSkickar(false)
  }
  const igen = omigen ? <Knapp onClick={omigen}>Ställ dig i kön igen</Knapp> : k.formular ? <a href={`?ko=${k.formular}&slag=${k.slag}`} className={LANK_SOM_KNAPP}>Ställ dig i kön igen</a> : <p>Föreningen har bytt länk sedan du ställde dig i kön. {NY_LANK}</p>
  const nejText = k.vidNej === 'behall' ? 'Du behåller din plats i kön.' : k.vidNej === 'sist' ? 'Då ställs du sist i kön.' : 'Då lämnar du kön.'
  return (
    <Boenderam forening={k.forening} under={`Kön till ${s.flera}. ${Lgh(k.lagenhet)}.`} titel={`Hej ${k.namn.trim().split(' ')[0]}`}>
      <p aria-live="polite" className={status ? 'mb-5 flex items-center gap-2 font-bold text-ok' : ''}>{status && <><Ikon namn="klar" className="size-5 shrink-0" />{status}</>}</p>

      {k.status === 'star' && k.nummer != null && (
        <section data-test="min-koplats">
          <h2 className="font-serif text-[2.25rem] font-light leading-tight">{k.nummer === 1 ? 'Du står först i kön' : `Du står som nummer ${k.nummer}`}</h2>
          {k.antal > 1 && <Kobild nummer={k.nummer} antal={k.antal} />}
          <p className="mt-4">{k.antal === 1 ? 'Ingen annan står i kön.' : `Ni är ${k.antal} i kön.`} Du har stått i kön sedan {datumIhop(k.kodatum)}.</p>
          <p className="mt-2">När det blir din tur får du ett erbjudande här på sidan{k.epost ? ', och ett mejl' : ''}. Hur lång tid det tar beror på när någon lämnar sin plats.</p>
          {(k.laddning || k.onskemal) && <p className="mt-2 text-muted">{k.laddning && 'Du vill kunna ladda elbil. '}{k.onskemal && `Önskemål: ${k.onskemal}`}</p>}
        </section>
      )}

      {k.status === 'erbjuden' && p && (
        <section data-test="erbjudande"><Kort>
          <h2 className="font-serif text-[1.875rem] font-light leading-tight">{ute ? 'Svarstiden har gått ut' : `Vill du ha ${gemen(platsen)}?`}</h2>
          {ute ? <p className="mt-3">Du skulle ha svarat om {gemen(platsen)} senast {datumIhop(k.svaraSenast!)}. Hör av dig till styrelsen om du fortfarande vill ha platsen.</p> : <>
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
              <dt className="text-muted">Avgift</dt><dd>{p.avgift ? `${krText(p.avgift)} ${p.avgiftPer === 'manad' ? 'i månaden' : 'om året'}` : 'Fråga styrelsen'}</dd>
              {p.laddning && <><dt className="text-muted">Laddning</dt><dd>Platsen har laddare</dd></>}
              <dt className="text-muted">Ledig</dt><dd>{p.ledigFran ? `Från och med ${datumIhop(p.ledigFran)}` : 'Nu'}</dd>
              <dt className="text-muted">Svara senast</dt><dd className="font-bold">{datumIhop(k.svaraSenast!)}</dd>
            </dl>
            {steg === 'nej' ? <div className="mt-6" role="alert"><p><strong>Tacka nej till {gemen(platsen)}?</strong> {nejText}</p><div className="mt-3 flex flex-wrap gap-3"><Knapp onClick={() => gor(() => svaraOmPlats(nyckel, false), 'Du har tackat nej.')} upptagen={skickar}>Ja, tacka nej</Knapp><Knapp variant="lank" onClick={() => setSteg(null)}>Avbryt</Knapp></div></div>
              : <div className="mt-6 flex flex-wrap gap-3"><Knapp variant="primar" onClick={() => gor(() => svaraOmPlats(nyckel, true), 'Styrelsen har fått ditt svar.')} upptagen={skickar}>Ja, jag vill ha platsen</Knapp><Knapp onClick={() => setSteg('nej')}>Nej tack</Knapp></div>}
          </>}
        </Kort></section>
      )}

      {k.status === 'ja' && p && <section data-test="tackat-ja"><Kort ton="klar"><h2 className="font-serif text-[1.875rem] font-light leading-tight">Du har tackat ja till {gemen(platsen)}</h2><p className="mt-3">Styrelsen hör av sig om avtalet och när du får platsen.{p.ledigFran ? ` Den är ledig från och med ${datumIhop(p.ledigFran)}.` : ''}</p></Kort></section>}
      {k.status === 'klar' && <section data-test="platsen-ar-din"><Kort><div className="flex flex-wrap items-start justify-between gap-4"><h2 className="font-serif text-[1.875rem] font-light leading-tight">{p ? `${platsen} är din` : 'Du har fått en plats'}</h2><Stampel>Klart</Stampel></div>{k.fran && <p className="mt-3">Den gäller från och med {datumIhop(k.fran)}. Det som är sagt om uppsägning och nycklar står i avtalet med föreningen.</p>}</Kort></section>}
      {k.status === 'ute' && <section data-test="ute-ur-kon"><h2 className="text-h3">Du står inte i kön längre</h2><p className="mt-2">{k.avslutad ? `Du lämnade kön ${datumIhop(k.avslutad)}. ` : ''}Vill du stå i kö igen får du ett nytt nummer, sist i kön.</p>{igen && <div className="mt-5">{igen}</div>}</section>}

      {fel && <p role="alert" className="mt-5 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
      {k.status !== 'ute' && k.status !== 'klar' && <Reglerna regler={k.regler} />}
      {k.status !== 'ute' && k.status !== 'klar' && <Mejlval rubrik="Mejl om platsen" epost={k.epost} med={(e) => `Du får ett mejl till ${e} när du får ett erbjudande. Mejlet innehåller bara länken hit.`} utan="Du får inga mejl. Titta in här med länken, eller lämna din e-post så mejlar vi när det blir din tur."
        sparad={(e) => `Du får ett mejl till ${e} när det blir din tur.`} stoppad="Du får inga fler mejl om platsen." spara={async (a) => { const e = await andraPlatsmejl(nyckel, a); setK({ ...k, epost: e }); return e }} />}
      {(k.status === 'star' || k.status === 'erbjuden') && (
        <div className="mt-8">{steg === 'lamna'
          ? <div role="alert"><p><strong>Lämna kön till {s.flera}?</strong> Ställer du dig i kön igen hamnar du sist.</p><div className="mt-3 flex flex-wrap gap-3"><Knapp onClick={() => gor(() => lamnaPlatsko(nyckel), 'Du har lämnat kön.')} upptagen={skickar}>Lämna kön</Knapp><Knapp variant="lank" onClick={() => setSteg(null)}>Stå kvar</Knapp></div></div>
          : <Knapp variant="lank" onClick={() => setSteg('lamna')}>Jag vill inte stå i kön längre</Knapp>}</div>
      )}
      <div className="mt-10 border-t border-line pt-6 text-help text-muted">
        <p>Den som har länken kan svara i ditt namn, så dela den inte. Styrelsen och Styrsam ber aldrig om koder, lösenord eller betalningar.</p>
      </div>
    </Boenderam>
  )
}
