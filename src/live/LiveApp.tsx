import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Etikett, Ikon, Knapp, Kort, Logo, Markning, Sidhuvud, Skelett, useApp } from '../ui'
import { supabase } from './klient'
import { Lamna } from '../screens/Lamna'
import {
  attestera, avslutaArende, bekraftaBankgiro, Fel, formularForening, hamtaArenden, hamtaAttestgrans, hamtaFakturor,
  hamtaFormularNyckel, hamtaMig, hamtaNamn, lamnaArende, type LiveArende, type LiveFaktura, type Mig,
} from './data'

const kr = (n: number) => n.toLocaleString('sv-SE') + ' kr'
const dag = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })
const felText = (e: unknown) => e instanceof Fel ? e.message : 'Valv fick inget svar. Kontrollera att du är uppkopplad och försök igen.'
const ANGRA_MS = 10000
const KATEGORI: Record<string, string> = {
  felanmalan: 'Felanmälan', fraga: 'Fråga', ovrigt: 'Meddelande', andrahand: 'Andrahand',
  renovering: 'Ombyggnad', storning: 'Störning', overlatelse: 'Överlåtelse',
}
// Hur länge ett ärende har väntat, så som man säger det.
const vantat = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)
  if (d <= 0) return 'Kom in i dag'
  if (d === 1) return 'Kom in i går'
  return `Har väntat i ${d} dagar`
}
const formularLank = (nyckel: string) => `${location.origin}${location.pathname}?formular=${nyckel}`

// Riktigt läge: inloggning, Idag, attest och ärenden mot föreningens egen databas. Inget här är påhittat.
// Med ?formular=<nyckel> i adressen visas medlemmarnas formulär, utan inloggning.
export function LiveApp() {
  const nyckel = new URLSearchParams(location.search).get('formular')
  if (nyckel) return <LiveFormular nyckel={nyckel} />
  return <Styrelsen />
}

function Styrelsen() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_h, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <Ram><Skelett rader={3} /></Ram>
  if (!session) return <Ram><LoggaInMedKod /></Ram>
  return <Inloggad userId={session.user.id} />
}

function Ram({ children, hoger }: { children: ReactNode; hoger?: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <div className="flex items-center justify-between border-b border-line px-5 py-3 md:px-10">
        <Logo />
        {hoger}
      </div>
      <main id="innehall" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pb-24 pt-8 focus:outline-none md:px-10 md:pt-14">{children}</main>
    </div>
  )
}

/* ---------------------------------------------------------------- medlemmarnas formulär */

function LiveFormular({ nyckel }: { nyckel: string }) {
  const [namn, setNamn] = useState<string | null | undefined>(undefined)
  const [fel, setFel] = useState('')
  useEffect(() => { formularForening(nyckel).then(setNamn, (e) => setFel(felText(e))) }, [nyckel])
  if (fel || namn === null) {
    return (
      <Ram>
        <Sidhuvud titel={fel ? 'Formuläret kunde inte öppnas' : 'Formuläret hittades inte'} ingress={fel || 'Länken kan vara felskriven eller gammal. Skanna QR-koden på anslagstavlan igen, eller lägg en lapp i styrelsens brevlåda.'} />
      </Ram>
    )
  }
  if (namn === undefined) return <Ram><Skelett rader={3} /></Ram>
  return (
    <Lamna foreningNamn={namn} jour={null} skicka={async (d) => {
      try { return await lamnaArende(nyckel, d) } catch (e) { throw new Error(felText(e)) }
    }} />
  )
}

/* ---------------------------------------------------------------- inloggning */

