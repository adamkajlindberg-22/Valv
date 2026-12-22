import { useEffect, useState } from 'react'
import { Falt, inmatning, Knapp } from '../../ui'
import { startKlar } from '../../start'
import { visaSom } from '../klient'
import { LiveFormular, LiveInbjudan, Styrelsen } from '../LiveApp'
import { MittArende } from '../MittArende'
import { Boendesidan } from '../FranStyrelsen'
import { ARENDE_NYCKEL, forberedInbjudan, formularNyckel, INBJUDAN_NYCKEL, NY_LEDAMOT_EPOST, sattLage, type Abonnemangslage } from './server'

// Visningsläget: den riktiga appen med en påhittad förening. Överst väljer man vem man är,
// och allt under raden är exakt det den personen skulle se. Inget sparas.

type Vem = { id: string; namn: string; om: string; auth?: string; vy: 'styrelse' | 'medlem' | 'arende' | 'boende' | 'inbjudan' }

const VEM: Vem[] = [
  { id: 'p1', auth: 'u-p1', vy: 'styrelse', namn: 'Birgitta Holm, ordförande', om: 'Får göra allt i styrelsen. Hon får också bjuda in nya ledamöter, avsluta uppdrag och beställa Styrsam.' },
  { id: 'p2', auth: 'u-p2', vy: 'styrelse', namn: 'Erik Sandberg, sekreterare', om: 'Sköter dokument och protokoll. Han är firmatecknare och får därför också bjuda in. Hans bror äger elfirman, så han attesterar inte deras fakturor.' },
  { id: 'p3', auth: 'u-p3', vy: 'styrelse', namn: 'Anna Ek, kassör', om: 'Har lagt in två av fakturorna. Dem kan hon inte attestera själv, det gör någon annan.' },
  { id: 'p4', auth: 'u-p4', vy: 'styrelse', namn: 'Johan Nilsson, ledamot', om: 'Attesterar, svarar på ärenden och följer upp beslut. Han får inte bjuda in eller beställa.' },
  { id: 'p6', auth: 'u-p6', vy: 'styrelse', namn: 'Per Åström, suppleant', om: 'Ser allt och kan svara på ärenden, men attesterar inte. Styrelsen har inte beslutat att suppleanter får göra det.' },
  { id: 'p8', auth: 'u-p8', vy: 'styrelse', namn: 'Gunnar Berglund, revisor', om: 'Kan läsa allt och ladda ner, men inte ändra något.' },
  { id: 'medlem', vy: 'medlem', namn: 'En medlem som skickar ett ärende', om: 'Ser bara formuläret som de boende når via QR-koden. Det som skickas hamnar under Ärenden hos styrelsen, och medlemmen får en egen länk till ärendet.' },
  { id: 'folj', vy: 'arende', namn: 'En medlem som följer sitt ärende', om: 'Margareta Dahl har fått svar från styrelsen och skrivit tillbaka. Med sin egen länk ser hon bara sitt ärende, utan konto, och inte vem i styrelsen som skrev.' },
  { id: 'boende', vy: 'boende', namn: 'En boende som läser nyheterna', om: 'Sidan Från styrelsen, som de boende når med QR-koden i trapphuset. Där finns nyheterna, stadgarna och årsredovisningen, och knappen för att skriva till styrelsen. Ingen behöver logga in, och inga namn syns.' },
  { id: 'inbjudan', vy: 'inbjudan', namn: 'En ny ledamot som har fått en inbjudan', om: `Sara Lindqvist är inbjuden av Birgitta. Skriv adressen ${NY_LEDAMOT_EPOST} och sedan vilka sex siffror som helst som kod.` },
]

const NY: Vem = { id: 'ny', vy: 'styrelse', namn: 'Sara Lindqvist, ny ledamot', om: 'Sara Lindqvist har tackat ja och är nu ledamot.' }

const LAGEN: { id: Abonnemangslage; namn: string; om: string }[] = [
  { id: 'aktiv', namn: 'Beställt och betalt', om: 'Allt fungerar som vanligt.' },
  { id: 'prov', namn: 'Provperiod', om: 'Provperioden har 45 dagar kvar. Ordföranden ser hur man beställer.' },
  { id: 'respit', namn: 'Provperioden är slut', om: 'Läsläge. Attest och svar till medlemmar fungerar i 20 dagar till.' },
  { id: 'last', namn: 'Låst', om: 'Läsläge. Allt går att läsa och ladda ner, men inget går att ändra.' },
]

