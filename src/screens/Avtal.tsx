import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { avtalLista, boarea, dagarTill, datumText, kr, uppsagningsbrev, type Avtal, type Jamforelse } from '../data'
import { Etikett, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp, angraTid } from '../ui'
import { Lage, Planerat } from '../Shell'
import { kort, lista, t } from '../motion'

const perKvm = (a: Avtal) => (a.kostnad == null ? null : Math.round(a.kostnad / boarea))

function lage(a: Avtal): 'over' | 'niva' | null {
  const egen = perKvm(a)
  if (!a.jamforelse || egen == null) return null
  return egen > a.jamforelse.kvartil3 ? 'over' : 'niva'
}

// Spridningen bland liknande föreningar: mittersta hälften som ett band, medianen som ett streck, er som en punkt.
function Spridning({ j, egen }: { j: Jamforelse; egen: number }) {
  const max = Math.ceil(Math.max(j.kvartil3, egen) * 1.25 / 10) * 10
  const x = (v: number) => `${(v / max) * 100}%`
  return (
    <figure className="mt-4">
      <div role="img" aria-label={`Hälften av ${j.foreningar} liknande föreningar betalar mellan ${j.kvartil1} och ${j.kvartil3} kronor per kvadratmeter. Mitten ligger på ${j.median}. Ni betalar ${egen}.`}
        className="relative h-14">
        <div className="absolute inset-x-0 top-6 h-2 rounded-full bg-line" />
        <div className="absolute top-5 h-4 rounded-full bg-ok-soft ring-1 ring-ok/40" style={{ left: x(j.kvartil1), width: `calc(${x(j.kvartil3)} - ${x(j.kvartil1)})` }} />
        <div className="absolute top-4 h-6 w-0.5 bg-ok" style={{ left: x(j.median) }} />
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={t('normal', { delay: 0.2 })}
          className="absolute top-[18px] size-5 -translate-x-1/2 rounded-full border-2 border-card bg-ink" style={{ left: x(egen) }} />
      </div>
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-help text-muted">
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-5 rounded-full bg-ok-soft ring-1 ring-ok/40" />Hälften av föreningarna</span>
        <span className="flex items-center gap-2"><span className="inline-block h-4 w-0.5 bg-ok" />Mitten, {j.median} kr</span>
        <span className="flex items-center gap-2"><span className="inline-block size-3 rounded-full bg-ink" />Ni, {egen} kr</span>
      </figcaption>
    </figure>
  )
}