// Kod till e-posten tills BankID är kopplat. Personen måste redan finnas i en styrelse för att se något.
function LoggaInMedKod() {
  const [steg, setSteg] = useState<'epost' | 'kod'>('epost')
  const [epost, setEpost] = useState('')
  const [kod, setKod] = useState('')
  const [fel, setFel] = useState('')
  const [skickar, setSkickar] = useState(false)

  const skickaKod = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel(''); setSkickar(true)
    const { error } = await supabase.auth.signInWithOtp({ email: epost.trim(), options: { shouldCreateUser: false } })
    setSkickar(false)
    if (error) setFel('Det gick inte att skicka en kod till den adressen. Kontrollera att det är adressen styrelsen har bjudit in.')
    else setSteg('kod')
  }
  const loggaIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel(''); setSkickar(true)
    const { error } = await supabase.auth.verifyOtp({ email: epost.trim(), token: kod.replace(/\s/g, ''), type: 'email' })
    setSkickar(false)
    if (error) setFel('Koden stämmer inte, eller så är den för gammal. Be om en ny kod.')
  }

  return (
    <div className="max-w-md">
      <Sidhuvud titel="Logga in" ingress={steg === 'epost'
        ? 'Skriv din e-postadress. Du får en kod med sex siffror.'
        : `Koden är skickad till ${epost.trim()}. Den gäller i en timme.`} />
      {steg === 'epost' ? (
        <form onSubmit={skickaKod} className="space-y-5">
          <label className="block">
            <span className="block font-bold">E-postadress</span>
            <input type="email" required autoComplete="email" value={epost} onChange={(e) => setEpost(e.target.value)}
              className="mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body" />
          </label>
          <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Skickar koden' : 'Skicka kod'}</Knapp>
        </form>
      ) : (
        <form onSubmit={loggaIn} className="space-y-5">
          <label className="block">
            <span className="block font-bold">Koden från e-posten</span>
            <input inputMode="numeric" autoComplete="one-time-code" required value={kod} onChange={(e) => setKod(e.target.value)}
              className="mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body tracking-[0.3em] tabular-nums" />
          </label>
          <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Loggar in' : 'Logga in'}</Knapp>
          <Knapp variant="lank" onClick={() => { setSteg('epost'); setKod(''); setFel('') }}>Skriv en annan adress</Knapp>
        </form>
      )}
      {fel && <p role="alert" className="mt-5 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
      <div className="mt-8"><Etikett>BankID kommer när avtalet med en BankID-leverantör är klart. Till dess loggar du in med en kod.</Etikett></div>
      <p className="mt-8 border-t border-line pt-6">
        <a href="./prototyp/" className="inline-flex min-h-12 items-center font-bold underline decoration-1 underline-offset-4">Se hela Valv med påhittad data</a>
        <span className="block text-help text-muted">Prototypen visar allt som är planerat. Inget du gör där sparas.</span>
      </p>
    </div>
  )
}

/* ---------------------------------------------------------------- inloggad */

function Inloggad({ userId }: { userId: string }) {
  const { sida, ga } = useApp()
  const [mig, setMig] = useState<Mig | null | undefined>(undefined)
  const [fel, setFel] = useState('')
  useEffect(() => {
    hamtaMig(userId).then(setMig, (e) => setFel(felText(e)))
  }, [userId])
  const loggaUt = (
    <button onClick={() => supabase.auth.signOut()} className="inline-flex min-h-12 items-center rounded-full px-3 font-bold underline decoration-1 underline-offset-4">Logga ut</button>
  )

  if (fel) return <Ram hoger={loggaUt}><Kort ton="varning"><p className="font-bold">{fel}</p></Kort></Ram>
  if (mig === undefined) return <Ram hoger={loggaUt}><Skelett rader={3} /></Ram>
  if (!mig || !mig.forening) {
    return (
      <Ram hoger={loggaUt}>
        <Sidhuvud titel="Du är inloggad" ingress="Ditt konto är inte kopplat till någon förening ännu." />
        <Kort><p>Be ordföranden bjuda in dig till styrelsen i Valv. När du har tackat ja syns föreningen här.</p></Kort>
      </Ram>
    )
  }
  const forening = mig.forening
  return (
    <Ram hoger={<span className="flex items-center gap-2"><span className="hidden text-help text-muted sm:inline">{forening.namn}</span>{loggaUt}</span>}>
      <nav aria-label="Sidor" className="mb-8 flex gap-2">
        {[['idag', 'Idag'], ['ekonomi', 'Attest'], ['arenden', 'Ärenden']].map(([id, namn]) => (
          <button key={id} onClick={() => ga(id)} aria-current={sida === id || (id === 'idag' && sida !== 'ekonomi' && sida !== 'arenden') ? 'page' : undefined}
            className="min-h-12 rounded-full border-2 border-line px-5 font-bold aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-card">{namn}</button>
        ))}
      </nav>
      {sida === 'ekonomi' ? <Attest mig={mig} foreningId={forening.id} />
        : sida === 'arenden' ? <Arenden foreningId={forening.id} />
        : <Idag mig={mig} foreningId={forening.id} foreningNamn={forening.namn} />}
    </Ram>
  )
}

