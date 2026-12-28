import { useEffect, useRef, useState } from 'react'
import { horAvDig } from './Kontakt'
import { avbrytUppskjutet, skjutUpp, angraTid, Etikett, Ikon, Knapp, Kort, Markning, Punktlista, Sidhuvud, Skelett, useApp } from '../ui'
import { inklMoms, momsPa, PRISER, prisniva, SAMF_PRISER, VILLKOR_VERSION } from '../pris'
import {
  arLasLage, bestall, iRespit, hamtaArenden, hamtaAttestgrans, hamtaFakturor, hamtaStyrelsen,
  type Abonnemang, type Ledamot, type LiveArende, type LiveFaktura,
  hamtaAnsokningar, hamtaPlatser, hamtaAvtal, hamtaBeslut, lokalIdag, type LiveAvtal, type LiveBeslut, hamtaAret, hamtaVemBetalar, type Arsuppgift,
} from './data'
import { pagar, periodText, SLAG, utanBesked, vantar as provas, type Ansokan } from './ansokan'
import { antalPlatser, har, kon, SLAGORDNING, vantarPaStyrelsen, type Allt as Platser } from './platser'
import { dagIhop as dag, dagarText, dagarTill, datumIhop as datumMedAr, felText, kr } from './text'

// Abonnemanget: provperiod, beställning, faktura och läsläge. Läget räknas av databasen ur datumen,
// så att ingen behöver minnas något och ingen blir överraskad.

/* ---------------------------------------------------------------- läsläge */

// Vem som får beställa: ordföranden och firmatecknarna direkt, andra ordinarie ledamöter med ett styrelsebeslut.
export type BestallRatt = 'fri' | 'beslut' | 'nej'

// Visas överst på varje sida när Styrsam är i läsläge. Säger vad som gäller och hur föreningen kommer ur det.
export function LasRuta({ ab, bestallRatt }: { ab: Abonnemang; bestallRatt: BestallRatt }) {
  const farBestalla = bestallRatt !== 'nej'
  const { ga, sida } = useApp()
  if (!arLasLage(ab.lage)) return null
  const fakturan = ab.lage === 'last'
  return (
    <Kort ton="varning" className="mb-8">
      <p className="flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5" />Styrsam är i läsläge</p>
      <p className="mt-2">
        {fakturan
          ? `Fakturan på ${kr(ab.fakturaBelopp ?? 0)} förföll ${dag(ab.fakturaForfaller ?? ab.provTill)} och är inte betald. `
          : `Provperioden slutade ${dag(ab.provTill)}. `}
        Ni kan läsa och ta ut allt som finns här, men inte lägga till något nytt. Ingenting har raderats.
      </p>
      {iRespit(ab) && ab.respitTill && (
        <p className="mt-2">Fakturor som väntar kan attesteras, och medlemmar kan få svar, till och med {dag(ab.respitTill)}.</p>
      )}
      <p className="mt-2 text-muted">
        {fakturan
          ? 'När betalningen har kommit fram öppnas Styrsam igen, oftast inom två arbetsdagar.'
          : farBestalla ? 'När föreningen har beställt öppnas Styrsam igen direkt.' : 'En ordinarie ledamot i styrelsen beställer Styrsam under Meny, Föreningen.'}
        {' '}Medlemmarnas formulär fungerar som vanligt.
      </p>
      {sida !== 'abonnemang' && (fakturan || farBestalla) && (
        <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>{fakturan ? 'Se fakturan' : 'Beställ Styrsam'}</Knapp></div>
      )}
    </Kort>
  )
}

/* ---------------------------------------------------------------- på Idag */

// Provperioden och en obetald faktura syns på Idag. Allt annat om abonnemanget finns på sin egen sida.
export function ProvKort({ ab }: { ab: Abonnemang }) {
  const { ga } = useApp()
  if (ab.lage === 'prov') {
    const n = Math.max(0, dagarTill(ab.provTill))
    const snart = n <= 14
    return (
      <Kort>
        <p className="font-bold">{n === 0 ? 'Provperioden slutar i dag.' : `Ni provar Styrsam till ${dag(ab.provTill)}, ${dagarText(n)} kvar.`}</p>
        <p className="mt-1 text-muted">{snart
          ? 'Vill ni fortsätta beställer en ordinarie ledamot Styrsam i appen. Det tar fem minuter. Gör ni inget kan ni fortfarande läsa och ta ut allt efteråt.'
          : 'Det kostar ingenting att prova. Inget betalas om ni inte beställer.'}</p>
        <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>{snart ? 'Beställ Styrsam' : 'Läs om abonnemanget'}</Knapp></div>
      </Kort>
    )
  }
  if (ab.lage === 'obetald' && ab.fakturaForfaller) {
    const kvar = Math.max(0, 60 + dagarTill(ab.fakturaForfaller))
    return (
      <Kort ton="varning">
        <p className="flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5" />Fakturan för Styrsam är inte betald</p>
        <p className="mt-1">Fakturan på {kr(ab.fakturaBelopp ?? 0)} förföll {dag(ab.fakturaForfaller)}. {kvar > 0 ? <>Är den inte betald om {dagarText(kvar)} går Styrsam över till läsläge.</> : 'Är den inte betald i dag går Styrsam över till läsläge.'} Ingenting raderas.</p>
        <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>Se fakturan</Knapp></div>
      </Kort>
    )
  }
  return null
}