export function AvtalSida() {
  const { ga, meddela } = useApp()
  const [lageBrev, setLageBrev] = useState<'inget' | 'utkast' | 'skickat'>('inget')
  const [delar, setDelar] = useState(true)
  const stad = avtalLista[0]
  const egen = perKvm(stad)!
  const dagar = dagarTill(stad.sagUppSenast!)
  const sorterade = [...avtalLista].sort((a, b) => (a.sagUppSenast ? +a.sagUppSenast : Infinity) - (b.sagUppSenast ? +b.sagUppSenast : Infinity))
  const total = avtalLista.reduce((s, a) => s + (a.kostnad ?? 0), 0)

  const vaxlaDelning = () => {
    const nytt = !delar
    setDelar(nytt)
    meddela(nytt ? 'Föreningen delar sina priser anonymt igen. Jämförelserna syns.' : 'Föreningen delar inte längre sina priser. Jämförelserna syns inte heller.', () => setDelar(!nytt))
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('huset')} titel="Avtalen"
        ingress="Alla föreningens avtal och när de senast måste sägas upp. Styrsam påminner er i god tid." />
      <div className="-mt-4 mb-8"><Lage finns /></div>

      <section aria-labelledby="stad" className="rounded-[12px] border border-brass/60 bg-card p-5 sm:p-6">
        <Markning ton="mässing"><Ikon namn="hjul" className="size-4" />Sista dag om {dagar} dagar</Markning>
        <h2 id="stad" className="mt-3 text-h3">Städavtalet måste sägas upp senast {datumText(stad.sagUppSenast!)}</h2>
        <p className="mt-2">Annars förlängs avtalet med {stad.motpart} ett år till, för {kr(stad.kostnad!)}.</p>
        {delar && stad.jamforelse && (
          <>
            <Planerat>Jämförelsen med andra föreningar finns inte än.</Planerat>
            <p className="mt-3">Ni betalar <strong>{egen} kronor per kvadratmeter</strong> om året. Hälften av {stad.jamforelse.foreningar} liknande föreningar betalar mellan {stad.jamforelse.kvartil1} och {stad.jamforelse.kvartil3} kronor. Med ett pris i mitten skulle föreningen spara ungefär {kr(Math.round((egen - stad.jamforelse.median) * boarea / 1000) * 1000)} om året.</p>
            <Spridning j={stad.jamforelse} egen={egen} />
          </>
        )}

        <div className="mt-6">
          <AnimatePresence mode="wait" initial={false}>
            {lageBrev === 'inget' && (
              <motion.div key="knapp" exit={{ opacity: 0 }} transition={t('snabb')}>
                <Knapp variant="primar" ikon="brev" onClick={() => setLageBrev('utkast')}>Skriv en uppsägning</Knapp>
              </motion.div>
            )}
            {lageBrev === 'utkast' && (
              <motion.div key="utkast" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}>
                <div data-ai-genererat="true" className="rounded-[12px] border border-line bg-bg p-6">
                  <div className="flex flex-wrap gap-2"><Markning ton="mässing">Skrivet av AI. Granska innan du skickar</Markning><Lage /></div>
                  <p className="mt-4 text-help text-muted">Till {uppsagningsbrev.till}</p>
                  <p className="mt-2 font-serif text-h4 font-semibold">{uppsagningsbrev.rubrik}</p>
                  {uppsagningsbrev.text.map((s) => <p key={s} className="mt-3">{s}</p>)}
                  <p className="mt-4 text-muted">{uppsagningsbrev.undertecknas}</p>
                </div>
                <p className="mt-4">Brevet går till Anna och dig för underskrift. Sedan skickar ni det med e-post och rekommenderat brev. Spara kvittot i Styrsam.</p>
                <div className="mt-4">
                  <Knapp variant="primar" onClick={() => { setLageBrev('skickat'); meddela(`Uppsägningen går till Anna och dig för underskrift om ${angraTid()}. Till dess kan du ångra.`, () => setLageBrev('utkast')) }}>Skicka för underskrift</Knapp>
                </div>
              </motion.div>
            )}
            {lageBrev === 'skickat' && (
              <motion.div key="skickat" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}>
                <Kort ton="klar">
                  <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Skickad för underskrift</p>
                  <p className="mt-1">När Anna och du har skrivit under är uppsägningen klar att skicka. Styrsam kan sedan förbereda en förfrågan om offert till tre städbolag.</p>
                </Kort>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section aria-labelledby="alla" className="mt-12">
        <h2 id="alla" className="text-h3">Alla avtal</h2>
        <p className="mt-1 text-muted">Sammanlagt {kr(total)} om året. Det som snart måste sägas upp står först.</p>
        <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-4 border-t border-line">
          {sorterade.map((a) => {
            const l = delar ? lage(a) : null
            const k = perKvm(a)
            return (
              <motion.li key={a.id} variants={kort} className="border-b border-line py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-bold">{a.namn}</span>
                  <span className="tabular-nums">{a.kostnad == null ? 'Inget avtal' : `${kr(a.kostnad)} om året`}</span>
                </div>
                <p className="mt-1 text-muted">{a.motpart}. {a.villkor}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {a.sagUppSenast && <Markning ton={dagarTill(a.sagUppSenast) < 60 ? 'mässing' : 'neutral'}>Säg upp senast {datumText(a.sagUppSenast)}</Markning>}
                  {l === 'over' && <Markning ton="varning">Dyrare än tre av fyra, {k} kr per kvm</Markning>}
                  {l === 'niva' && <Markning ton="klar">I nivå med andra, {k} kr per kvm</Markning>}
                </div>
                {a.id === 'av6' && <div className="mt-2"><Knapp variant="lank" onClick={() => ga('offerter')}>Jämför de tre offerterna</Knapp></div>}
              </motion.li>
            )
          })}
        </motion.ul>
      </section>

      <section aria-labelledby="dela" className="mt-12 rounded-[12px] border border-line bg-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="dela" className="text-h4">Jämför med andra föreningar</h2>
            <p className="mt-2">Föreningen delar sina priser anonymt med andra föreningar i Styrsam och får se deras i gengäld. Ni ser aldrig en enskild förening, bara spridningen, och bara när minst fem föreningar finns med.</p>
            <Planerat>Jämförelsen byggs när tillräckligt många föreningar är med för att den ska stämma.</Planerat>
          </div>
          <button role="switch" aria-checked={delar} aria-labelledby="dela" onClick={vaxlaDelning}
            className={`relative mt-1 h-12 w-[4.5rem] shrink-0 rounded-full border-2 transition-colors duration-[220ms] ${delar ? 'border-ok bg-ok' : 'border-kontroll bg-card'}`}>
            <motion.span layout transition={t('normal')} className={`absolute top-1 size-8 rounded-full ${delar ? 'right-1 bg-card' : 'left-1 bg-kontroll'}`} />
          </button>
        </div>
        <div className="mt-4"><Etikett>Jämförelserna i prototypen är påhittade.</Etikett></div>
      </section>
    </div>
  )
}
