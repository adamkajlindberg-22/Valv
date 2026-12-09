import { useEffect, useState } from 'react'
import { Falt, inmatning, Knapp } from '../../ui'
import { startKlar } from '../../start'
import { visaSom } from '../klient'
import { LiveFormular, LiveInbjudan, Styrelsen } from '../LiveApp'
import { forberedInbjudan, formularNyckel, INBJUDAN_NYCKEL, NY_LEDAMOT_EPOST, sattLage, type Abonnemangslage } from './server'

// Visningsläget: den riktiga appen med en påhittad förening. Överst väljer man vem man är,
// och allt under raden är exakt det den personen skulle se. Inget sparas.

type Vem = { id: string; namn: string; om: string; auth?: string; vy: 'styrelse' | 'medlem' | 'inbjudan' }

const VEM: Vem[] = [
  { id: 'p1', auth: 'u-p1', vy: 'styrelse', namn: 'Birgitta Holm, ordförande', om: 'Får göra allt i styrelsen. Hon får också bjuda in nya ledamöter, avsluta uppdrag och beställa Styrsam.' },
  { id: 'p2', auth: 'u-p2', vy: 'styrelse', namn: 'Erik Sandberg, sekreterare', om: 'Sköter dokument och protokoll. Han är firmatecknare och får därför också bjuda in.' },
  { id: 'p3', auth: 'u-p3', vy: 'styrelse', namn: 'Anna Ek, kassör', om: 'Har lagt in två av fakturorna. Dem kan hon inte attestera själv, det gör någon annan.' },
  { id: 'p4', auth: 'u-p4', vy: 'styrelse', namn: 'Johan Nilsson, ledamot', om: 'Attesterar, svarar på ärenden och följer upp beslut. Han får inte bjuda in eller beställa.' },
  { id: 'p6', auth: 'u-p6', vy: 'styrelse', namn: 'Per Åström, suppleant', om: 'Ser allt och kan svara på ärenden, men attesterar inte. Styrelsen har inte beslutat att suppleanter får göra det.' },
  { id: 'p8', auth: 'u-p8', vy: 'styrelse', namn: 'Gunnar Berglund, revisor', om: 'Kan läsa allt och ladda ner, men inte ändra något.' },
  { id: 'medlem', vy: 'medlem', namn: 'En medlem som skickar ett ärende', om: 'Ser bara formuläret som de boende når via QR-koden. Det som skickas hamnar under Ärenden hos styrelsen.' },
  { id: 'inbjudan', vy: 'inbjudan', namn: 'En ny ledamot som har fått en inbjudan', om: `Sara Lindqvist är inbjuden av Birgitta. Skriv adressen ${NY_LEDAMOT_EPOST} och sedan vilka sex siffror som helst som kod.` },
]

const NY: Vem = { id: 'ny', vy: 'styrelse', namn: 'Sara Lindqvist, ny ledamot', om: 'Sara Lindqvist har tackat ja och är nu ledamot.' }

const LAGEN: { id: Abonnemangslage; namn: string; om: string }[] = [
  { id: 'aktiv', namn: 'Beställt och betalt', om: 'Allt fungerar som vanligt.' },
  { id: 'prov', namn: 'Provperiod', om: 'Provperioden har 45 dagar kvar. Ordföranden ser hur man beställer.' },
  { id: 'respit', namn: 'Provperioden är slut', om: 'Läsläge. Attest och svar till medlemmar fungerar i 20 dagar till.' },
  { id: 'last', namn: 'Låst', om: 'Läsläge. Allt går att läsa och ladda ner, men inget går att ändra.' },
]

export function Visning() {
  const [vemId, setVemId] = useState('p1')
  const [lage, setLage] = useState<Abonnemangslage>('aktiv')
  const [version, setVersion] = useState(0)
  const [klar, setKlar] = useState(false)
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
  const lageOm = LAGEN.find((l) => l.id === lage)!

  return (
    <>
      <section aria-label="Visningsläge" className="utskrift-dold border-b-2 border-brass bg-brass-soft px-5 py-4 md:px-10">
        <div className="mx-auto max-w-5xl">
          <p><span className="font-bold">Visningsläge.</span> <span className="text-muted">Påhittad förening, inget sparas.</span></p>
          <div className="mt-3 md:max-w-xl">
            <Falt etikett="Du ser appen som" hjalp={vem.om}>
              <select className={inmatning} value={vemId === 'ny' ? '' : vemId} onChange={(e) => setVemId(e.target.value)}>
                {vemId === 'ny' && <option value="" disabled>{NY.namn}</option>}
                {VEM.map((v) => <option key={v.id} value={v.id}>{v.namn}</option>)}
              </select>
            </Falt>
          </div>
          <details className="mt-3">
            <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-brass decoration-1 underline-offset-4">
              {lage === 'aktiv' ? 'Prova provperiod och läsläge' : `Abonnemang: ${lageOm.namn.toLowerCase()}`}
            </summary>
            <div className="mt-3 space-y-4 md:max-w-xl">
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
      </section>
      {klar && (
        vemId === 'ny' ? <Styrelsen key={`ny-${version}`} />
          : vem.vy === 'medlem' ? <LiveFormular key={`medlem-${version}`} nyckel={formularNyckel()} />
          : vem.vy === 'inbjudan' ? <LiveInbjudan key={`inbjudan-${version}`} nyckel={INBJUDAN_NYCKEL} efterJa={efterJa} />
          : <Styrelsen key={`${vemId}-${version}`} />
      )}
    </>
  )
}
