import { useEffect, useRef, useState } from 'react'
import { avbrytUppskjutet, skjutUpp, angraTid, Falt, Ikon, Installningar, inmatning, Knapp, Kort, Lankkort, Markning, Mer, Sidhuvud, Skelett, useApp, useFler, Vaxel, UtkastRad } from '../ui'
import { useHitta } from './nyhetforslag'
import { hamtaUtkast, useUtkast } from '../utkast'
import {
  visaForBoende,
  STYRELSEROLLER, arOrdinarie, aterstallDokument, attestlista, avtalUppsagt, beslutGenomfort, andraBeslut, finnsAvslutat, hamtaGenomfordaBeslut, hamtaAllt, hamtaAvtal, hamtaBeslut, hamtaDokument, hamtaFil, hamtaStyrelsen,
  kastaDokument, hamtaMotesdokumentAttTaBort, laddaUpp, lokalIdag, raderaDokument, sparaBeslut, sparaDokument, taBortFil,
  type Dok, type Ledamot, type LiveAvtal, type LiveBeslut, type Mig, type MinForening,
  hamtaForeningsuppgifter, sparaForeningsuppgifter, type Foreningsuppgifter, hamtaPaminnelser, sattPaminnelser,
  avvisaAttestregler, foreslaAttestregler, godkannAttestregler, hamtaAttestreglerHela, type AttestReglerHela,
} from './data'
import { Filval, harVal, tomtVal, valFel, valTillFil, type Val } from './Filval'
import { dag, dagarTill, felText, ihop, kr } from './text'
import { FleraDokument } from './FleraDokument'
import { DOKTYPER, farKastas, gallande, kanGallras, oppnaFil, skyddadTyp, sparregel, typnamn, uppfoljText, uppsagningText } from './hjalp'
import { filnamnFor, zip, type ZipFil } from './zip'
import { Kontakt, harKontakt } from './Kontakt'
import { OMRADEN } from './omraden'
import { ROLLNAMN } from './BjudIn'
import { Hemskarm } from './Hemskarm'

const rollnamn = (r: string) => ROLLNAMN[r] ?? 'Ledamot'

export const FelRad = ({ text }: { text: string }) =>
  text ? <p role="alert" className="mt-4 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{text}</p> : null

/* ---------------------------------------------------------------- meny */

