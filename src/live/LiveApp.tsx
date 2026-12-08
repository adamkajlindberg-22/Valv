import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { angraMs, angraTid, Etikett, Ikon, Installningar, Knapp, Kort, Lankkort, Logo, Markning, Sidhuvud, Skelett, useApp } from '../ui'
import { supabase } from './klient'
import { Lamna } from '../screens/Lamna'
import {
  arLasLage, attestera, avslutaArende, avslutaUppdrag, hamtaAbonnemang, registreraBesok, type Abonnemang, bekraftaBankgiro, bjudIn, dragTillbaka, farBjudaIn, Fel, forberedKonto, formularForening,
  attestlista, hamtaAllt, hamtaArenden, hamtaAttestgrans, hamtaFakturor, hamtaFormularNyckel, hamtaInbjudningar, hamtaMig, hamtaNamn, hamtaStyrelsen,
  inbjudanInfo, lamnaArende, tackaJa, type Inbjudan, type Ledamot, type LiveArende, type LiveFaktura, type Mig,
} from './data'

import { dag, felText, kr } from './text'
import { AbonnemangSida, LasRuta, Overlamning, ProvKort } from './Abonnemang'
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
const inbjudanLank = (nyckel: string) => `${location.origin}${location.pathname}?inbjudan=${nyckel}`
const ROLL: Record<string, string> = {
  ordforande: 'Ordförande', sekreterare: 'Sekreterare', kassor: 'Kassör', ledamot: 'Ledamot', suppleant: 'Suppleant',
  revisor: 'Revisor', forvaltare: 'Förvaltare', valberedning: 'Valberedning',
}
const rollnamn = (r: string) => ROLL[r] ?? 'Ledamot'
const datum = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })
const SIDOR = ['idag', 'ekonomi', 'arenden', 'styrelsen', 'abonnemang', 'overlamning']
const UNDER_STYRELSEN = ['abonnemang', 'overlamning']
const NAMN_NYCKEL = 'valv-inbjudan-namn'

// Supabases vanliga mejl har en länk i stället för en kod. Länken leder tillbaka hit med inloggningen
// i adressen efter #. Den läses här och tas sedan bort ur adressen, så att den inte sparas i historiken.
async function lasLankFranMejl(): Promise<string> {
  const h = new URLSearchParams(location.hash.slice(1))
  const rensa = () => history.replaceState(history.state, '', location.pathname + location.search)
  const access = h.get('access_token'), refresh = h.get('refresh_token')
  if (access && refresh) {
    rensa()
    const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh })
    return error ? 'Länken i mejlet fungerade inte. Be om ett nytt mejl.' : ''
  }
  if (h.get('error_code') || h.get('error')) {
    rensa()
    return 'Länken i mejlet är för gammal eller redan använd. Be om ett nytt mejl.'
  }
  return ''
}

// Riktigt läge: inloggning, Idag, attest och ärenden mot föreningens egen databas. Inget här är påhittat.
// Med ?formular=<nyckel> i adressen visas medlemmarnas formulär, utan inloggning.
// Med ?inbjudan=<nyckel> tackar en ny ledamot ja till styrelsen.
export function LiveApp() {
  const q = new URLSearchParams(location.search)
  const formular = q.get('formular')
  if (formular) return <LiveFormular nyckel={formular} />
  const inbjudan = q.get('inbjudan')
  if (inbjudan) return <LiveInbjudan nyckel={inbjudan} />
  return <Styrelsen />
}