/* ---------------------------------------------------------------- sidan Abonnemang */

function lageText(ab: Abonnemang): string {
  const n = dagarTill(ab.provTill)
  switch (ab.lage) {
    case 'prov': return `Ni provar Styrsam gratis till ${dag(ab.provTill)}, ${dagarText(Math.max(0, n))} kvar. Inget betalas om ni inte beställer.`
    case 'slut': return `Provperioden slutade ${dag(ab.provTill)}. Styrsam är i läsläge tills föreningen har beställt. Allt finns kvar.`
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

export function AbonnemangSida({ ab, bestallRatt, foreningNamn, uppdatera }: { ab: Abonnemang | null; bestallRatt: BestallRatt; foreningNamn: string; uppdatera: () => void }) {
  const farBestalla = bestallRatt !== 'nej'
  const { ga, meddela, meddelaFel } = useApp()
  const [u, setU] = useState<Utkast>({ hushall: '', fakturaadress: '', leverans: 'pdf', mottagare: '', referens: '', beslut: '', godkant: false })
  const [fel, setFel] = useState('')
  const [skickar, setSkickar] = useState(false)
  const timer = useRef<number | null>(null)
  // Beställningen skickas även om man lämnar sidan under ångra-tiden, som allt annat i Styrsam.
  const kvar = useRef(true)
  useEffect(() => { kvar.current = true; return () => { kvar.current = false } }, [])

  if (!ab) return <Skelett rader={3} />
  const hushall = Number(u.hushall)
  const giltigt = Number.isInteger(hushall) && hushall >= 1 && hushall <= 10000
  const niva = giltigt ? prisniva(ab.typ, hushall) : null
  const harBestallt = ab.bestalld !== null
  const er = harBestallt && ab.hushall ? prisniva(ab.typ, ab.hushall) : niva
  const satt = (k: keyof Utkast, v: string | boolean) => setU((x) => ({ ...x, [k]: v }))

  const skicka = (e: React.FormEvent) => {
    e.preventDefault()
    // Allt som saknas sägs på en gång, så att man inte behöver trycka flera gånger.
    const saknas = [
      !giltigt && `Skriv hur många ${ab.typ === 'samfallighet' ? 'fastigheter' : 'hushåll'} föreningen har, med siffror.`,
      u.fakturaadress.trim().length < 5 && 'Skriv föreningens fakturaadress.',
      !u.mottagare.trim() && (u.leverans === 'pdf' ? 'Skriv e-postadressen som fakturan ska skickas till.' : 'Skriv föreningens adress för e-faktura.'),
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

  const falt = 'mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body'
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
          {ab.bestalltEnligt && <><dt className="text-muted">Enligt beslut</dt><dd className="font-bold">{ab.bestalltEnligt}</dd></>}
        </dl>
      )}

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
              <input inputMode="numeric" required value={u.hushall} onChange={(e) => satt('hushall', e.target.value.replace(/[^0-9]/g, ''))} className={falt} />
              <span aria-live="polite" className="mt-2 block text-help text-muted">
                {niva ? `Fakturan blir ${kr(inklMoms(niva.exklMoms))} per år: ${kr(niva.exklMoms)} plus ${kr(momsPa(niva.exklMoms))} i moms.` : 'Priset visas när du har skrivit antalet.'}
              </span>
            </label>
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
              <input type={u.leverans === 'pdf' ? 'email' : 'text'} required value={u.mottagare} onChange={(e) => satt('mottagare', e.target.value)} className={falt} />
              {u.leverans === 'peppol' && <span className="mt-2 block text-help text-muted">Ofta föreningens organisationsnummer med 0007: framför, till exempel 0007:7696001234.</span>}
            </label>
            <label className="block">
              <span className="block font-bold">Er referens <span className="font-normal text-muted">(frivilligt)</span></span>
              <input value={u.referens} onChange={(e) => satt('referens', e.target.value)} className={falt} />
            </label>

            {bestallRatt === 'beslut' && (
              <label className="block">
                <span className="block font-bold">Styrelsebeslutet om att beställa</span>
                <input required minLength={3} value={u.beslut} onChange={(e) => satt('beslut', e.target.value)} maxLength={200} className={falt} />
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

      {!harBestallt && !farBestalla && (
        <div className="mt-10"><Etikett>En ordinarie ledamot i styrelsen beställer Styrsam för styrelsens räkning.</Etikett></div>
      )}
      {!harBestallt && (
        <p className="mt-10 max-w-prose text-help text-muted">Vill ni inte fortsätta behöver ni inte göra något. Efter provperioden kan ni fortfarande läsa och ta ut allt, men inte lägga till något nytt.</p>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- överlämning vid styrelsebyte */

// En sida att skriva ut när styrelsen byts: vilka som sitter, det som väntar och hur den nya styrelsen tar över.
export function Overlamning({ foreningId, foreningNamn, ab }: { foreningId: string; foreningNamn: string; ab: Abonnemang | null }) {
  const { ga } = useApp()
  const [d, setD] = useState<{ styrelsen: Ledamot[]; fakturor: LiveFaktura[]; arenden: LiveArende[]; grans: number; beslut: LiveBeslut[]; avtal: LiveAvtal[]; aret: Arsuppgift[]; sjalv: boolean | null; ans: Ansokan[]; pl: Platser | null } | null>(null)
  const [fel, setFel] = useState('')
  useEffect(() => {
    Promise.all([hamtaStyrelsen(foreningId), hamtaFakturor(foreningId), hamtaArenden(foreningId), hamtaAttestgrans(foreningId),
      hamtaBeslut(foreningId).catch(() => []), hamtaAvtal(foreningId).catch(() => []),
      hamtaAret(foreningId).catch(() => []), hamtaVemBetalar(foreningId).catch(() => null), hamtaAnsokningar(foreningId).catch(() => []), hamtaPlatser(foreningId).catch(() => null)])
      .then(([styrelsen, fakturor, arenden, grans, beslut, avtal, aret, sjalv, ans, pl]) => setD({ styrelsen, fakturor, arenden, grans, beslut, avtal, aret, sjalv, ans, pl }), (e) => setFel(felText(e)))
  }, [foreningId])
  const idag = lokalIdag()
  const vantar = d?.fakturor.filter((f) => f.status !== 'attesterad') ?? []
  const sparrade = vantar.filter((f) => f.status === 'sparrad').length
  // Attesterade fakturor som ingen har markerat som betalda. Visas bara när styrelsen betalar själv.
  const obetalda = d?.sjalv === true ? d.fakturor.filter((f) => f.status === 'attesterad' && !f.betald) : []
  // Det som kommer tillbaka varje år och infaller inom ett år, så att den nya styrelsen ser hela året.
  const aret = d?.aret.filter((u) => dagarTill(u.datum) <= 365) ?? []
  // En ansökan står en gång, som ansökan och inte också som ärende.
  const ansokningar = d?.ans.filter((x) => provas(x) || utanBesked(x)) ?? []
  const tillstand = d?.ans.filter((x) => pagar(x) && !utanBesked(x)).sort((x, y) => (x.till ?? '9').localeCompare(y.till ?? '9')) ?? []
  const platsslag = SLAGORDNING.filter((s) => d?.pl?.platser.some((p) => p.slag === s)), platsvantar = d?.pl ? vantarPaStyrelsen(d.pl, idag).length : 0
  const vanliga = d?.arenden.filter((a) => !ansokningar.some((x) => x.arendeId === a.id)) ?? []
  const obesvarade = vanliga.filter((a) => a.vantar)
  const besvarade = vanliga.filter((a) => !a.vantar && !tillstand.some((x) => x.arendeId === a.id))
  // Avtal som ska sägas upp inom ett år, så att den nya styrelsen hinner.
  const avtal = d?.avtal.filter((a) => a.sagUppSenast && dagarTill(a.sagUppSenast) >= 0 && dagarTill(a.sagUppSenast) <= 365) ?? []

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('foreningen')} titel={`Överlämning i ${foreningNamn}`}
        ingress={`Till den nya styrelsen. Uppgifterna gäller ${datumMedAr(idag)}. Allt här finns också i Styrsam, och det som ändras efter i dag syns bara där.`} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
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
                <Punktlista rader={ansokningar} resten="Ansökningar" rad={(x) => <>{SLAG[x.slag].namn}, lägenhet {x.lagenhet}, {x.sokande}. {utanBesked(x) ? 'Beslutet är fattat men beskedet är inte lämnat' : `Kom in ${dag(x.skapad)}`}</>} />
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
                <Punktlista rader={avtal} resten="Dokument och avtal" rad={(a) => <>{a.motpart}, säg upp senast {dag(a.sagUppSenast!)}</>} />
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
                    <span className="min-w-40 flex-1">Lägenhet {x.lagenhet}, {SLAG[x.slag].namn.toLowerCase()}</span>
                    <span className="text-muted">{periodText(x, idag).replace(/\.$/, '')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.pl && platsslag.length > 0 && (
            <section aria-labelledby="o-platser" data-test="overlamning-platser">
              <h2 id="o-platser" className="text-h3">Platser och kö</h2>
              <p className="mt-2">Vem som har varje plats, kön och reglerna står under Meny, Platser och kö.{platsvantar > 0 && ` ${platsvantar === 1 ? 'En plats väntar' : `${platsvantar} platser väntar`} på att styrelsen gör något.`}</p>
              <ul className="mt-3 ark">
                {platsslag.map((s) => { const l = d.pl!.platser.filter((p) => p.slag === s), lediga = l.filter((p) => !har(p.id, d.pl!.innehav, idag)).length, ko = kon(s, d.pl!.ko).length; return (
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
              <li>Anmäl den nya styrelsen till Bolagsverket, så att firmatecknarna stämmer där också.</li>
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