// En rad i menyn. Raderna ligger på samma vita ark och har en kort rad text, så att menyn går att läsa av på en skärm.
function Menyrad({ ikon, titel, text, till }: { ikon: string; titel: string; text: string; till: string }) {
  const { ga } = useApp()
  return (
    <li className="!p-0">
      <button onClick={() => ga(till)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left hover:bg-bg/60 sm:px-6 sm:py-4">
        <Ikon namn={ikon} className="size-7 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-h4 font-semibold">{titel}</span>
          <span className="block text-muted">{text}</span>
        </span>
        <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
      </button>
    </li>
  )
}

// Menyn visar först det som rollen brukar använda. Resten finns kvar bakom en knapp längst ned, och valet
// sparas på enheten. Ingenting blir oåtkomligt: vad var och en får läsa och ändra bestäms i databasen.
const HELA_MENYN = 'valv-hela-menyn'
const ALLA = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor']
type Rad = { till: string; ikon: string; titel: string; text: string; roller: string[]; baraBrf?: boolean }
export const MENY: { id: string; rubrik: string; rader: Rad[] }[] = [
  { id: 'm-moten', rubrik: OMRADEN.moten.namn, rader: [
    { till: 'moten', ikon: 'moten', titel: 'Styrelsemöten', text: 'Nästa möte, kallelsen, underlaget och inspelningen.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'protokoll', ikon: 'dokument', titel: 'Protokoll', text: 'Skriv protokollet själv, eller utgå från förslaget från ett inspelat möte.', roller: ALLA },
    { till: 'beslut', ikon: 'klocka', titel: 'Beslut att följa upp', text: 'Vem som gör vad, och när.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'forslag', ikon: 'rost', titel: 'Beslut mellan möten', text: 'En fråga som inte kan vänta till nästa möte.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot'] },
    { till: 'stamma', ikon: 'rostkort', titel: 'Stämman', text: 'Dagen, fristerna, kallelsen och motionerna.', roller: ALLA },
  ] },
  { id: 'm-pengar', rubrik: OMRADEN.pengar.namn, rader: [
    { till: 'budget', ikon: 'budget', titel: 'Budget och årsavgift', text: 'Räcker avgiften? Prova en annan, och följ hur året går.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'lan', ikon: 'lan', titel: 'Föreningens lån', text: 'Vad ni är skyldiga, räntan och när den ska bindas om.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'offerter', ikon: 'offerter', titel: 'Jämför offerter', text: 'Från förfrågan till valet, med priserna sida vid sida.', roller: ['ordforande', 'kassor', 'ledamot', 'revisor'] },
    { till: 'leverantorer', ikon: 'telefon', titel: 'Leverantörer', text: 'De styrelsen litar på, och deras bankgiron.', roller: ['ordforande', 'kassor', 'ledamot', 'revisor'] },
  ] },
  { id: 'm-huset', rubrik: OMRADEN.huset.namn, rader: [
    { till: 'kommande', ikon: 'kalender', titel: 'Kommande', text: 'Allt som har ett datum, på ett ställe och i din kalender.', roller: ALLA },
    { till: 'handelse', ikon: 'varning', titel: 'Om något händer', text: 'Vattenläcka, brand eller hisstopp: vem man ringer och var kranen sitter.', roller: ALLA },
    { till: 'dokument', ikon: 'mapp', titel: 'Dokument och avtal', text: 'Stadgar, försäkring, avtal och uppsägningstider.', roller: ALLA },
    { till: 'aret', ikon: 'hjul', titel: 'Årets uppgifter', text: 'Det som kommer tillbaka varje år.', roller: ['ordforande', 'sekreterare', 'kassor'] },
    { till: 'underhall', ikon: 'verktyg', titel: 'Underhållsplan', text: 'Större arbeten i huset, år för år.', roller: ['ordforande', 'kassor', 'ledamot'] },
    { till: 'besiktningar', ikon: 'besiktning', titel: 'Besiktningar', text: 'Ventilation, hiss, brandskydd och annat.', roller: ['ordforande', 'ledamot'] },
  ] },
  { id: 'm-kontroll', rubrik: OMRADEN.kontroll.namn, rader: [
    { till: 'avstamning', ikon: 'ekonomi', titel: 'Stäm av mot banken', text: 'Jämför kontoutdraget med attesterna.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'kontroll', ikon: 'sigill', titel: 'Kontrollrapport', text: 'Till revisorn och stämman.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'revisorsfragor', ikon: 'undran', titel: 'Revisorns frågor', text: 'Frågor om en faktura eller ett beslut, och svaren.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'forvaltning', ikon: 'bok', titel: 'Underlag till förvaltningsberättelsen', text: 'Året sammanställt till årsredovisningen.', roller: ['kassor', 'revisor'] },
    { till: 'rutin', ikon: 'varning', titel: 'Rutin mot bedrägerier', text: 'Så hanterar styrelsen fakturor och bankgiron.', roller: ['revisor'] },
    { till: 'jav', ikon: 'koppling', titel: 'Jävsdeklaration', text: 'Kopplingar till leverantörer, en gång om året.', roller: [] },
    { till: 'behorigheter', ikon: 'nyckel', titel: 'Behörigheter', text: 'Bank, kort, nycklar och firmateckning.', roller: ['ordforande', 'kassor', 'revisor'] },
  ] },
  { id: 'm-du', rubrik: OMRADEN.du.namn, rader: [
    { till: 'styrelsen', ikon: 'medlemmar', titel: 'Styrelsen', text: 'Vilka som sitter, och att bjuda in nya.', roller: ['ordforande', 'sekreterare', 'revisor'] },
    { till: 'ansokningar', ikon: 'dorr', titel: 'Ansökningar', text: 'Andrahand, ombyggnad och nya medlemmar, från ansökan till besked.', roller: ['ordforande', 'sekreterare', 'ledamot', 'suppleant'], baraBrf: true },
    { till: 'platser', ikon: 'parkering', titel: 'Platser och kö', text: 'P-platser, garage och förråd: vem som har vad, och vem som står på tur.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'nyheter', ikon: 'anslag', titel: 'Från styrelsen', text: 'Nyheter och dokument till de boende.', roller: ['ordforande', 'sekreterare', 'ledamot', 'suppleant'] },
    { till: 'styrelsear', ikon: 'sigill', titel: 'Styrelsens år', text: 'Det ni har fått gjort, till stämman och de boende.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'ny', ikon: 'idag', titel: 'Ny i styrelsen', text: 'Din roll och det du gör först.', roller: ['ledamot', 'suppleant'] },
    { till: 'foreningen', ikon: 'huset', titel: 'Föreningen', text: 'Abonnemang, överlämning och att ta ut uppgifterna.', roller: ['ordforande', 'kassor'] },
    { till: 'installningar', ikon: 'profil', titel: 'Inställningar', text: '', roller: ALLA },
    { till: 'tycktill', ikon: 'prat', titel: 'Tyck till om Styrsam', text: 'Skriv vad som är krångligt eller saknas.', roller: ALLA },
  ] },
]
// En samfällighet har fastigheter, inte lägenheter, så det som bara rör bostadsrätter visas inte där.
export const menyFor = (samfallighet: boolean) => (samfallighet ? MENY.map((g) => ({ ...g, rader: g.rader.filter((r) => !r.baraBrf) })) : MENY)

export function Meny({ namn, mejl, roll, foreningar = [], nu, byt, admin = false, samfallighet = false }: { samfallighet?: boolean; namn: string; mejl: boolean; roll: string | null; foreningar?: MinForening[]; nu?: string; byt?: (id: string) => void; admin?: boolean }) {
  const { ga } = useApp()
  const [hela, setHela] = useState(() => { try { return localStorage.getItem(HELA_MENYN) === '1' } catch { return false } })
  const kand = !!roll && ALLA.includes(roll)
  const meny = menyFor(samfallighet)
  const syns = (r: Rad) => hela || !kand || r.roller.includes(roll!)
  const dolda = kand ? meny.reduce((n, g) => n + g.rader.filter((r) => !r.roller.includes(roll!)).length, 0) : 0
  const vaxla = () => { const ny = !hela; setHela(ny); try { localStorage.setItem(HELA_MENYN, ny ? '1' : '0') } catch { /* valet gäller då bara nu */ } }
  return (
    <div>
      <Sidhuvud titel="Meny" ingress={hela || !dolda ? 'Det som inte behövs varje dag.' : `Det du som ${rollnamn(roll!).toLowerCase()} brukar behöva. Resten finns längst ned.`} />
      {foreningar.length > 1 && byt && (
        <section aria-labelledby="dina-foreningar" data-test="dina-foreningar" className="mb-8 scroll-mt-24">
          <h2 id="dina-foreningar" className="mb-3 text-h4 text-muted">Dina föreningar</h2>
          <ul className="ark">
            {foreningar.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <span className="min-w-0">
                  <span className="block font-serif text-h4 font-semibold">{f.namn}</span>
                  <span className="block text-muted">Du är {rollnamn(f.roll).toLowerCase()} här.</span>
                </span>
                {f.id === nu
                  ? <span className="inline-flex items-center gap-2 font-bold"><Ikon namn="klar" className="size-5 shrink-0 text-ok" />Visas nu</span>
                  : <Knapp onClick={() => byt(f.id)}>Byt till {f.namn}</Knapp>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <button onClick={() => ga('sok')} data-test="meny-sok"
        className="mb-8 flex min-h-14 w-full items-center gap-3 rounded-card border border-kontroll bg-card px-4 py-3 text-left text-muted hover:border-ink sm:px-5">
        <Ikon namn="sok" className="size-6 shrink-0 text-ink" />
        <span><span className="font-bold text-ink">Sök i Styrsam.</span> Ett beslut, en faktura eller ett dokument.</span>
      </button>
      <Hemskarm stangbar />
      {admin && (
        <section aria-labelledby="m-drift" className="mb-8" data-test="meny-drift">
          <h2 id="m-drift" className="mb-3 text-h4 text-muted">För dig som driver Styrsam</h2>
          <ul className="ark"><Menyrad ikon="verktyg" titel="Styrsams drift" till="drift" text="Det som saknas, nya registreringar, fel i appen och synpunkter." /></ul>
        </section>
      )}
      <div className="menyspalter">
        {meny.map((g) => {
          const rader = g.rader.filter(syns)
          if (!rader.length) return null
          return (
            <section key={g.id} aria-labelledby={g.id}>
              <h2 id={g.id} className="mb-3 text-h4 text-muted">{g.rubrik}</h2>
              <ul className="ark">
                {rader.map((r) => <Menyrad key={r.till} ikon={r.ikon} titel={r.titel} till={r.till}
                  text={r.till === 'installningar' ? `Textstorlek, kvällsläge${mejl ? ', påminnelser' : ''} och att logga ut. Inloggad som ${namn}.` : r.text} />)}
              </ul>
            </section>
          )
        })}
      </div>
      {dolda > 0 && (
        <div className="mt-6" data-test="meny-hela">
          <Knapp onClick={vaxla}>{hela ? 'Visa bara det jag brukar behöva' : (dolda === 1 ? 'Visa hela menyn, en rad till' : `Visa hela menyn, ${dolda} rader till`)}</Knapp>
        </div>
      )}
    </div>
  )
}

// Det som gäller den som är inloggad: hur Styrsam visas, påminnelser, hjälp och att logga ut.
export function Installningssida({ loggaUt, loggaUtOverallt, namn, mejl }: { loggaUt: () => void; loggaUtOverallt: () => void; namn: string; mejl: boolean }) {
  const { ga } = useApp()
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Inställningar" />
      <section aria-labelledby="visning" className="max-w-md">
        <h2 id="visning" className="text-h3">Så visas Styrsam för dig</h2>
        <p className="mt-1 mb-4 text-help text-muted">Det du väljer här gäller bara på den här enheten.</p>
        <Installningar />
      </section>
      {mejl && <Paminnelser />}
      <div className="mt-10 max-w-md"><Hemskarm /></div>
      {harKontakt() && (
        <section aria-labelledby="hjalp" className="mt-10 max-w-md border-t border-line pt-6">
          <h2 id="hjalp" className="text-h3">Hjälp</h2>
          <Kontakt rubrik="Fastnar ni, eller fungerar något inte som det ska?" />
        </section>
      )}
      <section aria-labelledby="konto" className="mt-10 max-w-md border-t border-line pt-6">
        <h2 id="konto" className="text-h3">Inloggad som {namn}</h2>
        <p className="mt-1 mb-4 text-help text-muted">När du loggar ut här behöver du en ny kod från mejlet för att komma in igen. Dina andra enheter påverkas inte.</p>
        <Knapp onClick={loggaUt}>Logga ut</Knapp>
        <h3 className="mt-8 font-bold">Har du tappat bort en telefon?</h3>
        <p className="mt-1 mb-2 text-help text-muted">Då kan du avsluta inloggningen på alla enheter, även den här. Det slår igenom överallt inom en timme.</p>
        <Knapp variant="lank" onClick={loggaUtOverallt}>Logga ut överallt</Knapp>
      </section>
    </div>
  )
}

// Mejlen går till adressen man loggar in med. Valet sparas på kontot och gäller på alla enheter.
function Paminnelser() {
  const { meddela, meddelaFel } = useApp()
  const [pa, setPa] = useState<boolean | null>(null)
  const [sparar, setSparar] = useState(false)
  useEffect(() => { hamtaPaminnelser().then(setPa, () => {}) }, [])
  if (pa === null) return null
  const vaxla = async () => {
    if (sparar) return
    setSparar(true)
    try {
      const ny = await sattPaminnelser(!pa)
      setPa(ny)
      meddela(ny ? 'Påminnelserna är på.' : 'Påminnelserna är av.')
    } catch (e) { meddelaFel(felText(e)) } finally { setSparar(false) }
  }
  return (
    <section aria-labelledby="paminnelser" className="mt-12 max-w-md border-t border-line pt-6">
      <h2 id="paminnelser" className="text-h3">Påminnelser med mejl</h2>
      <p className="mt-1 mb-4 text-help text-muted">
        Med påminnelserna på mejlar Styrsam dig på måndagar när något väntar på dig, och samma dag som en faktura spärras.
        Mejlet säger bara hur mycket som väntar. Det går till adressen du loggar in med.
      </p>
      <Vaxel pa={pa} vaxla={vaxla} ikon="brev" namn="Mejla mig när något väntar" />
    </section>
  )
}

/* ---------------------------------------------------------------- föreningen */

export function Foreningen({ foreningId, foreningNamn, farSkriva, mig }: { foreningId: string; foreningNamn: string; farSkriva: boolean; mig: Mig }) {
  const { ga } = useApp()
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel={foreningNamn} ingress="Abonnemanget, överlämningen vid styrelsebyte och föreningens uppgifter." />
      <div className="space-y-4">
        <Lankkort ikon="nyckel" titel="Abonnemang" text="Provperiod, beställning och faktura för Styrsam." onClick={() => ga('abonnemang')} />
        <Lankkort ikon="dokument" titel="Överlämning vid styrelsebyte" text="En sida att skriva ut till den nya styrelsen: vilka som sitter, det som väntar och hur de tar över." onClick={() => ga('overlamning')} />
      </div>
      <Uppgifter foreningId={foreningId} farSkriva={farSkriva && arOrdinarie(mig.roll)} />
      <Attestregler foreningId={foreningId} mig={mig} farSkriva={farSkriva} />
      <TaUt foreningId={foreningId} foreningNamn={foreningNamn} />
    </div>
  )
}

const BETALAR = (b: boolean | null) => (b === true ? 'Styrelsen betalar själv i banken' : b === false ? 'Förvaltaren betalar' : 'Inte besvarat')

// Attestreglerna är styrelsens beslut. En ordinarie ledamot föreslår nya regler och anger var beslutet står,
// en annan godkänner. Först då gäller de. Databasen stoppar allt annat.
const ORDINARIE = ['ordforande', 'sekreterare', 'kassor', 'ledamot']
function Attestregler({ foreningId, mig, farSkriva }: { foreningId: string; mig: Mig; farSkriva: boolean }) {
  const { meddela, meddelaFel } = useApp()
  const [r, setR] = useState<AttestReglerHela | null>(null)
  const [version, setVersion] = useState(0)
  const [form, setForm] = useState<{ grans: string; suppleanter: boolean; beslut: string; fel: string } | null>(null)
  const [sparar, setSparar] = useState(false)
  useEffect(() => { hamtaAttestreglerHela(foreningId).then(setR, () => {}) }, [foreningId, version])
  if (!r) return null
  const ordinarie = !!mig.roll && ORDINARIE.includes(mig.roll) && farSkriva
  const f = r.forslag
  const gor = async (vad: () => Promise<void>, text: string) => {
    if (sparar) return
    setSparar(true)
    try { await vad(); meddela(text); setForm(null); setVersion((v) => v + 1) } catch (e) { meddelaFel(felText(e)) } finally { setSparar(false) }
  }
  const skicka = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const g = Number(form.grans.replace(/[\s ]/g, ''))
    const fel = [!form.grans.trim() || !Number.isInteger(g) || g < 0 || g > 10000000 ? 'Skriv gränsen i hela kronor, högst 10 000 000.' : '',
      !form.beslut.trim() ? 'Skriv var beslutet står, till exempel styrelsemöte och paragraf.' : ''].filter(Boolean).join(' ')
    if (fel) { setForm({ ...form, fel }); return }
    if (g === r.grans && form.suppleanter === r.suppleanter) { setForm({ ...form, fel: 'Det är redan de regler som gäller.' }); return }
    gor(() => foreslaAttestregler(foreningId, g, form.suppleanter, form.beslut.trim()), 'Förslaget är sparat. Det gäller när en annan ordinarie ledamot har godkänt det.')
  }
  return (
    <section aria-labelledby="attestregler" className="mt-12">
      <h2 id="attestregler" className="text-h3">Attestregler</h2>
      <dl className="mt-4 grid gap-x-6 gap-y-0 [&>dd+dt]:mt-3 border-t border-line pt-4 sm:grid-cols-[auto_1fr] sm:gap-y-3 sm:[&>dd+dt]:mt-0">
        <dt className="text-muted">En attest räcker upp till</dt><dd className="font-bold">{kr(r.grans)}</dd>
        <dt className="text-muted">Två attester krävs</dt><dd className="font-bold">Över {kr(r.grans)}, och första gången till ett nytt bankgiro</dd>
        <dt className="text-muted">Suppleanter</dt><dd className="font-bold">{r.suppleanter ? 'Får attestera' : 'Attesterar inte'}</dd>
        {r.beslut && <><dt className="text-muted">Beslutet</dt><dd className="font-bold">{r.beslut}{r.beslutad ? `, gäller från ${dag(r.beslutad)}` : ''}</dd></>}
      </dl>
      {f && (
        <Kort ton="varning" className="mt-6">
          <p className="font-bold">{f.avNamn ?? 'En ledamot'} har föreslagit nya regler</p>
          <p className="mt-1">En attest räcker upp till {kr(f.grans)}. Suppleanter {f.suppleanter ? 'får attestera' : 'attesterar inte'}. Beslutet står i: {f.beslut}.</p>
          <p className="mt-1 text-help text-muted">De gäller först när en annan ordinarie ledamot har godkänt dem. Jämför med protokollet innan du godkänner.</p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {ordinarie && f.av !== mig.personId && <Knapp disabled={sparar} onClick={() => gor(() => godkannAttestregler(foreningId), `De nya attestreglerna gäller nu. En attest räcker upp till ${kr(f.grans)}.`)}>Godkänn de nya reglerna</Knapp>}
            {ordinarie && f.av === mig.personId && <p className="text-muted">Du föreslog reglerna, så en annan ordinarie ledamot godkänner dem.</p>}
            {farSkriva && mig.roll !== 'revisor' && <Knapp variant="lank" disabled={sparar} onClick={() => gor(() => avvisaAttestregler(foreningId), 'Förslaget är borttaget. Reglerna är som förut.')}>Ta bort förslaget</Knapp>}
          </div>
        </Kort>
      )}
      {!f && ordinarie && !form && (
        <div className="mt-4"><Knapp variant="lank" onClick={() => setForm({ grans: String(r.grans), suppleanter: r.suppleanter, beslut: '', fel: '' })}>Ändra attestreglerna</Knapp></div>
      )}
      {!f && form && (
        <form onSubmit={skicka} noValidate className="mt-6 max-w-md space-y-5">
          <Falt etikett="En attest räcker upp till, i kronor"><input value={form.grans} onChange={(e) => setForm({ ...form, grans: e.target.value })} inputMode="numeric" autoComplete="off" maxLength={12} className={inmatning} /></Falt>
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" checked={form.suppleanter} onChange={(e) => setForm({ ...form, suppleanter: e.target.checked })} className="size-6 shrink-0 accent-[var(--c-ink)]" />
            <span>Suppleanter får attestera</span>
          </label>
          <Falt etikett="Var beslutet står" hjalp="Till exempel: styrelsemöte 12 januari 2027, § 5."><input value={form.beslut} onChange={(e) => setForm({ ...form, beslut: e.target.value })} autoComplete="off" maxLength={200} className={inmatning} /></Falt>
          <FelRad text={form.fel} />
          <div className="flex flex-wrap items-center gap-4">
            <Knapp type="submit" disabled={sparar}>Föreslå de nya reglerna</Knapp>
            <Knapp variant="lank" onClick={() => setForm(null)}>Avbryt</Knapp>
          </div>
          <p className="text-help text-muted">Reglerna gäller först när en annan ordinarie ledamot har godkänt dem.</p>
        </form>
      )}
      {!f && !ordinarie && <p className="mt-3 max-w-prose text-help text-muted">Reglerna är styrelsens beslut. En ordinarie ledamot föreslår en ändring och en annan godkänner den.</p>}
    </section>
  )
}

// Jouren och förvaltaren. Jourens nummer står i medlemmarnas formulär och på anslaget med QR-koden.
function Uppgifter({ foreningId, farSkriva }: { foreningId: string; farSkriva: boolean }) {
  const { meddela } = useApp()
  const [u, setU] = useState<Foreningsuppgifter | null>(null)
  const [utkast, setUtkast] = useState<Foreningsuppgifter | null>(null)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  useEffect(() => { hamtaForeningsuppgifter(foreningId).then(setU, (e) => setFel(felText(e))) }, [foreningId])
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!utkast) return
    if (utkast.jourTelefon.trim() && !/^[0-9 +()-]{6,20}$/.test(utkast.jourTelefon.trim())) { setFel('Skriv jourens nummer med siffror, till exempel 08-123 456 78.'); return }
    setFel(''); setSparar(true)
    try {
      await sparaForeningsuppgifter(foreningId, utkast)
      setU(utkast); setUtkast(null)
      meddela('Uppgifterna är sparade. Jourens nummer står i medlemmarnas formulär och på nästa anslag du skriver ut.')
    } catch (err) { setFel(`Uppgifterna sparades inte. ${felText(err)}`) }
    setSparar(false)
  }
  return (
    <section aria-labelledby="uppgifter" className="mt-12">
      <h2 id="uppgifter" className="text-h3">Jour, förvaltare och betalning</h2>
      {!u && !fel && <Skelett rader={2} />}
      {u && !utkast && (
        <>
          <dl className="mt-4 grid gap-x-6 gap-y-0 [&>dd+dt]:mt-3 border-t border-line pt-4 sm:grid-cols-[auto_1fr] sm:gap-y-3 sm:[&>dd+dt]:mt-0">
            <dt className="text-muted">Jourens nummer</dt><dd className="font-bold">{ihop(u.jourTelefon) || 'Inte inlagt'}</dd>
            <dt className="text-muted">Förvaltare</dt><dd className="font-bold">{ihop(u.forvaltare) || 'Inte inlagd'}</dd>
            <dt className="text-muted">Fakturorna betalas av</dt><dd className="font-bold">{BETALAR(u.betalarSjalv)}</dd>
          </dl>
          {farSkriva && <div className="mt-4"><Knapp onClick={() => setUtkast(u)}>Ändra</Knapp></div>}
        </>
      )}
      {utkast && (
        <form onSubmit={spara} noValidate className="mt-4 max-w-md space-y-5">
          <Falt etikett="Jourens nummer" hjalp="Det nummer medlemmarna ringer vid vattenläcka eller stopp, dygnet runt.">
            <input pattern="[0-9 +\(\)\-]{6,20}" value={utkast.jourTelefon} onChange={(e) => setUtkast({ ...utkast, jourTelefon: e.target.value })} inputMode="tel" maxLength={20} className={inmatning} />
          </Falt>
          <Falt etikett="Förvaltare" hjalp="Företaget som sköter ekonomin eller fastigheten, om ni har ett.">
            <input value={utkast.forvaltare} onChange={(e) => setUtkast({ ...utkast, forvaltare: e.target.value })} maxLength={200} className={inmatning} />
          </Falt>
          <Falt etikett="Vem betalar fakturorna" hjalp="Betalar styrelsen själv visar Styrsam attesterade fakturor som en lista att betala, med bankgiro och OCR-nummer.">
            <select value={utkast.betalarSjalv === null ? '' : utkast.betalarSjalv ? 'ja' : 'nej'}
              onChange={(e) => setUtkast({ ...utkast, betalarSjalv: e.target.value === '' ? null : e.target.value === 'ja' })} className={inmatning}>
              <option value="">Inte besvarat</option>
              <option value="ja">Styrelsen betalar själv i banken</option>
              <option value="nej">Förvaltaren betalar</option>
            </select>
          </Falt>
          <FelRad text={fel} />
          <div className="flex flex-wrap items-center gap-4">
            <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara'}</Knapp>
            <Knapp variant="lank" onClick={() => { setUtkast(null); setFel('') }}>Avbryt</Knapp>
          </div>
        </form>
      )}
      {!utkast && <FelRad text={fel} />}
    </section>
  )
}

// Föreningens uppgifter tillhör föreningen. Allt kan tas ut, gratis och när som helst.
// Föreningens uppgifter tillhör föreningen. Allt kan tas ut, gratis och när som helst, också själva filerna.
function TaUt({ foreningId, foreningNamn }: { foreningId: string; foreningNamn: string }) {
  const { meddela } = useApp()
  const [hamtar, setHamtar] = useState<'' | 'lista' | 'allt'>('')
  const [steg, setSteg] = useState('')
  const [fel, setFel] = useState('')
  const filnamn = (slut: string) => `${foreningNamn.toLowerCase().replace(/[^a-z0-9åäö]+/g, '-')}-${lokalIdag()}${slut}`
  const laddaNer = (namn: string, innehall: BlobPart | Blob, typ: string) => {
    const url = URL.createObjectURL(innehall instanceof Blob ? innehall : new Blob([innehall], { type: typ }))
    const a = document.createElement('a')
    a.href = url; a.download = namn; document.body.append(a); a.click(); a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  const lista = async () => {
    setHamtar('lista'); setFel('')
    try {
      const u = await hamtaAllt(foreningId)
      laddaNer(filnamn('-attestlista.csv'), attestlista(u), 'text/csv;charset=utf-8')
      meddela(`Attestlistan med ${u.fakturor.length === 1 ? 'en faktura' : `${u.fakturor.length} fakturor`} är nedladdad. Den öppnas i ett kalkylprogram och kan skickas till revisorn.`)
    } catch (e) {
      setFel(`Det gick inte att hämta uppgifterna. ${felText(e)}`)
    }
    setHamtar('')
  }
  const allt = async () => {
    setHamtar('allt'); setFel(''); setSteg('Hämtar uppgifterna')
    try {
      const u = await hamtaAllt(foreningId)
      const anvanda = new Set<string>()
      const text = (v: unknown) => (typeof v === 'string' ? v : '')
      const slut = (vag: string) => (vag.split('.').pop() ?? 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf'
      const lev = new Map(u.leverantorer.map((l) => [text(l.id), text(l.namn)]))
      const jobb: { namn: string; vag: string }[] = []
      for (const d of u.dokument) {
        const vag = text(d.filvag)
        const mapp = d.borttagen ? 'Dokument/Papperskorgen' : `Dokument/${typnamn(text(d.typ))}`
        jobb.push({ vag, namn: filnamnFor(anvanda, mapp, `${text(d.datum) || text(d.uppladdad).slice(0, 10)} ${text(d.titel)}`, slut(vag)) })
      }
      for (const f of u.fakturor) {
        const vag = text(f.underlag)
        if (!vag) continue
        jobb.push({ vag, namn: filnamnFor(anvanda, 'Fakturor', `${text(f.inkom).slice(0, 10)} ${lev.get(text(f.leverantor_id)) ?? 'Leverantör'} ${text(f.fakturanummer)}`, slut(vag)) })
      }
      const filer: ZipFil[] = []
      const saknas: string[] = []
      let klara = 0
      // Fyra filer i taget, så att det går fort utan att telefonen tappar andan.
      const ko = [...jobb]
      await Promise.all(Array.from({ length: Math.min(4, ko.length) }, async () => {
        for (let j = ko.shift(); j; j = ko.shift()) {
          try { filer.push({ namn: j.namn, data: await hamtaFil(j.vag) }) } catch { saknas.push(j.namn) }
          klara++
          setSteg(`Hämtar fil ${klara} av ${jobb.length}`)
        }
      }))
      filer.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'))
      setSteg('Packar ihop filen')
      const kod = new TextEncoder()
      const lasmig = [
        `Allt om ${foreningNamn}, hämtat ur Styrsam ${dag(lokalIdag())} ${lokalIdag().slice(0, 4)}.`,
        '',
        'Dokument: alla dokument, i en mapp för varje sort. Det som låg i papperskorgen ligger i en egen mapp.',
        'Fakturor: bilderna och pdf:erna av fakturorna som styrelsen lade in.',
        'attestlista.csv: varje faktura med vem som attesterade och när. Den öppnas i ett kalkylprogram.',
        'styrsam-uppgifter.json: allt annat, som styrelsen, leverantörerna, kontrollerna av bankgiron, ärendena, avtalen, besluten, årets uppgifter, stämman med motionerna och loggen, så att ett annat system kan läsa in det.',
        '',
        'Fakturor, attester och loggen är räkenskapsinformation och ska sparas i sju år. Protokoll, stadgar och årsredovisningar sparas så länge föreningen finns.',
        'Filen innehåller personuppgifter. Spara den på ett säkert ställe och dela den inte.',
        ...(saknas.length ? ['', 'Dessa filer gick inte att hämta. Försök igen, eller öppna dem en och en i Styrsam:', ...saknas.map((s) => `– ${s}`)] : []),
      ].join('\r\n')
      const zipfil = zip([
        { namn: 'LÄS MIG.txt', data: kod.encode(lasmig) },
        { namn: 'attestlista.csv', data: kod.encode(attestlista(u)) },
        { namn: 'styrsam-uppgifter.json', data: kod.encode(JSON.stringify(u, null, 2)) },
        ...filer,
      ])
      laddaNer(filnamn('.zip'), zipfil, 'application/zip')
      meddela(saknas.length
        ? `Allt om föreningen är nedladdat, men ${saknas.length === 1 ? 'en fil' : `${saknas.length} filer`} gick inte att hämta. Vilka står i filen LÄS MIG.`
        : `Allt om föreningen är nedladdat i en zip-fil, med ${filer.length === 1 ? 'en fil' : `${filer.length} filer`}. Spara den på ett säkert ställe, eftersom den innehåller personuppgifter.`)
    } catch (e) {
      setFel(`Det gick inte att hämta uppgifterna. ${felText(e)}`)
    }
    setHamtar(''); setSteg('')
  }
  return (
    <section aria-labelledby="ta-ut" className="mt-12 border-t border-line pt-8">
      <h2 id="ta-ut" className="text-h3">Ta ut föreningens uppgifter</h2>
      <p className="mt-2 max-w-prose">Uppgifterna tillhör föreningen. Ni kan ta ut dem när som helst, utan kostnad, till exempel för revisorn eller om ni byter system.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Knapp upptagen={hamtar !== ''} onClick={lista}>{hamtar === 'lista' ? 'Hämtar attestlistan' : 'Ladda ner attestlistan'}</Knapp>
        <Knapp upptagen={hamtar !== ''} onClick={allt}>{hamtar === 'allt' ? 'Hämtar allt' : 'Ladda ner allt om föreningen'}</Knapp>
      </div>
      {steg && <p role="status" className="mt-3 font-bold">{steg}</p>}
      <p className="mt-3 text-help text-muted">Attestlistan visar varje faktura med vem som attesterade och när. Allt om föreningen blir en zip-fil med alla dokument och fakturor, och en fil med styrelsen, leverantörerna, ärendena, avtalen, besluten och loggen som ett annat system kan läsa in. Har föreningen många dokument tar det en stund.</p>
      <FelRad text={fel} />
    </section>
  )
}

/* ---------------------------------------------------------------- dokument och avtal */

const BESLUT_FRAN = 'valv-beslut-protokoll'
const TRETTIO_DAGAR = 30 * 24 * 3600 * 1000
// En begäran om att radera gäller i 30 dagar, som i databasen.
const giltigBegaran = (d: Dok) => !!d.raderingBegardAv && !!d.raderingBegard && Date.now() - new Date(d.raderingBegard).getTime() < TRETTIO_DAGAR

// De boende får se stadgar, ordningsregler, årsredovisningen och liknande. Ansökningar och det som spelats in på möten visas aldrig.
const kanVisasForBoende = (d: Dok) => !d.borttagen && !['ansokan', 'motesutskrift', 'protokollforslag'].includes(d.typ.toLowerCase())

export function DokumentSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [dok, setDok] = useState<Dok[] | null>(null)
  const [avtal, setAvtal] = useState<LiveAvtal[]>([])
  const [ledamoter, setLedamoter] = useState<Ledamot[]>([])
  const [fel, setFel] = useState('')
  // Kom man hit från Sök står dokumentets namn redan i sökfältet.
  const [sok, setSok] = useState(useHitta('dokument', 'dok-rubrik', dok !== null))
  const [sort, setSort] = useState('')
  const [baraGallra, setBaraGallra] = useState(false)
  // Utskrifter och förslag från möten vars protokoll är justerat.
  const [franMoten, setFranMoten] = useState<Set<string>>(new Set())
  const [visaKorg, setVisaKorg] = useState(false)
  const [ny, setNy] = useState<'' | 'ett' | 'flera'>('')
  const [borta, setBorta] = useState<Set<string>>(new Set())
  const [arbetar, setArbetar] = useState('')
  const timers = useRef(new Map<string, number>())
  const boende = async (d: Dok) => {
    const visa = !d.forBoende
    try {
      await visaForBoende(d.id, visa)
      setDok((x) => x && x.map((y) => (y.id === d.id ? { ...y, forBoende: visa } : y)))
      meddela(!visa ? `”${d.titel}” syns inte längre för de boende.`
        : d.typ.toLowerCase() === 'protokoll' ? `”${d.titel}” syns nu för de boende. Visa bara protokoll från stämman. Styrelsens egna protokoll är inte till för de boende.`
        : `”${d.titel}” syns nu för de boende på sidan Från styrelsen.`)
    } catch (x) { meddelaFel(`Det gick inte att ändra. ${felText(x)}`) }
  }
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let slut = false
    Promise.all([hamtaDokument(foreningId), hamtaAvtal(foreningId), hamtaStyrelsen(foreningId).catch(() => []), hamtaMotesdokumentAttTaBort(foreningId).catch(() => [] as string[])])
      .then(([d, a, l, m]) => {
        if (slut) return
        setDok(d); setAvtal(a); setLedamoter(l); setFranMoten(new Set(m)); setFel('')
        // Väntar en annan i styrelsen på ett ja, öppnas papperskorgen direkt.
        if (d.some((x) => x.borttagen && giltigBegaran(x) && x.raderingBegardAv !== mig.personId)) setVisaKorg(true)
      })
      .catch((e) => { if (!slut) setFel(felText(e)) })
    return () => { slut = true }
  }, [foreningId, version, mig.personId])

  const namn = (id: string | null) => (id === mig.personId ? 'dig' : ledamoter.find((l) => l.personId === id)?.namn ?? 'en tidigare ledamot')

  // Det händer först när ångra-tiden har gått.
  const senare = (id: string, text: string, gor: () => Promise<void>, angrat: string) => {
    setBorta((b) => new Set(b).add(id))
    const ta = () => setBorta((b) => { const n = new Set(b); n.delete(id); return n })
    const timer = skjutUpp(async () => {
      timers.current.delete(id)
      try { await gor() } catch (e) { meddelaFel(`Det gick inte att spara. ${felText(e)}`) }
      ta(); setVersion((v) => v + 1)
    })
    timers.current.set(id, timer)
    meddela(text, () => {
      const t = timers.current.get(id)
      if (t === undefined) { meddela(angrat); return false }
      avbrytUppskjutet(t); timers.current.delete(id); ta()
    })
  }
  const flera = (ids: string[], text: string, gor: () => Promise<void>) => {
    setBorta((b) => new Set([...b, ...ids]))
    const ta = () => setBorta((b) => { const n = new Set(b); ids.forEach((i) => n.delete(i)); return n })
    const nyckel = ids.join(',')
    const timer = skjutUpp(async () => {
      timers.current.delete(nyckel)
      try { await gor() } catch (e) { meddelaFel(`Det gick inte att spara. ${felText(e)}`) }
      ta(); setVersion((v) => v + 1)
    })
    timers.current.set(nyckel, timer)
    meddela(text, () => {
      const t = timers.current.get(nyckel)
      if (t === undefined) { meddela('De ligger redan i papperskorgen.'); return false }
      avbrytUppskjutet(t); timers.current.delete(nyckel); ta()
    })
  }
  const direkt = async (id: string, gor: () => Promise<string>) => {
    setArbetar(id)
    try { meddela(await gor()) } catch (e) { meddelaFel(`Det gick inte att spara. ${felText(e)}`) }
    setArbetar(''); setVersion((v) => v + 1)
  }

  const alla = dok ?? []
  const aktiva = alla.filter((d) => !d.borttagen)
  const korg = alla.filter((d) => d.borttagen && !borta.has(d.id))
  const galler = gallande(alla)
  const attGallra = aktiva.filter(kanGallras)
  const kanTasBort = (d: Dok) => franMoten.has(d.id) && !d.borttagen
  const motesdok = aktiva.filter((d) => kanTasBort(d) && !borta.has(d.id))
  const s = sok.trim().toLowerCase()
  const synliga = aktiva.filter((d) => !borta.has(d.id) && (!baraGallra || kanGallras(d)) && (baraGallra || !sort || d.typ === sort)
    && (!s || `${d.titel} ${typnamn(d.typ)} ${d.datum ? `${dag(d.datum)} ${d.datum.slice(0, 4)}` : ''}`.toLowerCase().includes(s)))
  const sorter = [...new Set(aktiva.map((d) => d.typ))].map((x) => ({ typ: x, namn: typnamn(x), antal: aktiva.filter((d) => d.typ === x).length })).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'))
  const lista = useFler(synliga.length)
  const attSaga = avtal.filter((a) => !borta.has(a.id))
  const beslutFran = (d: Dok) => { try { sessionStorage.setItem(BESLUT_FRAN, d.id) } catch { /* formuläret öppnas ändå */ } ga('beslut') }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Dokument och avtal"
        ingress="Protokoll, stadgar, försäkring och avtal."
        forklaring={<>
          <p>Alla i styrelsen och revisorn kan läsa dokumenten. Utskrifter och förslag från inspelade möten läser bara styrelsen. Protokoll, stadgar och årsredovisningar sparas för gott.</p>
          <p>Annat kan läggas i papperskorgen. Att radera något för gott ur papperskorgen kräver att två ordinarie ledamöter säger ja.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!dok && !fel && <Skelett rader={3} />}

      {dok && farSkriva && (
        ny === 'ett'
          ? <NyttDokument foreningId={foreningId} klar={(text) => { setNy(''); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
          : ny === 'flera'
          ? <FleraDokument foreningId={foreningId} finns={alla} klar={(text) => { setNy(''); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
          : <div className="mb-10 flex flex-wrap gap-x-4 gap-y-3"><Knapp variant="primar" onClick={() => setNy('ett')}>Lägg till ett dokument</Knapp><Knapp onClick={() => setNy('flera')}>Lägg in flera på en gång</Knapp></div>
      )}

      {dok && farSkriva && attGallra.length > 0 && (
        <Kort className="mb-10">
          <p className="font-bold">{attGallra.length === 1 ? 'En ansökan är äldre än två år' : `${attGallra.length} ansökningar är äldre än två år`}</p>
          <p className="mt-1 max-w-prose text-muted">Ansökningar om andrahand och medlemskap innehåller personuppgifter. Styrsam föreslår att de läggs i papperskorgen om ni inte behöver dem längre. Beslutet står kvar i protokollet. Styrsam tar aldrig bort något själv.</p>
          <div className="mt-4"><Knapp onClick={() => setBaraGallra((b) => !b)}>{baraGallra ? 'Visa alla dokument' : 'Visa bara ansökningarna'}</Knapp></div>
        </Kort>
      )}

      {dok && farSkriva && motesdok.length > 0 && !baraGallra && (
        <div className="mb-10" data-test="motesdokument-ta-bort"><Kort>
          <p className="font-bold">{motesdok.length === 1 ? 'Ett dokument från ett inspelat möte behövs inte längre' : `${motesdok.length} dokument från inspelade möten behövs inte längre`}</p>
          <p className="mt-1 max-w-prose text-muted">Protokollet är justerat, och det är protokollet som gäller. Utskriften och förslaget återger ordagrant det som sades, ofta med namn. Styrsam föreslår att de läggs i papperskorgen, men tar aldrig bort något själv.</p>
          <ul className="mt-3 list-disc space-y-1 pl-6">{motesdok.map((d) => <li key={d.id}>{d.titel}</li>)}</ul>
          <div className="mt-4"><Knapp onClick={() => flera(motesdok.map((d) => d.id),
            `${motesdok.length === 1 ? 'Dokumentet läggs' : `De ${motesdok.length} dokumenten läggs`} i papperskorgen om ${angraTid()}. Där kan de läggas tillbaka.`,
            async () => { for (const d of motesdok) await kastaDokument(d.id) })}>Lägg {motesdok.length === 1 ? 'det' : 'dem'} i papperskorgen</Knapp></div>
        </Kort></div>
      )}

      {dok && attSaga.length > 0 && !baraGallra && (
        <section aria-labelledby="avtal-rubrik" className="mb-10">
          <h2 id="avtal-rubrik" className="text-h3">Avtal och när de ska sägas upp</h2>
          <ul className="mt-3 ark">
            {attSaga.map((a) => {
              const d = a.sagUppSenast ? dagarTill(a.sagUppSenast) : null
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3">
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

      {dok && aktiva.length > 0 && (
        <section aria-labelledby="dok-rubrik">
          <h2 id="dok-rubrik" className="text-h3">{baraGallra ? 'Ansökningar som kan gallras' : 'Alla dokument'}</h2>
          {!baraGallra && (
            <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-4">
              <label className="block w-full max-w-md sm:w-96">
                <span className="mb-2 block font-bold">Sök bland dokumenten</span>
                <input type="search" value={sok} onChange={(e) => { setSok(e.target.value); lista.fran() }} className={inmatning} />
              </label>
              {/* Valet behövs först när dokumenten är så många att man måste leta. */}
              {aktiva.length > 12 && sorter.length > 1 && (
                <label className="block w-full max-w-md sm:w-64">
                  <span className="mb-2 block font-bold">Sort</span>
                  <select value={sort} onChange={(e) => { setSort(e.target.value); lista.fran() }} className={inmatning} data-test="dokument-sort">
                    <option value="">Alla sorter ({aktiva.length})</option>
                    {sorter.map((x) => <option key={x.typ} value={x.typ}>{x.namn} ({x.antal})</option>)}
                  </select>
                </label>
              )}
            </div>
          )}
          {synliga.length === 0
            ? <p className="mt-4 text-muted">{baraGallra ? 'Inget kvar att gallra.' : 'Inget dokument stämmer med sökningen. Pröva ett kortare ord.'}</p>
            : (
              <ul className="mt-4 ark">
                {synliga.slice(0, lista.visas).map((d) => {
                  const g = galler.get(d.id)
                  return (
                    <li key={d.id} className="flex flex-wrap items-center gap-3">
                      <span className="min-w-full flex-1 sm:min-w-48">
                        <span className="block font-bold">{d.titel}</span>
                        <span className="text-help text-muted">
                          {typnamn(d.typ)}{d.datum ? `, ${dag(d.datum)} ${d.datum.slice(0, 4)}` : ''}.
                          {skyddadTyp(d.typ) && !farKastas(d) ? ' Sparas för gott.' : ''}
                        </span>
                        {(g !== undefined || kanGallras(d) || kanTasBort(d)) && (
                          <span className="mt-1 flex flex-wrap gap-2">
                            {kanTasBort(d) && <Markning ton="varning">Protokollet är justerat</Markning>}
                            {g === true && <Markning ton="klar">Gäller</Markning>}
                            {g === false && <Markning>Ersatt av en nyare</Markning>}
                            {kanGallras(d) && <Markning ton="varning">Kan gallras</Markning>}
                          </span>
                        )}
                        {d.forBoende && <span className="mt-1 flex"><Markning ton="mässing">Syns för de boende</Markning></span>}
                      </span>
                      <Knapp onClick={() => oppnaFil(d.filvag, meddela)}>Öppna</Knapp>
                      {farSkriva && d.typ === 'protokoll' && <Knapp onClick={() => beslutFran(d)}>Skriv in besluten</Knapp>}
                      {farSkriva && (farKastas(d) || kanVisasForBoende(d)) && (
                        <Mer om={d.titel}>
                          {kanVisasForBoende(d) && <Knapp variant="lank" onClick={() => boende(d)}>{d.forBoende ? 'Sluta visa för de boende' : 'Visa för de boende'}</Knapp>}
                          {farKastas(d) && <Knapp variant="lank" onClick={() => senare(d.id, `”${d.titel}” läggs i papperskorgen om ${angraTid()}. Där kan det läggas tillbaka.`,
                            () => kastaDokument(d.id), 'Det ligger redan i papperskorgen.')}>Lägg i papperskorgen</Knapp>}
                        </Mer>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          {lista.knapp}
        </section>
      )}
      {dok && aktiva.length === 0 && attSaga.length === 0 && (
        <Kort><p className="font-bold">Inga dokument än</p><p className="mt-1 text-muted">{farSkriva ? 'Börja med stadgarna, det senaste protokollet och försäkringsbrevet. Ett foto med telefonen går bra. Har ni många filer på datorn lägger ni in dem på en gång.' : 'Styrelsen lägger in dokumenten här.'}</p></Kort>
      )}

      {dok && korg.length > 0 && (
        <section aria-labelledby="korg-rubrik" className="mt-12 border-t border-line pt-8">
          <h2 id="korg-rubrik" className="text-h3">Papperskorgen</h2>
          <p className="mt-2 max-w-prose text-muted">Det som ligger här syns inte bland dokumenten och påminner inte. Det kan läggas tillbaka när som helst. Att radera för gott kräver att två ordinarie ledamöter säger ja.</p>
          <div className="mt-4"><Knapp onClick={() => setVisaKorg((v) => !v)}>{visaKorg ? 'Dölj papperskorgen' : `Visa papperskorgen (${korg.length})`}</Knapp></div>
          {visaKorg && (
            <ul className="mt-4 ark">
              {korg.map((d) => {
                const begard = giltigBegaran(d)
                const avMig = begard && d.raderingBegardAv === mig.personId
                return (
                  <li key={d.id}>
                    <p className="font-bold">{d.titel}</p>
                    <p className="text-help text-muted">{typnamn(d.typ)}. Lades i papperskorgen {dag(d.borttagen!)} av {namn(d.borttagenAv)}.</p>
                    {begard && (
                      <p className="mt-2 flex items-start gap-2 text-help font-bold">
                        <Ikon namn="varning" className="mt-0.5 size-4 shrink-0" />
                        {avMig ? 'Du har bett om att radera det för gott. En annan i styrelsen behöver också säga ja.'
                          : `${namn(d.raderingBegardAv)} vill radera det för gott. Säger du också ja raderas filen och går inte att få tillbaka.`}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Knapp onClick={() => oppnaFil(d.filvag, meddela)}>Öppna</Knapp>
                      {farSkriva && <Knapp disabled={arbetar === d.id} onClick={() => direkt(d.id, async () => { await aterstallDokument(d.id); return `”${d.titel}” är tillbaka bland dokumenten.` })}>Lägg tillbaka</Knapp>}
                      {farSkriva && arOrdinarie(mig.roll) && !begard && <Knapp variant="lank" disabled={arbetar === d.id} onClick={() => direkt(d.id, async () => {
                        await raderaDokument(d.id)
                        return `Du har bett om att radera ”${d.titel}”. En annan ordinarie ledamot behöver också säga ja. Det står på deras Idag.`
                      })}>Radera för gott</Knapp>}
                      {farSkriva && arOrdinarie(mig.roll) && begard && !avMig && <Knapp variant="fara" onClick={() => senare(d.id, `”${d.titel}” raderas för gott om ${angraTid()}.`,
                        async () => { await raderaDokument(d.id) }, 'Det är redan raderat.')}>Ja, radera för gott</Knapp>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

function NyttDokument({ foreningId, klar }: { foreningId: string; klar: (text: string) => void }) {
  const [val, setVal] = useState<Val>(tomtVal)
  const [typ, setTyp] = useState('protokoll')
  const [titel, setTitel] = useState('')
  const [datum, setDatum] = useState('')
  const [motpart, setMotpart] = useState('')
  const [slut, setSlut] = useState('')
  const [tid, setTid] = useState('3')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState('')

  const valj = (v: Val) => {
    setVal(v)
    if (v.pdf && !titel) setTitel(v.pdf.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').slice(0, 200))
  }
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!harVal(val)) { setFel('Välj filen eller ta ett foto.'); return }
    if (valFel(val)) { setFel(valFel(val)); return }
    if (!titel.trim()) { setFel('Skriv vad dokumentet heter.'); return }
    const arAvtal = typ === 'avtal'
    if (arAvtal && (!motpart.trim() || !slut)) { setFel('Skriv vem avtalet är med och när det löper ut, så att Styrsam kan påminna om uppsägningen.'); return }
    setFel(''); setSparar(val.sidor.length > 0 ? 'Gör om fotona till en pdf' : 'Sparar dokumentet')
    let vag = ''
    try {
      const fil = await valTillFil(val)
      setSparar('Sparar dokumentet')
      vag = await laddaUpp(foreningId, 'dokument', fil)
      await sparaDokument(foreningId, {
        filvag: vag, typ, titel, datum: datum || null,
        avtal: arAvtal ? { motpart, slut, uppsagningstid: Math.max(0, Math.min(120, parseInt(tid, 10) || 0)) } : undefined,
      })
      klar(arAvtal
        ? `”${titel.trim()}” är sparat. Avtalet med ${motpart.trim()} syns överst, och på Idag när det är dags att säga upp det.`
        : typ === 'protokoll'
          ? `”${titel.trim()}” är sparat. Tryck Skriv in besluten vid protokollet, så påminner Styrsam om det som ska göras.`
          : `”${titel.trim()}” är sparat. Alla i styrelsen och revisorn kan läsa det.`)
    } catch (err) {
      if (vag) await taBortFil(vag)
      setFel(`Dokumentet sparades inte. ${felText(err)}`)
      setSparar('')
    }
  }

  return (
    <form onSubmit={spara} noValidate className="mb-10 space-y-5 kort rounded-card border border-ink bg-card p-5 sm:p-6">
      <h2 className="text-h3">Lägg till ett dokument</h2>
      <Filval etikett="Filen" val={val} satt={valj}
        hjalp="En pdf, eller ett foto av varje sida. Flera foton blir en pdf. På telefonen kan du fotografera direkt. Högst 20 MB." />
      <Falt etikett="Sorts dokument" hjalp={sparregel(typ)}>
        <select value={typ} onChange={(e) => setTyp(e.target.value)} className={inmatning}>
          {DOKTYPER.map(([id, namn]) => <option key={id} value={id}>{namn}</option>)}
        </select>
      </Falt>
      <Falt etikett="Vad dokumentet heter" hjalp="Till exempel Protokoll styrelsemöte 12 november.">
        <input required value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={200} className={inmatning} />
      </Falt>
      <Falt etikett="Datum på dokumentet" hjalp={['stadgar', 'forsakring', 'energideklaration'].includes(typ) ? 'Med datum visar Styrsam vilket som gäller.' : typ === 'ansokan' ? 'Med datum påminner Styrsam när den kan gallras.' : 'Frivilligt.'}>
        <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} />
      </Falt>
      {typ === 'avtal' && (
        <fieldset className="space-y-5 border-t border-line pt-5">
          <legend className="sr-only">Avtalet</legend>
          <Falt etikett="Vem avtalet är med">
            <input required value={motpart} onChange={(e) => setMotpart(e.target.value)} maxLength={200} className={inmatning} />
          </Falt>
          <Falt etikett="När avtalet löper ut" hjalp="Står ofta under avtalstid eller giltighet.">
            <input type="date" required value={slut} onChange={(e) => setSlut(e.target.value)} className={inmatning} />
          </Falt>
          <Falt etikett="Uppsägningstid i månader" hjalp="Styrsam räknar ut sista dagen att säga upp och visar den på Idag i god tid.">
            <input inputMode="numeric" value={tid} onChange={(e) => setTid(e.target.value.replace(/\D/g, '').slice(0, 3))} className={inmatning} />
          </Falt>
        </fieldset>
      )}
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={!!sparar}>{sparar || 'Spara dokumentet'}</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------- beslut */

export function BeslutSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [beslut, setBeslut] = useState<LiveBeslut[] | null>(null)
  const [ledamoter, setLedamoter] = useState<Ledamot[]>([])
  const [dok, setDok] = useState<Dok[]>([])
  const [fel, setFel] = useState('')
  // Kommer man från ett protokoll öppnas formuläret med protokollet valt.
  const [fran] = useState(() => { try { const v = sessionStorage.getItem(BESLUT_FRAN); sessionStorage.removeItem(BESLUT_FRAN); return v ?? '' } catch { return '' } })
  const [ny, setNy] = useState(farSkriva && !!fran)
  const [klara, setKlara] = useState<Set<string>>(new Set())
  const [andras, setAndras] = useState('')
  const [gjorda, setGjorda] = useState<LiveBeslut[] | null>(null)
  const timers = useRef(new Map<string, number>())
  const [version, setVersion] = useState(0)
  const [finnsGjorda, setFinnsGjorda] = useState(false)
  useEffect(() => {
    let slut = false
    void finnsAvslutat('beslut', foreningId).then((v) => { if (!slut) setFinnsGjorda(v) })
    return () => { slut = true }
  }, [foreningId, version])
  // Den ansvarige och de ordinarie ledamöterna bockar av. Suppleanter bockar av det de själva är ansvariga för.
  const ordinarie = arOrdinarie(mig.roll)
  const visaGjorda = async () => {
    if (gjorda) { setGjorda(null); return }
    try { setGjorda(await hamtaGenomfordaBeslut(foreningId)) } catch (e) { meddelaFel(`Listan kunde inte hämtas. ${felText(e)}`) }
  }

  useEffect(() => {
    let slut = false
    Promise.all([hamtaBeslut(foreningId), hamtaStyrelsen(foreningId), hamtaDokument(foreningId).catch(() => [])])
      .then(([b, l, d]) => { if (!slut) { setBeslut(b); setLedamoter(l.filter((x) => STYRELSEROLLER.includes(x.roll))); setDok(d); setFel('') } })
      .catch((e) => { if (!slut) setFel(felText(e)) })
    return () => { slut = true }
  }, [foreningId, version])

  const protokoll = dok.filter((d) => !d.borttagen && d.typ === 'protokoll')
    .sort((a, b) => (b.datum ?? b.uppladdad).localeCompare(a.datum ?? a.uppladdad))
  const namn = (id: string | null) => (id ? ledamoter.find((l) => l.personId === id)?.namn ?? 'en tidigare ledamot' : null)
  const genomfort = (b: LiveBeslut) => {
    setKlara((k) => new Set(k).add(b.id))
    const ta = () => setKlara((k) => { const n = new Set(k); n.delete(b.id); return n })
    const timer = skjutUpp(async () => {
      timers.current.delete(b.id)
      try { await beslutGenomfort(b.id) } catch (e) { meddelaFel(`Det gick inte att spara. ${felText(e)}`) }
      ta(); setVersion((v) => v + 1)
    })
    timers.current.set(b.id, timer)
    meddela(`Beslutet är genomfört och sparas om ${angraTid()}. Det flyttas till Genomförda beslut och finns kvar när ni tar ut föreningens uppgifter.`, () => {
      const t = timers.current.get(b.id)
      if (t === undefined) { meddela('Det är redan sparat som genomfört.'); return false }
      avbrytUppskjutet(t); timers.current.delete(b.id); ta()
    })
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Beslut att följa upp"
        ingress="Det styrelsen har bestämt och som någon ska göra."
        forklaring={<p>Skriv in beslutet med vem som är ansvarig och när det ska följas upp. Det du är ansvarig för syns på Idag två veckor innan.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!beslut && !fel && <Skelett rader={3} />}
      {beslut && farSkriva && (
        ny
          ? <NyttBeslut mig={mig} foreningId={foreningId} ledamoter={ledamoter} protokoll={protokoll} startProtokoll={fran}
              sparat={(text) => { meddela(text); setVersion((v) => v + 1) }} klar={() => setNy(false)} />
          : <div className="mb-10"><Knapp variant="primar" onClick={() => setNy(true)}>Skriv in ett beslut</Knapp></div>
      )}
      {beslut && beslut.length === 0 && (
        <Kort ton="klar"><p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inga beslut väntar på uppföljning</p><p className="mt-1 max-w-prose">Skriv in besluten efter mötet, med vem som ansvarar och när. Två veckor innan står de på Idag hos den som ansvarar.</p></Kort>
      )}
      {beslut && beslut.length > 0 && (
        <ul className="ark">
          {beslut.map((b) => {
            const d = b.uppfoljning ? dagarTill(b.uppfoljning) : null
            const prot = b.dokumentId ? dok.find((x) => x.id === b.dokumentId && !x.borttagen) : undefined
            return (
              <li key={b.id}>
                <p className="max-w-prose font-bold">{b.text}</p>
                <p className={`mt-1 text-help ${d !== null && d < 0 ? 'font-bold text-err' : 'text-muted'}`}>
                  {namn(b.ansvarigId) ? `${namn(b.ansvarigId)}${b.ansvarigId === mig.personId ? ' (du)' : ''} är ansvarig. ` : 'Ingen är ansvarig. '}{uppfoljText(b)}
                </p>
                {prot && <p className="mt-1 text-help text-muted">Står i protokollet från {prot.titel.replace(/^protokoll\s+(från\s+)?/i, '').replace(/^./, (c) => c.toLowerCase())}{b.paragraf ? `, ${b.paragraf}` : ''}.</p>}
                {!prot && b.paragraf === 'Mellan möten' && <p className="mt-1 text-help text-muted">Beslutat mellan möten. Alla ordinarie ledamöter svarade, och ingen sa nej.</p>}
                {(b.reservationer ?? []).map((r, i) => <p key={i} className="mt-1 text-help text-muted" data-test="beslut-reservation">{r.namn} reserverade sig mot beslutet.{r.skal ? ` Skäl: ${r.skal}` : ''}</p>)}
                {andras === b.id ? (
                  <AndraBeslut b={b} ledamoter={ledamoter} mig={mig} klar={(text) => { setAndras(''); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
                    {klara.has(b.id) ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Genomfört</Markning>
                      : farSkriva && (ordinarie || b.ansvarigId === mig.personId) ? <Knapp onClick={() => genomfort(b)}>Det är genomfört</Knapp> : null}
                    {farSkriva && !klara.has(b.id) ? (
                      <Mer om={b.text}>
                        <Knapp variant="lank" onClick={() => setAndras(b.id)}>Ändra<span className="sr-only"> beslutet</span></Knapp>
                        {prot && <Knapp variant="lank" onClick={() => oppnaFil(prot.filvag, meddela)}>Öppna protokollet</Knapp>}
                      </Mer>
                    ) : prot && <Knapp variant="lank" onClick={() => oppnaFil(prot.filvag, meddela)}>Öppna protokollet</Knapp>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {beslut && finnsGjorda && (
        <section className="mt-10">
          <Knapp variant="lank" onClick={visaGjorda}>{gjorda ? 'Dölj genomförda beslut' : 'Visa genomförda beslut'}</Knapp>
          {gjorda && (gjorda.length === 0
            ? <p className="mt-3 text-muted">Inga beslut är markerade som genomförda än.</p>
            : (
              <ul className="mt-4 ark">
                {gjorda.map((b) => (
                  <li key={b.id}>
                    <p className="max-w-prose">{b.text}</p>
                    <p className="mt-1 text-help text-muted">{b.status === 'avbrutet' ? 'Avbrutet' : 'Genomfört'}{namn(b.ansvarigId) ? `. ${namn(b.ansvarigId)} var ansvarig` : ''}{b.uppfoljning ? `. Skulle följas upp ${dag(b.uppfoljning)} ${b.uppfoljning.slice(0, 4)}` : ''}.</p>
                  </li>
                ))}
              </ul>
            ))}
        </section>
      )}
    </div>
  )
}

function AndraBeslut({ b, ledamoter, mig, klar }: { b: LiveBeslut; ledamoter: Ledamot[]; mig: Mig; klar: (text: string) => void }) {
  const [text, setText] = useState(b.text)
  const [ansvarig, setAnsvarig] = useState(b.ansvarigId ?? '')
  const [datum, setDatum] = useState(b.uppfoljning ?? '')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const personer = [...new Map(ledamoter.map((l) => [l.personId, l.namn])).entries()]
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 3) { setFel('Skriv vad styrelsen beslutade.'); return }
    setFel(''); setSparar(true)
    try {
      await andraBeslut(b.id, { text, ansvarigId: ansvarig || null, uppfoljning: datum || null })
      klar('Beslutet är ändrat.')
    } catch (err) {
      setFel(`Ändringen sparades inte. ${felText(err)}`); setSparar(false)
    }
  }
  return (
    <form onSubmit={spara} noValidate className="mt-3 space-y-5 kort rounded-card border border-ink bg-card p-4">
      <Falt etikett="Vad styrelsen beslutade">
        <textarea required minLength={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} className={inmatning} />
      </Falt>
      <Falt etikett="Vem som ser till att det blir gjort">
        <select value={ansvarig} onChange={(e) => setAnsvarig(e.target.value)} className={inmatning}>
          {b.ansvarigId && !personer.some(([id]) => id === b.ansvarigId) && <option value={b.ansvarigId}>En tidigare ledamot</option>}
          {personer.map(([id, n]) => <option key={id} value={id}>{n}{id === mig.personId ? ' (du)' : ''}</option>)}
          <option value="">Ingen särskild</option>
        </select>
      </Falt>
      <Falt etikett="När det ska följas upp">
        <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara ändringen'}</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

function NyttBeslut({ mig, foreningId, ledamoter, protokoll, startProtokoll, sparat, klar }: {
  mig: Mig; foreningId: string; ledamoter: Ledamot[]; protokoll: Dok[]; startProtokoll: string
  sparat: (text: string) => void; klar: () => void
}) {
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string }>(`beslut:${foreningId}`))
  const [text, setText] = useState(forra?.text ?? '')
  const slang = useUtkast(`beslut:${foreningId}`, { text }, text.trim() !== '')
  const [ansvarig, setAnsvarig] = useState(mig.personId)
  const [datum, setDatum] = useState('')
  const [prot, setProt] = useState(startProtokoll && protokoll.some((p) => p.id === startProtokoll) ? startProtokoll : '')
  const [paragraf, setParagraf] = useState('')
  const [antal, setAntal] = useState(0)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const ruta = useRef<HTMLTextAreaElement>(null)
  const personer = [...new Map(ledamoter.map((l) => [l.personId, l.namn])).entries()]
  // Protokollet kan ha laddats efter att formuläret öppnades.
  useEffect(() => { if (!prot && startProtokoll && protokoll.some((p) => p.id === startProtokoll)) setProt(startProtokoll) }, [protokoll, startProtokoll, prot])

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 3) { setFel('Skriv vad styrelsen beslutade.'); return }
    setFel(''); setSparar(true)
    try {
      await sparaBeslut(foreningId, { text, ansvarigId: ansvarig || null, uppfoljning: datum || null, dokumentId: prot || null, paragraf })
      const vem = personer.find(([id]) => id === ansvarig)?.[1]
      sparat(`${datum && vem ? `Beslutet är sparat. ${vem === mig.namn ? 'Du' : vem} ser det på Idag två veckor före ${dag(datum)}.` : 'Beslutet är sparat i listan.'} Skriv in nästa, eller tryck Klar.`)
      slang(); setForra(null)
      setText(''); setDatum(''); setParagraf(''); setAntal((n) => n + 1)
      ruta.current?.focus()
    } catch (err) {
      setFel(`Beslutet sparades inte. ${felText(err)}`)
    }
    setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate className="mb-10 space-y-5 kort rounded-card border border-ink bg-card p-5 sm:p-6">
      <h2 className="text-h3">Skriv in ett beslut</h2>
      {forra && <UtkastRad borjaOm={() => { slang(); setText(''); setForra(null) }} />}
      {antal > 0 && <p role="status" className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />{antal === 1 ? 'Ett beslut sparat' : `${antal} beslut sparade`}</p>}
      {protokoll.length > 0 && (
        <Falt etikett="Står i protokollet" hjalp="Då kan alla öppna protokollet direkt från beslutet.">
          <select value={prot} onChange={(e) => setProt(e.target.value)} className={inmatning}>
            <option value="">Inget protokoll valt</option>
            {protokoll.map((p) => <option key={p.id} value={p.id}>{p.titel}{p.datum ? `, ${dag(p.datum)} ${p.datum.slice(0, 4)}` : ''}</option>)}
          </select>
        </Falt>
      )}
      {prot && (
        <Falt etikett="Paragraf" hjalp="Frivilligt, till exempel § 7.">
          <input value={paragraf} onChange={(e) => setParagraf(e.target.value)} maxLength={20} className={`${inmatning} max-w-40`} />
        </Falt>
      )}
      <Falt etikett="Vad styrelsen beslutade" hjalp="Som det står i protokollet, till exempel Byta lås till cykelrummet före årsskiftet.">
        <textarea ref={ruta} required minLength={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} className={inmatning} />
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
        <Knapp variant="lank" onClick={klar}>{antal > 0 ? 'Klar' : 'Avbryt'}</Knapp>
      </div>
    </form>
  )
}