function Styrelsen() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [lankfel, setLankfel] = useState('')
  useEffect(() => {
    let borta = false
    lasLankFranMejl().then(async (f) => {
      const { data } = await supabase.auth.getSession()
      if (!borta) { setLankfel(f); setSession(data.session) }
    })
    const { data } = supabase.auth.onAuthStateChange((_h, s) => { if (!borta) setSession(s) })
    return () => { borta = true; data.subscription.unsubscribe() }
  }, [])
  if (session === undefined) return <Ram><Skelett rader={3} /></Ram>
  if (!session) return <Ram><LoggaInMedKod lankfel={lankfel} /></Ram>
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
function LoggaInMedKod({ lankfel = '' }: { lankfel?: string }) {
  const [steg, setSteg] = useState<'epost' | 'kod'>('epost')
  const [epost, setEpost] = useState('')
  const [kod, setKod] = useState('')
  const [fel, setFel] = useState(lankfel)
  const [skickar, setSkickar] = useState(false)

  const skickaKod = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel(''); setSkickar(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: epost.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
    })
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
        ? 'Skriv din e-postadress. Du får ett mejl med en kod med sex siffror eller en länk.'
        : `Mejlet är skickat till ${epost.trim()}. Står det en kod i mejlet skriver du den här. Står det en länk klickar du på den, så loggas du in. Båda gäller i en timme.`} />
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
  const [ab, setAb] = useState<Abonnemang | null>(null)
  const [farBestalla, setFarBestalla] = useState(false)
  const [abVersion, setAbVersion] = useState(0)
  useEffect(() => {
    hamtaMig(userId).then(setMig, (e) => setFel(felText(e)))
  }, [userId])
  const foreningId = mig?.forening?.id
  // Abonnemanget avgör om Valv är i läsläge. Besöket räknas en gång per dag, bara för pilotens skull.
  useEffect(() => {
    if (!foreningId) return
    let borta = false
    Promise.all([hamtaAbonnemang(foreningId), farBjudaIn(foreningId)])
      .then(([a, far]) => { if (!borta) { setAb(a); setFarBestalla(far) } })
      .catch(() => { /* utan abonnemanget visas sidorna som vanligt, och databasen skyddar ändå */ })
    return () => { borta = true }
  }, [foreningId, abVersion])
  useEffect(() => { if (foreningId) registreraBesok(foreningId) }, [foreningId])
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
  const las = ab ? arLasLage(ab.lage) : false
  return (
    <Ram hoger={<span className="flex items-center gap-2"><span className="hidden text-help text-muted sm:inline">{forening.namn}</span>{loggaUt}</span>}>
      <nav aria-label="Sidor" className="mb-8 flex flex-wrap gap-2">
        {[['idag', 'Idag'], ['ekonomi', 'Attest'], ['arenden', 'Ärenden'], ['styrelsen', 'Styrelsen']].map(([id, namn]) => (
          <button key={id} onClick={() => ga(id)} aria-current={sida === id || (id === 'styrelsen' && UNDER_STYRELSEN.includes(sida)) || (id === 'idag' && !SIDOR.includes(sida)) ? 'page' : undefined}
            className="min-h-12 rounded-full border-2 border-line px-5 font-bold aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-card">{namn}</button>
        ))}
      </nav>
      {ab && <LasRuta ab={ab} farBestalla={farBestalla} />}
      {sida === 'ekonomi' ? <Attest mig={mig} foreningId={forening.id} las={las} />
        : sida === 'arenden' ? <Arenden foreningId={forening.id} las={las} />
        : sida === 'styrelsen' ? <StyrelseSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} />
        : sida === 'abonnemang' ? <AbonnemangSida ab={ab} farBestalla={farBestalla} foreningNamn={forening.namn} uppdatera={() => setAbVersion((v) => v + 1)} />
        : sida === 'overlamning' ? <Overlamning foreningId={forening.id} foreningNamn={forening.namn} ab={ab} />
        : <Idag mig={mig} foreningId={forening.id} foreningNamn={forening.namn} ab={ab} />}
    </Ram>
  )
}

function Idag({ mig, foreningId, foreningNamn, ab }: { mig: Mig; foreningId: string; foreningNamn: string; ab: Abonnemang | null }) {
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
          {ab && <ProvKort ab={ab} />}
        </div>
      )}
      <section aria-labelledby="visning" className="mt-12 max-w-md border-t border-line pt-6">
        <h2 id="visning" className="text-h3">Så visas Valv för dig</h2>
        <p className="mt-1 mb-4 text-help text-muted">Det du väljer här gäller bara på den här enheten.</p>
        <Installningar />
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- attest */