// En kort rundtur genom det som skiljer Styrsam: spärren, attesten och rapporten till revisorn.
// Den går att hoppa över och stänga, och varje steg byter person och sida åt den som tittar.
const RUNDTUR: { vem: string; sida: string; rubrik: string; text: string; knapp: string }[] = [
  { vem: 'p4', sida: 'idag', rubrik: 'Två fakturor är spärrade',
    text: 'Hissfirman har skickat en faktura till ett annat bankgiro än förut. Den andra ska betalas till ett bankgiro som en annan förening har larmat om. Styrsam spärrar båda tills någon i styrelsen har kontrollerat dem.',
    knapp: 'Visa de spärrade fakturorna' },
  { vem: 'p4', sida: 'ekonomi', rubrik: 'Attestera med två tryck',
    text: 'Kassören Anna lade in fakturan från Lindgrens Fastighetsservice. Hon får inte attestera den själv, men Johan får. Tryck på Attestera vid fakturan och bekräfta.',
    knapp: 'Visa fakturorna som Johan' },
  { vem: 'p1', sida: 'kontroll', rubrik: 'Rapporten till revisorn',
    text: 'Varje attest, spärr och kontrollerat bankgiro samlas i en rapport som går att skriva ut till revisorn och stämman.',
    knapp: 'Visa kontrollrapporten' },
]

// Raden överst ska ta så lite plats som möjligt: valen under personen är korta länkar på en rad.
const LITEN_LANK = 'inline-flex min-h-11 cursor-pointer items-center text-[1rem] font-bold underline decoration-brass decoration-1 underline-offset-4 hover:decoration-2 after:!hidden'

function Rundtur({ visa }: { visa: (vem: string, sida: string) => void }) {
  const [steg, setSteg] = useState(0)
  const [lage, setLage] = useState<'av' | 'pa' | 'klar'>('av')
  // Rundturen börjar hopfälld, så att raden överst inte skjuter ner appen på telefonen.
  if (lage === 'klar') return null
  if (lage === 'av') return (
    <button type="button" className={LITEN_LANK} onClick={() => { setLage('pa'); visa(RUNDTUR[0].vem, RUNDTUR[0].sida) }}>Gå en rundtur</button>
  )
  const s = RUNDTUR[steg]
  const sist = steg === RUNDTUR.length - 1
  return (
    <div data-test="rundtur" className="mb-3 mt-2 basis-full rounded-card border border-line bg-card p-4 md:max-w-xl">
      <p className="text-help text-muted">Rundtur, steg {steg + 1} av {RUNDTUR.length}</p>
      <h2 className="mt-1 text-h3">{s.rubrik}</h2>
      <p className="mt-2">{s.text}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp variant="lank" onClick={() => visa(s.vem, s.sida)}>{s.knapp}</Knapp>
        {!sist && <Knapp variant="lank" onClick={() => { setSteg(steg + 1); visa(RUNDTUR[steg + 1].vem, RUNDTUR[steg + 1].sida) }}>Nästa steg</Knapp>}
        <Knapp variant="lank" onClick={() => setLage('klar')}>{sist ? 'Stäng rundturen' : 'Hoppa över rundturen'}</Knapp>
      </div>
    </div>
  )
}