function Idag({ mig, foreningId, foreningNamn }: { mig: Mig; foreningId: string; foreningNamn: string }) {
  const { ga } = useApp()
  const [fakturor, setFakturor] = useState<LiveFaktura[] | null>(null)
  const [arenden, setArenden] = useState<LiveArende[] | null>(null)
  const [fel, setFel] = useState('')
  useEffect(() => {
    Promise.all([hamtaFakturor(foreningId), hamtaArenden(foreningId)])
      .then(([f, a]) => { setFakturor(f); setArenden(a) }, (e) => setFel(felText(e)))
  }, [foreningId])
  const attVanta = fakturor?.filter((f) => f.status === 'att_attestera' && !f.attesterare.includes(mig.personId)) ?? []
  const sparrade = fakturor?.filter((f) => f.status === 'sparrad') ?? []

  return (
    <div>
      <Sidhuvud titel={`Hej ${mig.namn.split(' ')[0]}`} ingress={`Det här behöver dig i ${foreningNamn} i dag.`} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!fakturor && !fel && <Skelett rader={2} />}
      {fakturor && (
        <div className="space-y-4">
          {sparrade.length > 0 && (
            <Kort ton="varning">
              <p className="flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5" />{sparrade.length === 1 ? 'En faktura är spärrad' : `${sparrade.length} fakturor är spärrade`}</p>
              <p className="mt-1">Bankgirot på fakturan är nytt för Valv. Ring leverantören på numret i avtalet innan den kan attesteras.</p>
            </Kort>
          )}
          <Kort ton={attVanta.length === 0 && sparrade.length === 0 ? 'klar' : undefined}>
            {attVanta.length === 0 && sparrade.length === 0
              ? <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inga fakturor väntar på dig</p>
              : <p className="font-bold">{attVanta.length === 1 ? 'En faktura väntar på din attest' : `${attVanta.length} fakturor väntar på din attest`}</p>}
            <p className="mt-1 text-muted">Förvaltaren betalar en faktura först när den är attesterad. Valv flyttar aldrig pengar.</p>
            <div className="mt-4"><Knapp variant={attVanta.length > 0 || sparrade.length > 0 ? 'primar' : undefined} onClick={() => ga('ekonomi')}>Gå till attest</Knapp></div>
          </Kort>
          {arenden && (
            <Kort ton={arenden.length === 0 ? 'klar' : undefined}>
              {arenden.length === 0
                ? <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inga ärenden från medlemmarna väntar</p>
                : <p className="font-bold">{arenden.length === 1 ? 'Ett ärende från en medlem väntar' : `${arenden.length} ärenden från medlemmarna väntar`}</p>}
              {arenden.length > 0 && <p className="mt-1 text-muted">{vantat(arenden[0].skapad)}: {arenden[0].rubrik.toLowerCase()}.</p>}
              {arenden.length > 0 && (
                <div className="mt-4"><Knapp variant={attVanta.length === 0 && sparrade.length === 0 ? 'primar' : undefined} onClick={() => ga('arenden')}>Gå till ärenden</Knapp></div>
              )}
            </Kort>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- attest */

type Vantande = { typ: 'attest' | 'bankgiro'; timer: number }

function Attest({ mig, foreningId }: { mig: Mig; foreningId: string }) {
  const { ga, meddela } = useApp()
  const [fakturor, setFakturor] = useState<LiveFaktura[] | null>(null)
  const [grans, setGrans] = useState(25000)
  const [namn, setNamn] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [vantar, setVantar] = useState<Record<string, Vantande['typ']>>({})
  const timers = useRef(new Map<string, Vantande>())

  // Läses om efter varje sparad attest, så att det som visas alltid är det som står i databasen.
  const [version, setVersion] = useState(0)
  const ladda = useCallback(() => setVersion((v) => v + 1), [])
  useEffect(() => {
    let borta = false
    Promise.all([hamtaFakturor(foreningId), hamtaAttestgrans(foreningId)])
      .then(async ([f, g]) => {
        const n = await hamtaNamn([...new Set(f.flatMap((x) => x.attesterare))])
        if (borta) return
        setNamn(n); setGrans(g); setFakturor(f); setFel('')
      })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  // Det som ska sparas när ångra-tiden har gått. Lämnar man sidan sparas det ändå.
  const spara = useCallback(async (id: string, typ: Vantande['typ']) => {
    timers.current.delete(id)
    const f = fakturor?.find((x) => x.id === id)
    try {
      if (typ === 'attest') await attestera(foreningId, id)
      else if (f) await bekraftaBankgiro(foreningId, f)
    } catch (e) {
      meddela(`Det gick inte att spara. ${felText(e)}`)
    }
    setVantar((v) => { const n = { ...v }; delete n[id]; return n })
    ladda()
  }, [fakturor, foreningId, ladda, meddela])

  const borja = (f: LiveFaktura, typ: Vantande['typ'], text: string) => {
    setVantar((v) => ({ ...v, [f.id]: typ }))
    const timer = window.setTimeout(() => spara(f.id, typ), ANGRA_MS)
    timers.current.set(f.id, { typ, timer })
    meddela(text, () => {
      const t = timers.current.get(f.id)
      if (!t) { meddela('Det var redan sparat och kan inte tas bort här. Säg till kassören om det blev fel.'); return }
      clearTimeout(t.timer); timers.current.delete(f.id)
      setVantar((v) => { const n = { ...v }; delete n[f.id]; return n })
    })
  }

  const tvaKravs = (f: LiveFaktura) => f.belopp > grans || f.bankgiroBekraftat
  const synas = fakturor?.filter((f) => f.status !== 'attesterad' || vantar[f.id]) ?? []

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('idag')} titel="Att attestera"
        ingress={`Upp till ${kr(grans)} räcker en attest. Över det, och första gången till ett nytt bankgiro, krävs två olika ledamöter.`} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!fakturor && !fel && <Skelett rader={3} />}
      {fakturor && synas.length === 0 && (
        <Kort ton="klar"><p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Alla fakturor är attesterade</p></Kort>
      )}
      {synas.length > 0 && (
        <ul className="border-t border-line">
          {synas.map((f) => {
            const jag = f.attesterare.includes(mig.personId)
            const andra = f.attesterare.filter((p) => p !== mig.personId).map((p) => namn[p]?.split(' ')[0] ?? 'en ledamot')
            const pagar = vantar[f.id]
            return (
              <li key={f.id} className="border-b border-line py-5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-40 flex-1">
                    <span className="block font-bold">{f.leverantor}</span>
                    <span className="text-help text-muted">Faktura {f.fakturanummer}. Förfaller {dag(f.forfaller)}</span>
                  </span>
                  <span className="font-serif text-h4 font-semibold tabular-nums">{kr(f.belopp)}</span>
                  {pagar === 'attest' ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Attesterad av dig</Markning>
                    : f.status === 'sparrad' ? <Markning ton="varning">Spärrad</Markning>
                    : jag ? <Markning ton="mässing">Väntar på en attest till</Markning>
                    : <Knapp onClick={() => borja(f, 'attest', andra.length > 0
                        ? `Fakturan från ${f.leverantor} är attesterad av ${andra.join(' och ')} och dig. Förvaltaren betalar den ${dag(f.forfaller)}.`
                        : tvaKravs(f)
                          ? `Din attest på fakturan från ${f.leverantor} sparas om tio sekunder. Sedan behövs en ledamot till.`
                          : `Fakturan från ${f.leverantor} är attesterad och sparas om tio sekunder. Förvaltaren betalar den ${dag(f.forfaller)}.`)}>Attestera</Knapp>}
                </div>
                {andra.length > 0 && f.status === 'att_attestera' && !jag && (
                  <p className="mt-2 text-help text-muted">{andra.join(' och ')} har attesterat. Din attest är den andra.</p>
                )}
                {f.status === 'sparrad' && (
                  <div className="mt-3 rounded-[12px] border border-err/60 bg-card p-4">
                    <p className="flex items-start gap-2"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0 text-err" /><span>{f.sparrSkal}</span></p>
                    <p className="mt-2 text-help text-muted">Bankgiro på fakturan: <span className="font-bold tabular-nums">{f.bankgiro}</span></p>
                    <div className="mt-4">
                      {pagar === 'bankgiro'
                        ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Bankgirot bekräftas</Markning>
                        : <Knapp onClick={() => borja(f, 'bankgiro', `Bankgirot ${f.bankgiro} bekräftas om tio sekunder. Samtalet sparas i loggen, och fakturan behöver sedan två attester.`)}>Jag har ringt och det stämmer</Knapp>}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-6"><Etikett>Stämmer inte bankgirot ska fakturan inte attesteras. Ring förvaltaren.</Etikett></div>
    </div>
  )
}

/* ---------------------------------------------------------------- ärenden */

function Arenden({ foreningId }: { foreningId: string }) {
  const { ga, meddela } = useApp()
  const [arenden, setArenden] = useState<LiveArende[] | null>(null)
  const [nyckel, setNyckel] = useState<string | null>(null)
  const [fel, setFel] = useState('')
  const [klara, setKlara] = useState<Set<string>>(new Set())
  const timers = useRef(new Map<string, number>())

  const [version, setVersion] = useState(0)
  useEffect(() => {
    let borta = false
    Promise.all([hamtaArenden(foreningId), hamtaFormularNyckel(foreningId)])
      .then(([a, k]) => { if (!borta) { setArenden(a); setNyckel(k); setFel('') } })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const avsluta = (a: LiveArende) => {
    setKlara((k) => new Set(k).add(a.id))
    const timer = window.setTimeout(async () => {
      timers.current.delete(a.id)
      try { await avslutaArende(a.id) } catch (e) { meddela(`Det gick inte att spara. ${felText(e)}`) }
      setKlara((k) => { const n = new Set(k); n.delete(a.id); return n })
      setVersion((v) => v + 1)
    }, ANGRA_MS)
    timers.current.set(a.id, timer)
    meddela(`Ärendet ”${a.rubrik}” är klart och sparas om tio sekunder. Det försvinner ur listan och raderas två år efter avslut.`, () => {
      const t = timers.current.get(a.id)
      if (t === undefined) { meddela('Det var redan sparat och kan inte ångras här.'); return }
      clearTimeout(t); timers.current.delete(a.id)
      setKlara((k) => { const n = new Set(k); n.delete(a.id); return n })
    })
  }

  const kopiera = async () => {
    if (!nyckel) return
    try { await navigator.clipboard.writeText(formularLank(nyckel)); meddela('Länken är kopierad. Klistra in den i nästa utskick eller sätt den i en QR-kod på anslagstavlan.') }
    catch { meddela('Det gick inte att kopiera. Markera länken och kopiera den själv.') }
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('idag')} titel="Ärenden från medlemmarna"
        ingress="Det som kommit in via formuläret. Det äldsta står först. Svara medlemmen och markera sedan ärendet som klart." />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!arenden && !fel && <Skelett rader={3} />}
      {arenden && arenden.length === 0 && (
        <Kort ton="klar"><p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inga ärenden väntar</p></Kort>
      )}
      {arenden && arenden.length > 0 && (
        <ul className="border-t border-line">
          {arenden.map((a) => (
            <li key={a.id} className="border-b border-line py-5">
              <p className="font-bold">{a.rubrik}</p>
              <p className="text-help text-muted">{a.rubrik.startsWith(KATEGORI[a.kategori] ?? '-') ? '' : `${KATEGORI[a.kategori] ?? 'Meddelande'}. `}{vantat(a.skapad)}</p>
              {a.meddelande && <p className="mt-3 max-w-prose whitespace-pre-line">{a.meddelande}</p>}
              {(a.avsandare || a.kontakt) && (
                <p className="mt-2 text-help text-muted">
                  {a.avsandare}{a.avsandare && a.kontakt ? ', ' : ''}{a.kontakt
                    ? <a className="font-bold text-ink underline underline-offset-4" href={a.kontakt.includes('@') ? `mailto:${a.kontakt}` : `tel:${a.kontakt.replace(/[^0-9+]/g, '')}`}>{a.kontakt}</a>
                    : '. Svara med brev i brevlådan.'}
                </p>
              )}
              <div className="mt-4">
                {klara.has(a.id)
                  ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Klart</Markning>
                  : <Knapp onClick={() => avsluta(a)}>Markera som klart</Knapp>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {nyckel && (
        <div className="mt-10 rounded-[12px] border border-line bg-card p-5">
          <p className="font-bold">Medlemmarnas formulär</p>
          <p className="mt-1 text-help text-muted">Medlemmarna skriver till styrelsen här, utan att logga in. Sätt länken i utskicken och i en QR-kod på anslagstavlan.</p>
          <p className="mt-3 break-all text-help">{formularLank(nyckel)}</p>
          <div className="mt-4"><Knapp onClick={kopiera}>Kopiera länken</Knapp></div>
        </div>
      )}
    </div>
  )
}
