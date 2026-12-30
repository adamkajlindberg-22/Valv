import { useEffect, useRef, useState } from 'react'
import { Lgh, lgh } from './lgh'
import { horAvDig } from './Kontakt'
import { avbrytUppskjutet, skjutUpp, angraTid, Etikett, Ikon, Knapp, Kort, Markning, Punktlista, Sidhuvud, Skelett, useApp } from '../ui'
import { inklMoms, momsPa, PRISER, prisniva, SAMF_PRISER, VILLKOR_VERSION } from '../pris'
import {
  andraFakturauppgifter, angraRadering, angraUppsagning, arLasLage, begarRadering, bestall, sagUppAbonnemang, type Fakturauppgifter, hamtaArenden, hamtaAttestgrans, hamtaFakturor, hamtaStyrelsen,
  type Abonnemang, type Ledamot, type LiveArende, type LiveFaktura,
  hamtaAnsokningar, hamtaPlatser, hamtaAvtal, hamtaBeslut, lokalIdag, type LiveAvtal, type LiveBeslut, hamtaAret, hamtaVemBetalar, type Arsuppgift,
  BEHORIGHET, hamtaBehorigheter, hamtaBesiktningar, hamtaLan, hamtaNamn, type Behorighet, type BehorighetTyp, type Besiktning, type Lan,
} from './data'
import { pagar, periodText, SLAG, utanBesked, vantar as provas, type Ansokan } from './ansokan'
import { antalPlatser, har, kon, SLAGORDNING, vantarPaStyrelsen, type Allt as Platser } from './platser'
import type { BestallRatt } from './AbRuta'
import { FelRad } from './FelRad'
import { avtalKort, avtalsdag } from './hjalp'
import { dagIhop as dag, dagarText, dagarTill, datumIhop as datumMedAr, felText, kr, uppraknat } from './text'

// Abonnemanget: provperiod, beställning, faktura och läsläge. Läget räknas av databasen ur datumen,
// så att ingen behöver minnas något och ingen blir överraskad.

/* ---------------------------------------------------------------- sidan Abonnemang */

// Har abonnemanget tagit slut efter en uppsägning är föreningen tillbaka där den kan beställa på nytt.
const harSlutat = (ab: Abonnemang) => ab.lage === 'slut' && !!ab.uppsagd

function lageText(ab: Abonnemang): string {
  if (harSlutat(ab)) return `Föreningen sade upp Styrsam, och abonnemanget tog slut ${dag(ab.slutar ?? '')}. Styrsam är i läsläge. ${ab.raderas ? `Allt finns kvar till ${datumMedAr(ab.raderas)}` : 'Allt finns kvar'}, och ni kan beställa igen när ni vill.`
  // Uppsägningen syns överst så länge den gäller, så att alla i styrelsen vet.
  if (ab.uppsagd && (ab.lage === 'aktiv' || ab.lage === 'bestalld')) {
    const vem = `Uppsagt ${datumMedAr(ab.uppsagd.slice(0, 10))}${ab.uppsagdAv ? ` av ${ab.uppsagdAv}` : ''}.`
    return ab.slutar ? `${vem} Styrsam fungerar som vanligt till ${datumMedAr(ab.slutar)}.${ab.betaldTill && ab.slutar <= ab.betaldTill ? ' Ingen mer faktura kommer.' : ' En faktura till kommer, för året som börjar.'}`
      : `${vem} Fakturan för det första året kommer som vanligt, och Styrsam slutar när det året är slut.`
  }
  const n = dagarTill(ab.provTill)
  switch (ab.lage) {
    case 'prov': return `Ni provar Styrsam gratis till ${dag(ab.provTill)}, ${dagarText(Math.max(0, n))} kvar. Inget betalas om ni inte beställer.`
    case 'slut': return `Provperioden slutade ${dag(ab.provTill)}. Styrsam är i läsläge tills föreningen har beställt. Allt finns kvar${ab.raderas ? ` till ${datumMedAr(ab.raderas)}` : ''}.`
    case 'bestalld': return ab.betaldTill
      ? `Styrsam var betalt till ${dag(ab.betaldTill)}. Fakturan för nästa år kommer inom en vecka.`
      : `Beställt ${dag(ab.bestalld ?? '')}${ab.bestalldAv ? ` av ${ab.bestalldAv}` : ''}. Fakturan på ${kr(inklMoms(ab.prisPerAr ?? 0))} med moms kommer inom en vecka.`
    case 'fakturerad': return `Fakturan på ${kr(ab.fakturaBelopp ?? 0)} är skickad och förfaller ${dag(ab.fakturaForfaller ?? '')}.`
    case 'obetald': return `Fakturan på ${kr(ab.fakturaBelopp ?? 0)} förföll ${dag(ab.fakturaForfaller ?? '')}. Betala den så snart ni kan. Efter 60 dagar går Styrsam över till läsläge.`
    case 'last': return `Fakturan på ${kr(ab.fakturaBelopp ?? 0)} förföll ${dag(ab.fakturaForfaller ?? '')}. Styrsam är i läsläge tills den är betald.`
    case 'aktiv': return `Styrsam är betalt till ${datumMedAr(ab.betaldTill ?? '')}. Fakturan för nästa år kommer en månad innan dess.`
  }
}

type Utkast = { hushall: string; fakturaadress: string; leverans: 'peppol' | 'pdf'; mottagare: string; referens: string; beslut: string; godkant: boolean }
const FALT = 'mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body'