export function Visning() {
  const [vemId, setVemId] = useState('p1')
  const [lage, setLage] = useState<Abonnemangslage>('aktiv')
  const [version, setVersion] = useState(0)
  const [klar, setKlar] = useState(false)
  // Länken som medlemmen fick i formuläret. Den öppnas här, så att inget som har skickats försvinner.
  const [arendeNyckel, setArendeNyckel] = useState(ARENDE_NYCKEL)
  const vem = VEM.find((v) => v.id === vemId) ?? NY

  useEffect(() => {
    let borta = false
    setKlar(false)
    ;(async () => {
      // Den nya ledamoten är redan inloggad sedan hon tackade ja.
      if (vem !== NY) await visaSom(vem.auth ?? null)
      if (vem.vy === 'inbjudan') forberedInbjudan()
      if (!borta) { setKlar(true); startKlar() }
    })()
    return () => { borta = true }
  }, [vem, version])

  const bytLage = (l: Abonnemangslage) => { sattLage(l); setLage(l); setVersion((n) => n + 1) }
  // Den nya ledamoten har tackat ja: då visas appen som hon ser den, inloggad.
  const efterJa = () => { location.hash = 'idag'; setVemId('ny') }
  const styrelsevy = vem.vy === 'styrelse'
  const lageOm = LAGEN.find((l) => l.id === lage)!
  const visa = (vemNy: string, sida: string) => {
    location.hash = sida
    setVemId(vemNy)
    requestAnimationFrame(() => document.querySelector('main')?.scrollIntoView({ block: 'start' }))
  }

  return (
    <>
      <section aria-label="Visningsläge" className="utskrift-dold visningsrad px-5 pb-1 pt-3 md:px-10">
        <div className="visningsrad-in">
          <div className="visningsrad-val">
          {/* Länken står i meningen, så att rutan inte blir högre på telefonen. */}
          <p data-test="visning-registrera" className="visningsrad-text"><span className="font-bold">Visningsläge.</span> <span className="text-muted">Påhittad förening, inget sparas.</span>{' '}
            <a href="../#registrera" className="py-3 font-bold underline decoration-brass decoration-1 underline-offset-4">Registrera föreningen</a></p>
          <div className="visningsrad-vem mt-2 md:mt-0">
            <Falt etikett="Du ser appen som" >
              <select className={inmatning} value={vemId === 'ny' ? '' : vemId} onChange={(e) => setVemId(e.target.value)}>
                {vemId === 'ny' && <option value="" disabled>{NY.namn}</option>}
                {VEM.map((v) => <option key={v.id} value={v.id}>{v.namn}</option>)}
              </select>
            </Falt>
          </div>
          </div>
          {!styrelsevy && <p className="visningsrad-om mt-2 text-help text-muted">{vem.om}</p>}
          <div className="visningsrad-lankar flex flex-wrap items-start gap-x-5">
          {styrelsevy && (
            <details className="open:basis-full">
              <summary className={LITEN_LANK}>Om rollen</summary>
              <p data-test="om-rollen" className="mb-3 max-w-prose">{vem.om}</p>
            </details>
          )}
          <Rundtur visa={visa} />
          <details className="open:basis-full">
            <summary className={LITEN_LANK}>
              {lage === 'aktiv' ? 'Prova läsläge' : `Abonnemang: ${lageOm.namn.toLowerCase()}`}
            </summary>
            <div className="mb-4 mt-2 space-y-4 md:max-w-xl">
              <Falt etikett="Föreningens abonnemang" hjalp={lageOm.om}>
                <select className={inmatning} value={lage} onChange={(e) => bytLage(e.target.value as Abonnemangslage)}>
                  {LAGEN.map((l) => <option key={l.id} value={l.id}>{l.namn}</option>)}
                </select>
              </Falt>
              <p className="text-muted">Allt du har gjort finns kvar när du byter person, så att du kan lägga in en faktura som kassör och attestera den som ordförande. Laddar du om sidan börjar allt om.</p>
              <Knapp variant="lank" onClick={() => location.reload()}>Börja om från början</Knapp>
            </div>
          </details>
          </div>
        </div>
      </section>
      {klar && (
        vemId === 'ny' ? <Styrelsen key={`ny-${version}`} />
          : vem.vy === 'medlem' ? <LiveFormular key={`medlem-${version}`} nyckel={formularNyckel()} oppnaArende={(k) => { setArendeNyckel(k); setVemId('folj'); scrollTo(0, 0) }} />
          : vem.vy === 'arende' ? <MittArende key={`folj-${arendeNyckel}-${version}`} nyckel={arendeNyckel} />
          : vem.vy === 'boende' ? <Boendesidan key={`boende-${version}`} nyckel={formularNyckel()} skriv={() => { setVemId('medlem'); scrollTo(0, 0) }} />
          : vem.vy === 'inbjudan' ? <LiveInbjudan key={`inbjudan-${version}`} nyckel={INBJUDAN_NYCKEL} efterJa={efterJa} />
          : <Styrelsen key={`${vemId}-${version}`} />
      )}
    </>
  )
}