type Vantande = { typ: 'attest' | 'bankgiro'; timer: number }

function Attest({ mig, foreningId, las }: { mig: Mig; foreningId: string; las: boolean }) {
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
    const timer = window.setTimeout(() => spara(f.id, typ), angraMs())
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
                    : las ? <Markning>Väntar på attest</Markning>
                    : <Knapp onClick={() => borja(f, 'attest', andra.length > 0
                        ? `Fakturan från ${f.leverantor} är attesterad av ${andra.join(' och ')} och dig. Förvaltaren betalar den ${dag(f.forfaller)}.`
                        : tvaKravs(f)
                          ? `Din attest på fakturan från ${f.leverantor} sparas om ${angraTid()}. Sedan behövs en ledamot till.`
                          : `Fakturan från ${f.leverantor} är attesterad och sparas om ${angraTid()}. Förvaltaren betalar den ${dag(f.forfaller)}.`)}>Attestera</Knapp>}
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
                        : las ? null
                        : <Knapp onClick={() => borja(f, 'bankgiro', `Bankgirot ${f.bankgiro} bekräftas om ${angraTid()}. Samtalet sparas i loggen, och fakturan behöver sedan två attester.`)}>Jag har ringt och det stämmer</Knapp>}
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

function Arenden({ foreningId, las }: { foreningId: string; las: boolean }) {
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
    }, angraMs())
    timers.current.set(a.id, timer)
    meddela(`Ärendet ”${a.rubrik}” är klart och sparas om ${angraTid()}. Det försvinner ur listan och raderas två år efter avslut.`, () => {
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
                  : las ? null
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

/* ---------------------------------------------------------------- styrelsen */

const NYA_ROLLER = [
  { id: 'ledamot', hjalp: 'Attesterar fakturor och ser föreningens ärenden.' },
  { id: 'suppleant', hjalp: 'Ser samma sak som en ledamot och kan hoppa in.' },
  { id: 'kassor', hjalp: 'Ledamot som har hand om ekonomin.' },
  { id: 'sekreterare', hjalp: 'Ledamot som skriver protokollen.' },
]

function StyrelseSida({ mig, foreningId, foreningNamn }: { mig: Mig; foreningId: string; foreningNamn: string }) {
  const { ga, meddela } = useApp()
  const [ledamoter, setLedamoter] = useState<Ledamot[] | null>(null)
  const [inbjudningar, setInbjudningar] = useState<Inbjudan[]>([])
  const [farBjuda, setFarBjuda] = useState(false)
  const [fel, setFel] = useState('')
  const [roll, setRoll] = useState('ledamot')
  const [skapar, setSkapar] = useState(false)
  const [ny, setNy] = useState<{ nyckel: string; roll: string } | null>(null)
  const [borttagna, setBorttagna] = useState<Set<string>>(new Set())
  const [avslutas, setAvslutas] = useState<Set<string>>(new Set())
  const timers = useRef(new Map<string, number>())

  const [version, setVersion] = useState(0)
  useEffect(() => {
    let borta = false
    Promise.all([hamtaStyrelsen(foreningId), farBjudaIn(foreningId)])
      .then(async ([l, far]) => {
        const i = far ? await hamtaInbjudningar(foreningId) : []
        if (!borta) { setLedamoter(l); setFarBjuda(far); setInbjudningar(i); setFel('') }
      })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const skapa = async (e: React.FormEvent) => {
    e.preventDefault()
    setSkapar(true)
    try {
      const nyckel = await bjudIn(foreningId, roll)
      setNy({ nyckel, roll })
      setVersion((v) => v + 1)
    } catch (err) {
      meddela(`Inbjudan kunde inte skapas. ${felText(err)}`)
    }
    setSkapar(false)
  }

  const kopiera = async (lank: string) => {
    try { await navigator.clipboard.writeText(lank); meddela('Länken är kopierad. Skicka den till den du bjuder in, till exempel i ett mejl eller sms.') }
    catch { meddela('Det gick inte att kopiera. Markera länken och kopiera den själv.') }
  }

  const ta = (i: Inbjudan) => {
    setBorttagna((b) => new Set(b).add(i.id))
    const timer = window.setTimeout(async () => {
      timers.current.delete(i.id)
      try { await dragTillbaka(i.id) } catch (err) { meddela(`Det gick inte att spara. ${felText(err)}`) }
      setBorttagna((b) => { const n = new Set(b); n.delete(i.id); return n })
      setVersion((v) => v + 1)
    }, angraMs())
    timers.current.set(i.id, timer)
    meddela(`Inbjudan som ${rollnamn(i.roll).toLowerCase()} dras tillbaka om ${angraTid()}. Sedan fungerar länken inte längre.`, () => {
      const t = timers.current.get(i.id)
      if (t === undefined) { meddela('Inbjudan är redan borttagen. Skapa en ny om det blev fel.'); return }
      clearTimeout(t); timers.current.delete(i.id)
      setBorttagna((b) => { const n = new Set(b); n.delete(i.id); return n })
    })
  }

  // Vid styrelsebytet. Sparas när ångra-tiden har gått, och då upphör behörigheten direkt.
  const avsluta = (l: Ledamot) => {
    const nyckel = 'roll-' + l.rollId
    setAvslutas((a) => new Set(a).add(l.rollId))
    const sluta = () => setAvslutas((a) => { const n = new Set(a); n.delete(l.rollId); return n })
    const timer = window.setTimeout(async () => {
      timers.current.delete(nyckel)
      try {
        await avslutaUppdrag(l.rollId)
        meddela(`${l.namn} har inte längre något uppdrag i ${foreningNamn} och kan inte logga in till föreningen. Det ${l.namn.split(' ')[0]} har gjort finns kvar i loggen.`)
      } catch (err) { meddela(`Uppdraget kunde inte avslutas. ${felText(err)}`) }
      sluta()
      setVersion((v) => v + 1)
    }, angraMs())
    timers.current.set(nyckel, timer)
    meddela(`Uppdraget för ${l.namn} som ${rollnamn(l.roll).toLowerCase()} avslutas om ${angraTid()}. Sedan kan ${l.namn.split(' ')[0]} inte längre se föreningen.`, () => {
      const t = timers.current.get(nyckel)
      if (t === undefined) { meddela('Uppdraget är redan avslutat. Bjud in personen igen om det blev fel.'); return }
      clearTimeout(t); timers.current.delete(nyckel)
      sluta()
    })
  }

  const lank = ny ? inbjudanLank(ny.nyckel) : ''
  const mejl = ny ? `mailto:?subject=${encodeURIComponent(`Inbjudan till styrelsen i ${foreningNamn}`)}&body=${encodeURIComponent(
    `Hej\n\nDu är inbjuden som ${rollnamn(ny.roll).toLowerCase()} i styrelsen för ${foreningNamn} i Valv. Öppna länken för att tacka ja. Den gäller i 14 dagar och fungerar för en person.\n\n${lank}\n\nHälsningar\n${mig.namn}`)}` : ''
  const synliga = inbjudningar.filter((i) => !borttagna.has(i.id))

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('idag')} titel="Styrelsen"
        ingress={farBjuda ? 'Alla med ett pågående uppdrag i föreningen. Här bjuder du in nya ledamöter.' : 'Alla med ett pågående uppdrag i föreningen.'} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!ledamoter && !fel && <Skelett rader={3} />}
      {ledamoter && (
        <ul className="border-t border-line">
          {ledamoter.map((l) => (
            <li key={l.rollId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-4">
              <span className="min-w-40 flex-1 font-bold">{l.namn}{l.personId === mig.personId ? ' (du)' : ''}</span>
              <span className="text-muted">{rollnamn(l.roll)}{l.firmatecknare ? ', firmatecknare' : ''}</span>
              {farBjuda && l.personId !== mig.personId && (avslutas.has(l.rollId)
                ? <Markning>Avslutas</Markning>
                : <Knapp onClick={() => avsluta(l)}>Avsluta uppdraget</Knapp>)}
              {l.mandatTill && <span className="w-full text-help text-muted">Uppdraget gäller till {dag(l.mandatTill)}</span>}
            </li>
          ))}
        </ul>
      )}

      {ledamoter && farBjuda && (
        <section aria-labelledby="bjud-in" className="mt-10">
          <h2 id="bjud-in" className="text-h3">Bjud in en ny ledamot</h2>
          {ny ? (
            <div className="mt-4 rounded-[12px] border border-ink bg-card p-5" role="status">
              <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inbjudan som {rollnamn(ny.roll).toLowerCase()} är skapad</p>
              <p className="mt-2">Skicka länken till den du bjuder in. Den gäller i 14 dagar och fungerar för en person. Länken visas bara nu, så skicka eller kopiera den innan du lämnar sidan.</p>
              <p className="mt-3 break-all text-help">{lank}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Knapp variant="primar" onClick={() => kopiera(lank)}>Kopiera länken</Knapp>
                <a href={mejl} className="inline-flex min-h-12 items-center rounded-full border-2 border-ink px-5 font-bold">Skicka med e-post</a>
              </div>
              <div className="mt-4"><Knapp variant="lank" onClick={() => setNy(null)}>Bjud in en till</Knapp></div>
            </div>
          ) : (
            <form onSubmit={skapa} className="mt-4 space-y-5">
              <fieldset>
                <legend className="mb-3 font-bold">Vilket uppdrag ska personen ha?</legend>
                <div className="space-y-2">
                  {NYA_ROLLER.map((r) => (
                    <label key={r.id} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border bg-card p-4 ${roll === r.id ? 'border-ink' : 'border-kontroll'}`}>
                      <input type="radio" name="roll" value={r.id} checked={roll === r.id} onChange={() => setRoll(r.id)} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
                      <span>
                        <span className="block font-bold">{rollnamn(r.id)}</span>
                        <span className="block text-help text-muted">{r.hjalp}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Knapp variant="primar" type="submit" disabled={skapar}>{skapar ? 'Skapar inbjudan' : 'Skapa inbjudan'}</Knapp>
              <Etikett>Du får en länk att skicka. Den som öppnar den skriver sitt namn och sin e-post och loggar in med en kod. Firmatecknare hämtas från Bolagsverket och sätts inte här.</Etikett>
            </form>
          )}

          {synliga.length > 0 && (
            <div className="mt-10">
              <h3 className="font-bold">Inbjudningar som väntar</h3>
              <ul className="mt-3 border-t border-line">
                {synliga.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 border-b border-line py-4">
                    <span className="min-w-40 flex-1">
                      <span className="block font-bold">{rollnamn(i.roll)}</span>
                      <span className="text-help text-muted">{i.epost ? `Öppnad av ${i.epost}, som inte har tackat ja än.` : 'Ingen har öppnat länken än.'} Gäller till {datum(i.giltigTill)}.</span>
                    </span>
                    <Knapp onClick={() => ta(i)}>Dra tillbaka</Knapp>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {ledamoter && !farBjuda && (
        <div className="mt-8"><Etikett>Ordföranden och firmatecknarna bjuder in nya ledamöter.</Etikett></div>
      )}
      {ledamoter && farBjuda && (
        <div className="mt-6"><Etikett>Avsluta uppdraget för den som lämnar styrelsen. Behörigheten upphör direkt, och det personen har gjort finns kvar i loggen. Ditt eget uppdrag avslutas av den som tar över efter dig.</Etikett></div>
      )}
      <div className="mt-12 space-y-4">
        <Lankkort ikon="dokument" titel="Överlämning vid styrelsebyte" text="En sida att skriva ut till den nya styrelsen: vilka som sitter, det som väntar och hur de tar över." onClick={() => ga('overlamning')} />
        <Lankkort ikon="nyckel" titel="Abonnemang" text="Provperiod, beställning och faktura för Valv." onClick={() => ga('abonnemang')} />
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
      <p className="mt-3 text-help text-muted">Attestlistan visar varje faktura med vem som attesterade och när. Den öppnas i ett kalkylprogram. Filen med allt innehåller också styrelsen, leverantörerna, ärendena och loggen, så att ett annat system kan läsa in den.</p>
      {fel && <p role="alert" className="mt-4 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
    </section>
  )
}

/* ---------------------------------------------------------------- att tacka ja */

// Den inbjudna skriver namn och e-post, får en kod och tackar ja. Kontot skapas bara för en giltig inbjudan.
function LiveInbjudan({ nyckel }: { nyckel: string }) {
  const giltigForm = /^[0-9a-f]{64}$/.test(nyckel)
  const [info, setInfo] = useState<{ forening: string; roll: string; giltigTill: string } | null | undefined>(giltigForm ? undefined : null)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [harNamn, setHarNamn] = useState(false)
  const [steg, setSteg] = useState<'uppgifter' | 'kod'>('uppgifter')
  const [namn, setNamn] = useState('')
  const [epost, setEpost] = useState('')
  const [kod, setKod] = useState('')
  const [fel, setFel] = useState('')
  const [laddfel, setLaddfel] = useState('')
  const [arbetar, setArbetar] = useState(false)
  const [skickadIgen, setSkickadIgen] = useState(false)

  useEffect(() => {
    if (!giltigForm) return
    lasLankFranMejl()
      .then(async (lankfel) => {
        const [i, { data }] = await Promise.all([inbjudanInfo(nyckel), supabase.auth.getSession()])
        const mig = data.session ? await hamtaMig(data.session.user.id) : null
        if (!mig) { try { setNamn(localStorage.getItem(NAMN_NYCKEL) ?? '') } catch { /* utan lagring skriver man namnet igen */ } }
        setFel(lankfel); setHarNamn(!!mig); setSession(data.session); setInfo(i)
      })
      .catch((e) => setLaddfel(felText(e)))
  }, [nyckel, giltigForm])

  const tillbaka = location.origin + location.pathname + location.search
  const klar = () => {
    try { localStorage.removeItem(NAMN_NYCKEL) } catch { /* inget att städa */ }
    location.replace(location.pathname + '#idag')
  }
  const fortsatt = async (namnet: string | null) => {
    await tackaJa(nyckel, namnet)
    klar()
  }

  const skickaKod = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!namn.trim()) { setFel('Skriv ditt namn så som det ska stå i styrelselistan.'); return }
    setFel(''); setArbetar(true)
    try {
      await forberedKonto(nyckel, epost.trim())
      try { localStorage.setItem(NAMN_NYCKEL, namn.trim()) } catch { /* namnet frågas igen om länken i mejlet används */ }
      const { error } = await supabase.auth.signInWithOtp({ email: epost.trim(), options: { shouldCreateUser: false, emailRedirectTo: tillbaka } })
      if (error) throw new Fel('Valv kunde inte skicka en kod till den adressen just nu. Vänta en stund och försök igen.')
      setSteg('kod')
    } catch (err) { setFel(felText(err)) }
    setArbetar(false)
  }
  const loggaIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel(''); setArbetar(true)
    const { error } = await supabase.auth.verifyOtp({ email: epost.trim(), token: kod.replace(/\s/g, ''), type: 'email' })
    if (error) { setArbetar(false); setFel('Koden stämmer inte, eller så är den för gammal. Be om en ny kod.'); return }
    try { await fortsatt(namn.trim()) } catch (err) { setFel(felText(err)); setArbetar(false) }
  }
  const nyKod = async () => {
    setFel(''); setKod('')
    const { error } = await supabase.auth.signInWithOtp({ email: epost.trim(), options: { shouldCreateUser: false, emailRedirectTo: tillbaka } })
    setFel(error ? 'Valv kunde inte skicka ett nytt mejl just nu. Vänta en minut och försök igen.' : '')
    if (!error) setSkickadIgen(true)
  }
  const tackaJaInloggad = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!harNamn && !namn.trim()) { setFel('Skriv ditt namn så som det ska stå i styrelselistan.'); return }
    setFel(''); setArbetar(true)
    try { await fortsatt(harNamn ? null : namn.trim()) } catch (err) { setFel(felText(err)); setArbetar(false) }
  }

  if (laddfel) return <Ram><Sidhuvud titel="Inbjudan kunde inte öppnas" ingress={laddfel} /></Ram>
  if (info === null) {
    return (
      <Ram>
        <Sidhuvud titel="Inbjudan gäller inte längre" ingress="Länken är redan använd, har gått ut efter 14 dagar eller är tillbakadragen. Be den som bjöd in dig om en ny länk." />
      </Ram>
    )
  }
  if (info === undefined || session === undefined) return <Ram><Skelett rader={3} /></Ram>

  const falt = 'mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body'
  const felrad = fel && <p role="alert" className="mt-5 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>
  const namnfalt = (
    <label className="block">
      <span className="block font-bold">Ditt namn</span>
      <input required autoComplete="name" value={namn} onChange={(e) => setNamn(e.target.value)} className={falt} />
    </label>
  )

  return (
    <Ram>
      <div className="max-w-md">
        <Sidhuvud titel={`Välkommen till styrelsen i ${info.forening}`}
          ingress={`Du är inbjuden som ${rollnamn(info.roll).toLowerCase()}. Inbjudan gäller till ${datum(info.giltigTill)}.`} />
        {session ? (
          <form onSubmit={tackaJaInloggad} className="space-y-5">
            <p>Du är inloggad som <span className="font-bold">{session.user.email}</span>. När du tackar ja ser du föreningen direkt.</p>
            {!harNamn && namnfalt}
            <Knapp variant="primar" type="submit" full disabled={arbetar}>{arbetar ? 'Sparar' : 'Tacka ja'}</Knapp>
            <Knapp variant="lank" onClick={() => supabase.auth.signOut().then(() => location.reload())}>Det är inte jag. Logga ut</Knapp>
          </form>
        ) : steg === 'uppgifter' ? (
          <form onSubmit={skickaKod} className="space-y-5">
            {namnfalt}
            <label className="block">
              <span className="block font-bold">E-postadress</span>
              <input type="email" required autoComplete="email" value={epost} onChange={(e) => setEpost(e.target.value)} className={falt} />
              <span className="mt-2 block text-help text-muted">Du får ett mejl med en kod eller en länk. Kontrollera adressen noga: inbjudan låses till den, och det är den du loggar in med.</span>
            </label>
            <Knapp variant="primar" type="submit" full disabled={arbetar}>{arbetar ? 'Skickar koden' : 'Skicka kod'}</Knapp>
          </form>
        ) : (
          <form onSubmit={loggaIn} className="space-y-5">
            <p role="status">{skickadIgen ? 'Ett nytt mejl är skickat' : 'Mejlet är skickat'} till {epost.trim()}. Står det en kod i mejlet skriver du den här. Står det en länk klickar du på den och tackar ja på sidan som öppnas. Båda gäller i en timme.</p>
            <label className="block">
              <span className="block font-bold">Koden från e-posten</span>
              <input inputMode="numeric" autoComplete="one-time-code" required value={kod} onChange={(e) => setKod(e.target.value)}
                className={falt + ' tracking-[0.3em] tabular-nums'} />
            </label>
            <Knapp variant="primar" type="submit" full disabled={arbetar}>{arbetar ? 'Tackar ja' : 'Tacka ja'}</Knapp>
            <Knapp variant="lank" onClick={nyKod}>Skicka ett nytt mejl</Knapp>
          </form>
        )}
        {felrad}
        <div className="mt-8"><Etikett>Har du inte väntat dig den här inbjudan kan du låta bli att svara. Den slutar gälla av sig själv.</Etikett></div>
      </div>
    </Ram>
  )
}