// Samma fält när föreningen beställer och när uppgifterna ändras.
function Fakturafalt({ u, satt }: { u: Fakturauppgifter; satt: (k: keyof Fakturauppgifter, v: string) => void }) {
  return (
    <>
      <label className="block">
        <span className="block font-bold">Fakturaadress</span>
        <textarea rows={3} required minLength={5} value={u.fakturaadress} onChange={(e) => satt('fakturaadress', e.target.value)} autoComplete="street-address"
          className="mt-2 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 py-3 text-body" />
        <span className="mt-2 block text-help text-muted">Samma adress som andra leverantörer skickar fakturor till. Står ofta på förvaltarens fakturor.</span>
      </label>
      <fieldset>
        <legend className="mb-3 font-bold">Hur ska fakturan komma?</legend>
        <div className="space-y-2">
          {([['pdf', 'Som PDF med e-post', 'Till kassören eller förvaltaren, som betalar den som vanligt.'],
             ['peppol', 'Som e-faktura', 'Om föreningen tar emot e-faktura. Adressen står hos banken eller förvaltaren.']] as const).map(([id, namn, hjalp]) => (
            <label key={id} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-card border bg-card p-4 ${u.leverans === id ? 'border-ink' : 'border-kontroll'}`}>
              <input type="radio" name="leverans" checked={u.leverans === id} onChange={() => satt('leverans', id)} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
              <span><span className="block font-bold">{namn}</span><span className="block text-help text-muted">{hjalp}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="block font-bold">{u.leverans === 'pdf' ? 'E-postadress för fakturan' : 'Adress för e-faktura'}</span>
        <input type={u.leverans === 'pdf' ? 'email' : 'text'} required value={u.mottagare} onChange={(e) => satt('mottagare', e.target.value)} className={FALT} />
        {u.leverans === 'peppol' && <span className="mt-2 block text-help text-muted">Ofta föreningens organisationsnummer med 0007: framför, till exempel 0007:7696001234.</span>}
      </label>
      <label className="block">
        <span className="block font-bold">Er referens <span className="font-normal text-muted">(frivilligt)</span></span>
        <input value={u.referens} onChange={(e) => satt('referens', e.target.value)} className={FALT} />
      </label>
    </>
  )
}
const fakturafel = (u: Fakturauppgifter) => [
  u.fakturaadress.trim().length < 5 && 'Skriv föreningens fakturaadress.',
  !u.mottagare.trim() ? (u.leverans === 'pdf' ? 'Skriv e-postadressen som fakturan ska skickas till.' : 'Skriv föreningens adress för e-faktura.')
    : u.leverans === 'pdf' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.mottagare.trim()) && 'Skriv en hel e-postadress för fakturan, till exempel namn@exempel.se.',
]

// Kassören eller förvaltaren byts, och då ska nästa faktura komma rätt.
function AndraFaktura({ ab, klar }: { ab: Abonnemang; klar: (text?: string) => void }) {
  const [u, setU] = useState<Fakturauppgifter>({ fakturaadress: ab.fakturaadress ?? '', leverans: ab.leverans ?? 'pdf', mottagare: ab.mottagare ?? '', referens: ab.referens ?? '' })
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const saknas = fakturafel(u).filter(Boolean)
    if (saknas.length) { setFel(saknas.join(' ')); return }
    setFel(''); setSparar(true)
    try { await andraFakturauppgifter(ab.foreningId, u); klar(ab.lage === 'fakturerad' || ab.lage === 'obetald' ? 'Uppgifterna är sparade. De gäller från nästa faktura, den som redan är skickad ändras inte.' : 'Uppgifterna är sparade. Nästa faktura kommer dit.') }
    catch (f) { setFel(`Uppgifterna sparades inte. ${felText(f)}`); setSparar(false) }
  }
  return (
    <form onSubmit={spara} noValidate className="mb-10 max-w-md space-y-6" data-test="andra-faktura">
      <h2 className="text-h3">Ändra fakturauppgifterna</h2>
      <Fakturafalt u={u} satt={(k, v) => setU((x) => ({ ...x, [k]: v }))} />
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara uppgifterna'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// Villkoren säger att föreningen kan säga upp inför varje nytt år. Då ska det gå att göra här, utan att leta efter ett nummer att ringa.
function SagUpp({ ab, bestallRatt, foreningNamn, klar }: { ab: Abonnemang; bestallRatt: BestallRatt; foreningNamn: string; klar: (text: string) => void }) {
  const [oppen, setOppen] = useState(false)
  const [beslut, setBeslut] = useState('')
  const [fel, setFel] = useState('')
  const [jobbar, setJobbar] = useState(false)
  // Samma regel som i databasen: senast en månad innan ett nytt år börjar.
  const enManadInnan = (d: string) => { const x = new Date(d + 'T12:00:00'), dagen = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() - 1); x.setDate(Math.min(dagen, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return x.toLocaleDateString('sv-SE') }
  const iTid = !!ab.betaldTill && enManadInnan(ab.betaldTill) >= lokalIdag()
  const aretEfter = ab.betaldTill ? `${Number(ab.betaldTill.slice(0, 4)) + 1}${ab.betaldTill.slice(4)}` : ''
  const gor = async (vad: () => Promise<string>) => {
    if (bestallRatt === 'beslut' && beslut.trim().length < 3) { setFel('Skriv vilket styrelsebeslut det bygger på.'); return }
    setFel(''); setJobbar(true)
    try { klar(await vad()); setOppen(false); setBeslut('') } catch (f) { setFel(felText(f)) }
    setJobbar(false)
  }
  const beslutsfalt = bestallRatt === 'beslut' && (
    <label className="block max-w-md">
      <span className="block font-bold">Styrelsebeslutet</span>
      <input value={beslut} onChange={(e) => setBeslut(e.target.value)} maxLength={200} className={FALT} />
      <span className="mt-2 block text-help text-muted">Till exempel: Styrelsemöte 12 januari 2027, paragraf 5.</span>
    </label>
  )
  return (
    <section aria-labelledby="saga-upp" className="mt-12 border-t border-line pt-8" data-test="saga-upp">
      <h2 id="saga-upp" className="text-h3">{ab.uppsagd ? 'Uppsägningen' : 'Säga upp Styrsam'}</h2>
      {ab.uppsagd ? (
        <div className="mt-2 max-w-prose space-y-4">
          <p>{ab.slutar ? `Till ${datumMedAr(ab.slutar)} kan ni ändra er. Då fortsätter abonnemanget som om det aldrig hade sagts upp.` : 'Ni kan ändra er tills det första året är slut. Då fortsätter abonnemanget som om det aldrig hade sagts upp.'} Efter det kan ni läsa och ta ut allt, men inte lägga till något nytt.</p>
          {beslutsfalt}
          <FelRad text={fel} />
          <Knapp disabled={jobbar} onClick={() => gor(async () => { await angraUppsagning(ab.foreningId, beslut); return 'Uppsägningen är tillbakatagen. Abonnemanget fortsätter som förut.' })}>{jobbar ? 'Sparar' : 'Ta tillbaka uppsägningen'}</Knapp>
        </div>
      ) : (
        <div className="mt-2 max-w-prose space-y-4">
          <p>Ni kan säga upp inför varje nytt år, senast en månad innan det börjar. {!ab.betaldTill ? 'Säger ni upp nu gäller det första året ut.'
            : iTid ? `Säger ni upp nu slutar Styrsam ${datumMedAr(ab.betaldTill)}.` : `Det nya året börjar om mindre än en månad, så säger ni upp nu slutar Styrsam ${datumMedAr(aretEfter)}.`}</p>
          {oppen && (
            <>
              <p>Ta gärna ut föreningens uppgifter först, under Meny, Föreningen. De finns kvar att läsa och ta ut i tolv månader efteråt, utan kostnad.</p>
              {beslutsfalt}
            </>
          )}
          <FelRad text={fel} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {oppen
              ? <><Knapp variant="fara" disabled={jobbar} onClick={() => gor(async () => { const d = await sagUppAbonnemang(ab.foreningId, beslut); return d ? `Styrsam för ${foreningNamn} är uppsagt och slutar ${datumMedAr(d)}.` : `Styrsam för ${foreningNamn} är uppsagt och slutar när det första året är slut.` })}>{jobbar ? 'Sparar' : `Säg upp Styrsam för ${foreningNamn}`}</Knapp>
                <Knapp variant="lank" onClick={() => { setOppen(false); setFel('') }}>Avbryt</Knapp></>
              : <Knapp onClick={() => setOppen(true)}>Säg upp</Knapp>}
          </div>
        </div>
      )}
    </section>
  )
}

// Allt om föreningen raderas på begäran, tidigast om en månad. Alla i styrelsen får veta det, och vem som helst av de ordinarie kan stoppa det.
function RaderaAllt({ ab, bestallRatt, foreningNamn, klar }: { ab: Abonnemang; bestallRatt: BestallRatt; foreningNamn: string; klar: (text: string) => void }) {
  const { ga } = useApp()
  const [oppen, setOppen] = useState(false)
  const [beslut, setBeslut] = useState('')
  const [fel, setFel] = useState('')
  const [jobbar, setJobbar] = useState(false)
  const gor = async (vad: () => Promise<string>) => {
    setFel(''); setJobbar(true)
    try { klar(await vad()); setOppen(false); setBeslut('') } catch (f) { setFel(felText(f)) }
    setJobbar(false)
  }
  const begar = () => {
    if (bestallRatt === 'beslut' && beslut.trim().length < 3) { setFel('Skriv vilket styrelsebeslut det bygger på.'); return }
    void gor(async () => { const d = await begarRadering(ab.foreningId, beslut); return `Allt om ${foreningNamn} raderas tidigast ${datumMedAr(d)}. Till dess kan ni ta tillbaka begäran.` })
  }
  return (
    <section aria-labelledby="radera-allt" className="mt-12 border-t border-line pt-8" data-test="radera-allt">
      <h2 id="radera-allt" className="text-h3">{ab.raderingBegard ? 'Allt ska raderas' : 'När Styrsam har slutat'}</h2>
      <div className="mt-2 max-w-prose space-y-4">
        {ab.raderingBegard ? (
          <>
            <p>{ab.raderingBegardAv ?? 'Någon i styrelsen'} begärde {datumMedAr(ab.raderingBegard.slice(0, 10))} att allt om {foreningNamn} raderas. Det sker tidigast {datumMedAr(ab.raderas ?? '')}. Ladda ner det ni vill spara innan dess. Sedan går inget att få tillbaka.</p>
            <FelRad text={fel} />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Knapp variant="primar" disabled={jobbar} onClick={() => gor(async () => { await angraRadering(ab.foreningId); return 'Begäran är tillbakatagen. Ingenting raderas.' })}>{jobbar ? 'Sparar' : 'Ta tillbaka begäran'}</Knapp>
              <Knapp variant="lank" onClick={() => ga('foreningen')}>Ladda ner uppgifterna</Knapp>
            </div>
          </>
        ) : (
          <>
            <p>{ab.raderas ? `Ni kan läsa och ta ut allt till ${datumMedAr(ab.raderas)}. Sedan raderas uppgifterna. Alla i styrelsen får ett mejl en månad innan.`
              : 'Efteråt kan ni läsa och ta ut allt i tolv månader. Sedan raderas uppgifterna, och alla i styrelsen får ett mejl en månad innan.'} Vill ni att det sker tidigare kan ni begära det.</p>
            {oppen && (
              <>
                <p>Fakturor, protokoll, ärenden, avtal och dokument raderas för gott efter en månad. Alla i styrelsen får veta det, och till dess kan vem som helst av de ordinarie ledamöterna ta tillbaka begäran. Fakturorna och attesterna ska sparas i sju år, så ladda ner dem först.</p>
                {bestallRatt === 'beslut' && (
                  <label className="block max-w-md">
                    <span className="block font-bold">Styrelsebeslutet</span>
                    <input value={beslut} onChange={(e) => setBeslut(e.target.value)} maxLength={200} className={FALT} />
                    <span className="mt-2 block text-help text-muted">Till exempel: Styrelsemöte 12 januari 2027, paragraf 5.</span>
                  </label>
                )}
              </>
            )}
            <FelRad text={fel} />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {oppen
                ? <><Knapp variant="fara" disabled={jobbar} onClick={begar}>{jobbar ? 'Sparar' : `Begär att allt om ${foreningNamn} raderas`}</Knapp>
                  <Knapp variant="lank" onClick={() => { setOppen(false); setFel('') }}>Avbryt</Knapp></>
                : <Knapp onClick={() => setOppen(true)}>Begär att allt raderas</Knapp>}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

export function AbonnemangSida({ ab, bestallRatt, foreningNamn, uppdatera }: { ab: Abonnemang | null; bestallRatt: BestallRatt; foreningNamn: string; uppdatera: () => void }) {
  const farBestalla = bestallRatt !== 'nej'
  const { ga, meddela, meddelaFel } = useApp()
  const [u, setU] = useState<Utkast>({ hushall: '', fakturaadress: '', leverans: 'pdf', mottagare: '', referens: '', beslut: '', godkant: false })
  const [fel, setFel] = useState('')
  const [skickar, setSkickar] = useState(false)
  const [andrar, setAndrar] = useState(false)
  const timer = useRef<number | null>(null)
  // Beställningen skickas även om man lämnar sidan under ångra-tiden, som allt annat i Styrsam.
  const kvar = useRef(true)
  useEffect(() => { kvar.current = true; return () => { kvar.current = false } }, [])

  if (!ab) return <Skelett rader={3} />
  const hushall = Number(u.hushall)
  const giltigt = Number.isInteger(hushall) && hushall >= 1 && hushall <= 10000
  const niva = giltigt ? prisniva(ab.typ, hushall) : null
  const harBestallt = ab.bestalld !== null && !harSlutat(ab)
  const er = harBestallt && ab.hushall ? prisniva(ab.typ, ab.hushall) : niva
  const satt = (k: keyof Utkast, v: string | boolean) => setU((x) => ({ ...x, [k]: v }))

  const skicka = (e: React.FormEvent) => {
    e.preventDefault()
    // Allt som saknas sägs på en gång, så att man inte behöver trycka flera gånger.
    const saknas = [
      !giltigt && `Skriv hur många ${ab.typ === 'samfallighet' ? 'fastigheter' : 'hushåll'} föreningen har, med siffror.`,
      ...fakturafel(u),
      bestallRatt === 'beslut' && u.beslut.trim().length < 3 && 'Skriv vilket styrelsebeslut beställningen bygger på.',
      !u.godkant && 'Kryssa i att du godkänner villkoren och biträdesavtalet för styrelsens räkning.',
    ].filter(Boolean)
    if (saknas.length > 0) { setFel(saknas.join(' ')); return }
    setFel(''); setSkickar(true)
    timer.current = skjutUpp(async () => {
      timer.current = null
      try {
        const pris = await bestall(ab.foreningId, { hushall, fakturaadress: u.fakturaadress, leverans: u.leverans, mottagare: u.mottagare, referens: u.referens, villkorVersion: VILLKOR_VERSION, beslut: u.beslut })
        meddela(`Beställningen är gjord. Fakturan på ${kr(inklMoms(pris))} med moms kommer till ${u.mottagare.trim()} inom en vecka. Styrsam fungerar som vanligt under tiden.`)
        uppdatera()
      } catch (err) {
        if (kvar.current) setFel(`Beställningen kunde inte sparas. ${felText(err)}`)
        else meddelaFel(`Beställningen kunde inte sparas. ${felText(err)}`)
      }
      if (kvar.current) setSkickar(false)
    })
    meddela(`Beställningen av Styrsam för ${foreningNamn} skickas om ${angraTid()}.`, () => {
      if (timer.current === null) { meddela(`Beställningen är redan skickad.${horAvDig('om det blev fel')}`); return false }
      avbrytUppskjutet(timer.current); timer.current = null; setSkickar(false)
    })
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('foreningen')} titel="Abonnemang" ingress={lageText(ab)} />

      {harBestallt && (
        <dl className="mb-10 grid gap-x-6 gap-y-0 [&>dd+dt]:mt-3 border-t border-line pt-5 sm:grid-cols-[auto_1fr] sm:gap-y-3 sm:[&>dd+dt]:mt-0">
          <dt className="text-muted">{ab.typ === 'samfallighet' ? 'Antal fastigheter' : 'Antal hushåll'}</dt><dd className="font-bold">{ab.hushall}</dd>
          <dt className="text-muted">Pris per år</dt><dd className="font-bold">{kr(inklMoms(ab.prisPerAr ?? 0))} med moms ({kr(ab.prisPerAr ?? 0)} utan moms)</dd>
          <dt className="text-muted">Fakturan skickas</dt><dd className="font-bold">{ab.leverans === 'peppol' ? 'Som e-faktura till ' : 'Som pdf till '}{ab.mottagare}</dd>
          <dt className="text-muted">Fakturaadress</dt><dd className="whitespace-pre-line font-bold">{ab.fakturaadress}</dd>
          {ab.bestalldAv && <><dt className="text-muted">Beställt av</dt><dd className="font-bold">{ab.bestalldAv}, {dag(ab.bestalld ?? '')}</dd></>}
          {ab.referens && <><dt className="text-muted">Er referens</dt><dd className="font-bold">{ab.referens}</dd></>}
          {ab.bestalltEnligt && <><dt className="text-muted">Enligt beslut</dt><dd className="font-bold">{ab.bestalltEnligt}</dd></>}
        </dl>
      )}
      {harBestallt && farBestalla && (andrar
        ? <AndraFaktura ab={ab} klar={(text) => { setAndrar(false); if (text) { meddela(text); uppdatera() } }} />
        : <div className="-mt-4 mb-10"><Knapp onClick={() => setAndrar(true)}>Ändra fakturauppgifterna</Knapp></div>)}

      <section aria-labelledby="priser">
        <h2 id="priser" className="text-h3">Pris per år</h2>
        <p className="mt-1 text-help text-muted">Så mycket blir fakturan, med 25 procent moms. Ett år i taget, med en faktura i förskott. Antalet kontrolleras bara när året förnyas.</p>
        <ul className="mt-4 ark">
          {(ab.typ === 'samfallighet' ? SAMF_PRISER : PRISER).map((p) => (
            <li key={p.text} className={`flex items-baseline justify-between gap-4 ${er === p ? 'font-bold' : ''}`}>
              <span className="min-w-0 flex-1">{p.text}{er === p ? ' (er förening)' : ''}</span>
              <span className="text-right tabular-nums sm:shrink-0">{kr(inklMoms(p.exklMoms))}<span className="block text-help font-normal text-muted">{kr(p.exklMoms)} utan moms</span></span>
            </li>
          ))}
        </ul>
      </section>

      {!harBestallt && farBestalla && (
        <section aria-labelledby="bestall" className="mt-12">
          <h2 id="bestall" className="text-h3">Beställ Styrsam</h2>
          <p className="mt-1 max-w-prose">Du beställer för styrelsens räkning. Föreningen får en faktura för ett år i taget. Ni kan säga upp Styrsam inför varje nytt år.</p>
          <form onSubmit={skicka} noValidate className="mt-6 max-w-md space-y-6">
            <label className="block">
              <span className="block font-bold">{ab.typ === 'samfallighet' ? 'Antal fastigheter i samfälligheten' : 'Antal hushåll i föreningen'}</span>
              <input inputMode="numeric" required value={u.hushall} onChange={(e) => satt('hushall', e.target.value.replace(/[^0-9]/g, ''))} className={FALT} />
              <span aria-live="polite" className="mt-2 block text-help text-muted">
                {niva ? `Fakturan blir ${kr(inklMoms(niva.exklMoms))} per år: ${kr(niva.exklMoms)} plus ${kr(momsPa(niva.exklMoms))} i moms.` : 'Priset visas när du har skrivit antalet.'}
              </span>
            </label>
            <Fakturafalt u={u} satt={satt} />

            {bestallRatt === 'beslut' && (
              <label className="block">
                <span className="block font-bold">Styrelsebeslutet om att beställa</span>
                <input required minLength={3} value={u.beslut} onChange={(e) => satt('beslut', e.target.value)} maxLength={200} className={FALT} />
                <span className="mt-2 block text-help text-muted">Till exempel: Styrelsemöte 12 januari 2027, paragraf 5. Ordföranden eller en firmatecknare kan beställa utan att skriva det här.</span>
              </label>
            )}
            <div className="kort rounded-card border border-line bg-card p-5">
              <p className="font-bold">Det viktigaste i villkoren</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Ett år i taget, med en faktura i förskott. 30 dagar att betala.</li>
                <li>Ni kan säga upp Styrsam inför varje nytt år.</li>
                <li>Uppgifterna tillhör föreningen och kan alltid tas ut, utan kostnad.</li>
                <li>Slutar Styrsam får föreningen besked minst sex månader i förväg.</li>
                <li>Styrsam är ett verktyg för styrelsens arbete. Styrsam flyttar inga pengar och ersätter inte revisorn.</li>
              </ul>
              <p className="mt-3 text-help">
                <a href="../villkor/" target="_blank" rel="noopener" className="font-bold underline underline-offset-4">Läs hela villkoren</a>
                {' och '}
                <a href="../bitradesavtal/" target="_blank" rel="noopener" className="font-bold underline underline-offset-4">biträdesavtalet</a>
                . Båda öppnas i en ny flik.
              </p>
            </div>
            <label className="flex min-h-14 cursor-pointer items-start gap-3">
              <input type="checkbox" required checked={u.godkant} onChange={(e) => satt('godkant', e.target.checked)} className="mt-1 size-6 shrink-0 accent-[var(--c-ink)]" />
              <span>Jag godkänner villkoren och biträdesavtalet för styrelsens räkning i {foreningNamn}.</span>
            </label>
            <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Beställningen skickas' : 'Beställ Styrsam'}</Knapp>
            <Etikett>Styrsam sparar att du godkände villkoren, när du gjorde det och vilken version det var. Det syns för hela styrelsen här.</Etikett>
          </form>
          {fel && <p role="alert" className="mt-5 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
        </section>
      )}

      {harBestallt && farBestalla && <SagUpp ab={ab} bestallRatt={bestallRatt} foreningNamn={foreningNamn} klar={(text) => { meddela(text); uppdatera() }} />}

      {farBestalla && (ab.raderingBegard || ab.uppsagd || ab.lage === 'prov' || arLasLage(ab.lage)) && <RaderaAllt ab={ab} bestallRatt={bestallRatt} foreningNamn={foreningNamn} klar={(text) => { meddela(text); uppdatera() }} />}

      {!harBestallt && !farBestalla && (
        <div className="mt-10"><Etikett>En ordinarie ledamot i styrelsen beställer Styrsam för styrelsens räkning.</Etikett></div>
      )}
      {!harBestallt && !harSlutat(ab) && (
        <p className="mt-10 max-w-prose text-help text-muted">Vill ni inte fortsätta behöver ni inte göra något. Efter provperioden kan ni läsa och ta ut allt i tolv månader, men inte lägga till något nytt.</p>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- överlämning vid styrelsebyte */

// En sida att skriva ut när styrelsen byts: vilka som sitter, det som väntar och hur den nya styrelsen tar över.
export function Overlamning({ foreningId, foreningNamn, ab }: { foreningId: string; foreningNamn: string; ab: Abonnemang | null }) {
  const { ga } = useApp()
  const [d, setD] = useState<{ styrelsen: Ledamot[]; fakturor: LiveFaktura[]; arenden: LiveArende[]; grans: number; beslut: LiveBeslut[]; avtal: LiveAvtal[]; aret: Arsuppgift[]; sjalv: boolean | null; ans: Ansokan[]; pl: Platser; beh: Behorighet[]; namn: Record<string, string>; lan: Lan[]; bes: Besiktning[] } | null>(null)
  const [fel, setFel] = useState('')
  const [forsok, setForsok] = useState(0)
  // Den här sidan skrivs ut och lämnas över. Går något inte att hämta visas ingenting, i stället för en lista där något saknas utan att det syns.
  useEffect(() => {
    let borta = false
    setFel('')
    Promise.all([hamtaStyrelsen(foreningId), hamtaFakturor(foreningId), hamtaArenden(foreningId), hamtaAttestgrans(foreningId),
      hamtaBeslut(foreningId), hamtaAvtal(foreningId), hamtaAret(foreningId), hamtaVemBetalar(foreningId), hamtaAnsokningar(foreningId), hamtaPlatser(foreningId),
      hamtaBehorigheter(foreningId), hamtaLan(foreningId), hamtaBesiktningar(foreningId)])
      .then(async ([styrelsen, fakturor, arenden, grans, beslut, avtal, aret, sjalv, ans, pl, allaBeh, lan, bes]) => {
        const beh = allaBeh.filter((b) => !b.borttagen)
        const namn = await hamtaNamn([...new Set(beh.map((b) => b.personId))])
        if (!borta) setD({ styrelsen, fakturor, arenden, grans, beslut, avtal, aret, sjalv, ans, pl, beh, namn, lan, bes })
      }).catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, forsok])
  const idag = lokalIdag()
  const vantar = d?.fakturor.filter((f) => f.status !== 'attesterad') ?? []
  const sparrade = vantar.filter((f) => f.status === 'sparrad').length
  // Attesterade fakturor som ingen har markerat som betalda. Visas bara när styrelsen betalar själv.
  const obetalda = d?.sjalv === true ? d.fakturor.filter((f) => f.status === 'attesterad' && !f.betald && !f.blockerad) : []
  // Det som kommer tillbaka varje år och infaller inom ett år, så att den nya styrelsen ser hela året.
  const aret = d?.aret.filter((u) => dagarTill(u.datum) <= 365) ?? []
  // En ansökan står en gång, som ansökan och inte också som ärende.
  const ansokningar = d?.ans.filter((x) => provas(x) || utanBesked(x)) ?? []
  const tillstand = d?.ans.filter((x) => pagar(x) && !utanBesked(x)).sort((x, y) => (x.till ?? '9').localeCompare(y.till ?? '9')) ?? []
  const platsslag = SLAGORDNING.filter((s) => d?.pl.platser.some((p) => p.slag === s)), platsvantar = d?.pl ? vantarPaStyrelsen(d.pl, idag).length : 0
  const vanliga = d?.arenden.filter((a) => !ansokningar.some((x) => x.arendeId === a.id)) ?? []
  const obesvarade = vanliga.filter((a) => a.vantar)
  const besvarade = vanliga.filter((a) => !a.vantar && !tillstand.some((x) => x.arendeId === a.id))
  // Avtal som ska sägas upp inom ett år, så att den nya styrelsen hinner.
  const inomAret = (dagen: string | null) => !!dagen && dagen >= idag && dagarTill(dagen) <= 365
  const lan = d?.lan.filter((l) => inomAret(l.bundenTill)) ?? []
  // En besiktning som redan borde vara gjord är viktigast av alla.
  const besiktningar = d?.bes.filter((b) => b.nasta && dagarTill(b.nasta) <= 365).sort((a, b) => a.nasta!.localeCompare(b.nasta!)) ?? []
  const avtal = d?.avtal.filter((a) => { const n = avtalsdag(a); return !!n && dagarTill(n) >= 0 && dagarTill(n) <= 365 }) ?? []

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('foreningen')} titel={`Överlämning i ${foreningNamn}`}
        ingress={`Till den nya styrelsen. Uppgifterna gäller ${datumMedAr(idag)}. Allt här finns också i Styrsam, och det som ändras efter i dag syns bara där.`} />
      {fel && <Kort ton="varning"><p className="font-bold">Överlämningen gick inte att hämta</p><p className="mt-1">{fel}</p><div className="mt-4"><Knapp onClick={() => setForsok((n) => n + 1)}>Försök igen</Knapp></div></Kort>}
      {!d && !fel && <Skelett rader={4} />}
      {d && (
        <div className="space-y-10">
          <section aria-labelledby="o-styrelsen">
            <h2 id="o-styrelsen" className="text-h3">Styrelsen i dag</h2>
            <ul className="mt-3 ark">
              {d.styrelsen.map((l) => (
                <li key={l.rollId} className="flex flex-wrap gap-x-3">
                  <span className="min-w-40 flex-1 font-bold">{l.namn}</span>
                  <span className="text-muted">{({ ordforande: 'Ordförande', sekreterare: 'Sekreterare', kassor: 'Kassör', suppleant: 'Suppleant', revisor: 'Revisor', forvaltare: 'Förvaltare', valberedning: 'Valberedning' } as Record<string, string>)[l.roll] ?? 'Ledamot'}{l.firmatecknare ? ', firmatecknare' : ''}{l.mandatTill ? `, till ${dag(l.mandatTill)}` : ''}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="o-vantar">
            <h2 id="o-vantar" className="text-h3">Det som väntar</h2>
            <p className="mt-2">{vantar.length === 0 ? 'Inga fakturor väntar på attest.' : `${vantar.length === 1 ? 'En faktura är' : `${vantar.length} fakturor är`} inte attesterad${vantar.length === 1 ? '' : 'e'} än${sparrade ? `, och ${sparrade === vantar.length ? (sparrade === 1 ? 'den är spärrad' : 'alla är spärrade') : sparrade === 1 ? 'en av dem är spärrad' : `${sparrade} av dem är spärrade`}` : ''}:`}</p>
            {vantar.length > 0 && (
              <Punktlista rader={vantar} resten="Fakturor" rad={(f) => <>{f.leverantor}, {kr(f.belopp)}, förfaller {dag(f.forfaller)}{f.status === 'sparrad' ? '. Spärrad' : ''}</>} />
            )}
            {obetalda.length > 0 && (
              <>
                <p className="mt-4">{obetalda.length === 1 ? 'En attesterad faktura är inte markerad som betald:' : `${obetalda.length} attesterade fakturor är inte markerade som betalda:`}</p>
                <Punktlista rader={obetalda} resten="Fakturor, Att betala" rad={(f) => <>{f.leverantor}, {kr(f.belopp)}, förfaller {dag(f.forfaller)}</>} />
              </>
            )}
            <p className="mt-4">{obesvarade.length === 0 ? 'Inga medlemmar väntar på svar.' : `${obesvarade.length === 1 ? 'Ett ärende' : `${obesvarade.length} ärenden`} från medlemmarna väntar på svar:`}</p>
            {obesvarade.length > 0 && (
              <Punktlista rader={obesvarade} resten="Ärenden" rad={(a) => <>{a.rubrik}, kom in {dag(a.skapad)}</>} />
            )}
            {besvarade.length > 0 && (
              <>
                <p className="mt-4">{besvarade.length === 1 ? 'Ett ärende är besvarat men inte avslutat:' : `${besvarade.length} ärenden är besvarade men inte avslutade:`}</p>
                <Punktlista rader={besvarade} resten="Ärenden" rad={(a) => <>{a.rubrik}{a.besvarad ? `, besvarat ${dag(a.besvarad)}` : ''}</>} />
              </>
            )}
            {ansokningar.length > 0 && (
              <>
                <p className="mt-4">{ansokningar.length === 1 ? 'En ansökan väntar på styrelsen:' : `${ansokningar.length} ansökningar väntar på styrelsen:`}</p>
                <Punktlista rader={ansokningar} resten="Ansökningar" rad={(x) => <>{SLAG[x.slag].namn}, {lgh(x.lagenhet)}, {x.sokande}. {utanBesked(x) ? 'Beslutet är fattat men beskedet är inte lämnat' : `Kom in ${dag(x.skapad)}`}</>} />
              </>
            )}
            {d.beslut.length > 0 && (
              <>
                <p className="mt-4">{d.beslut.length === 1 ? 'Ett beslut ska följas upp:' : `${d.beslut.length} beslut ska följas upp:`}</p>
                <Punktlista rader={d.beslut} resten="Beslut att följa upp" rad={(b) => <>{b.text}{b.uppfoljning ? `, följs upp ${dag(b.uppfoljning)}` : ''}</>} />
              </>
            )}
            {avtal.length > 0 && (
              <>
                <p className="mt-4">{avtal.length === 1 ? 'Ett avtal ska sägas upp eller förlängas inom ett år:' : `${avtal.length} avtal ska sägas upp eller förlängas inom ett år:`}</p>
                <Punktlista rader={avtal} resten="Dokument och avtal" rad={(a) => <>{a.motpart}, {avtalKort(a)}</>} />
              </>
            )}
            {lan.length > 0 && (
              <>
                <p className="mt-4">{lan.length === 1 ? 'Räntan på ett lån ska förhandlas inom ett år:' : `Räntan på ${lan.length} lån ska förhandlas inom ett år:`}</p>
                <Punktlista rader={lan} resten="Föreningens lån" rad={(l) => <>{l.namn}, {kr(l.belopp)}, bunden till {dag(l.bundenTill!)}</>} />
              </>
            )}
            {besiktningar.length > 0 && (
              <>
                <p className="mt-4">{besiktningar.length === 1 ? 'En besiktning ska göras inom ett år:' : `${besiktningar.length} besiktningar ska göras inom ett år:`}</p>
                <Punktlista rader={besiktningar} resten="Husets besiktningar" rad={(b) => <>{b.namn}, {b.nasta! < idag ? `skulle ha gjorts ${dag(b.nasta!)}` : `senast ${dag(b.nasta!)}`}</>} />
              </>
            )}
          </section>

          <section aria-labelledby="o-behorigheter" data-test="overlamning-behorigheter">
            <h2 id="o-behorigheter" className="text-h3">Bank, nycklar och andra behörigheter</h2>
            {d.beh.length === 0
              ? <p className="mt-2 max-w-prose">Ingenting är inskrivet i Styrsam. Gå igenom vem som kan betala från kontot, har kort, nycklar eller inloggning hos förvaltaren, så att det inte ligger kvar hos någon som har slutat. Listan finns under Meny, Behörigheter.</p>
              : (
                <>
                  <p className="mt-2 max-w-prose">De här behörigheterna ligger utanför Styrsam. Ändra dem hos banken, förvaltaren och låsfirman när någon slutar, och bocka av dem under Meny, Behörigheter.</p>
                  <ul className="mt-3 ark">
                    {(Object.keys(BEHORIGHET) as BehorighetTyp[]).filter((t) => d.beh.some((b) => b.typ === t)).map((t) => (
                      <li key={t} className="flex flex-wrap gap-x-3">
                        <span className="min-w-40 flex-1 font-bold">{BEHORIGHET[t]}</span>
                        <span className="text-muted">{uppraknat(d.beh.filter((b) => b.typ === t).map((b) => {
                          const mer = [b.beskrivning, !d.styrelsen.some((l) => l.personId === b.personId) && 'har inget uppdrag längre'].filter(Boolean).join(', ')
                          return `${d.namn[b.personId] ?? 'En tidigare ledamot'}${mer ? ` (${mer})` : ''}`
                        }))}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
          </section>

          {tillstand.length > 0 && (
            <section aria-labelledby="o-tillstand" data-test="overlamning-tillstand">
              <h2 id="o-tillstand" className="text-h3">Lägenheter med tillstånd</h2>
              <p className="mt-2">Styrelsen har sagt ja till det här, och det pågår eller ska börja. Villkoren står under Meny, Ansökningar.</p>
              <ul className="mt-3 ark">
                {tillstand.map((x) => (
                  <li key={x.id} className="flex flex-wrap gap-x-3">
                    <span className="min-w-40 flex-1">{Lgh(x.lagenhet)}, {SLAG[x.slag].namn.toLowerCase()}</span>
                    <span className="text-muted">{periodText(x, idag).replace(/\.$/, '')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {platsslag.length > 0 && (
            <section aria-labelledby="o-platser" data-test="overlamning-platser">
              <h2 id="o-platser" className="text-h3">Platser och kö</h2>
              <p className="mt-2">Vem som har varje plats, kön och reglerna står under Meny, Platser och kö.{platsvantar > 0 && ` ${platsvantar === 1 ? 'En plats väntar' : `${platsvantar} platser väntar`} på att styrelsen gör något.`}</p>
              <ul className="mt-3 ark">
                {platsslag.map((s) => { const l = d.pl.platser.filter((p) => p.slag === s), lediga = l.filter((p) => !har(p.id, d.pl.innehav, idag)).length, ko = kon(s, d.pl.ko).length; return (
                  <li key={s} className="flex flex-wrap gap-x-3">
                    <span className="min-w-40 flex-1">{antalPlatser(s, l.length)}</span>
                    <span className="text-muted">{lediga === 0 ? 'ingen ledig' : lediga === 1 ? 'en ledig' : `${lediga} lediga`}, {ko === 0 ? 'ingen i kö' : ko === 1 ? 'en i kö' : `${ko} i kö`}</span>
                  </li>) })}
              </ul>
            </section>
          )}

          {aret.length > 0 && (
            <section aria-labelledby="o-aret">
              <h2 id="o-aret" className="text-h3">Årets uppgifter</h2>
              <p className="mt-2">Det här har styrelsen lagt in som återkommande uppgifter. Listan finns under Meny, Årets uppgifter.</p>
              <ul className="mt-3 ark">
                {aret.map((u) => (
                  <li key={u.id} className="flex flex-wrap gap-x-3">
                    <span className="min-w-40 flex-1">{u.text}</span>
                    <span className="text-muted">{dagarTill(u.datum) < 0 ? `skulle ha gjorts ${dag(u.datum)}` : dag(u.datum)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="o-sa">
            <h2 id="o-sa" className="text-h3">Så tar den nya styrelsen över</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-6">
              <li>Ordföranden eller en firmatecknare bjuder in de nya ledamöterna under Styrelsen. Var och en tackar ja med sin egen e-post.</li>
              <li>Ordföranden eller en firmatecknare avslutar de avgående ledamöternas uppdrag under Styrelsen. Då upphör deras behörighet direkt. Det de har gjort finns kvar i loggen.</li>
              <li>Attestgränsen är {kr(d.grans)}. Den gäller tills styrelsen beslutar en ny.</li>
              <li>Anmäl den nya styrelsen till {ab?.typ === 'samfallighet' ? 'Lantmäteriet' : 'Bolagsverket'}, så att firmatecknarna stämmer där också. Kryssa för dem under Styrelsen när registreringen är klar.</li>
              <li>Allt om föreningen kan laddas ner under Meny, Föreningen, i Ta ut föreningens uppgifter. Spara en kopia vid varje styrelsebyte.</li>
            </ol>
          </section>

          {ab && (
            <section aria-labelledby="o-ab">
              <h2 id="o-ab" className="text-h3">Abonnemanget</h2>
              <p className="mt-2">{lageText(ab)}</p>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <Knapp variant="primar" onClick={() => window.print()}>Skriv ut överlämningen</Knapp>
            <Markning>Innehåller namn. Lämna den bara till den nya styrelsen.</Markning>
          </div>
        </div>
      )}
    </div>
  )
}
